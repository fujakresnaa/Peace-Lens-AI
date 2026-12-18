import { inflateRawSync, inflateSync } from "node:zlib";
import { and, eq, isNull, sql } from "drizzle-orm";
import { withRlsContext, type RlsContext } from "@/db";
import { contextChunks, contextDocuments } from "@/db/schema";
import {
  callLiteLlmEmbedding,
  type LiteLlmConfigOverrides,
} from "./litellm-client";

export interface RetrievedRagChunk {
  chunkId: string;
  documentId: string;
  documentTitle: string;
  source: string;
  validatorName: string | null;
  content: string;
  score: number;
}

const STOPWORDS_ID = new Set([
  "yang",
  "dan",
  "di",
  "ke",
  "dari",
  "untuk",
  "pada",
  "dengan",
  "ini",
  "itu",
  "atau",
  "tidak",
  "bukan",
  "juga",
  "oleh",
  "akan",
  "dalam",
  "kita",
  "kami",
  "mereka",
]);

export function splitTextIntoChunks(
  text: string,
  chunkSize = 700,
  overlap = 120,
): string[] {
  const normalized = text.replace(/\r\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  if (!normalized) return [];
  if (normalized.length <= chunkSize) return [normalized];

  const chunks: string[] = [];
  let cursor = 0;

  while (cursor < normalized.length) {
    let end = Math.min(normalized.length, cursor + chunkSize);
    if (end < normalized.length) {
      const lastSpace = normalized.lastIndexOf(" ", end);
      if (lastSpace > cursor + chunkSize * 0.5) {
        end = lastSpace;
      }
    }
    const piece = normalized.slice(cursor, end).trim();
    if (piece) chunks.push(piece);
    if (end >= normalized.length) break;
    cursor = Math.max(end - overlap, cursor + 1);
  }

  return chunks;
}

function decodeXmlEntities(xmlText: string): string {
  return xmlText
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(Number(dec)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) =>
      String.fromCodePoint(Number.parseInt(hex, 16)),
    );
}

/**
 * Mengekstrak entri XML teks dari berkas .docx (arsip ZIP Office Open XML)
 * memakai pustaka bawaan node:zlib tanpa ketergantungan eksternal.
 */
function extractTextFromDocxZip(buffer: Buffer): string {
  const entriesXml: string[] = [];
  let offset = 0;

  // Scan Local File Headers (PK\x03\x04) dan Central Directory sebagai fallback
  const eocdSig = Buffer.from([0x50, 0x4b, 0x05, 0x06]);
  let eocdOffset = -1;
  for (let i = buffer.length - 22; i >= Math.max(0, buffer.length - 65557); i -= 1) {
    if (buffer.subarray(i, i + 4).equals(eocdSig)) {
      eocdOffset = i;
      break;
    }
  }

  const pushEntry = (name: string, compressionMethod: number, data: Buffer) => {
    const normalized = name.toLowerCase();
    if (
      normalized === "word/document.xml" ||
      /^word\/(header|footer)\d*\.xml$/.test(normalized)
    ) {
      let raw: Buffer;
      if (compressionMethod === 0) {
        raw = data;
      } else if (compressionMethod === 8) {
        raw = inflateRawSync(data);
      } else {
        return;
      }
      entriesXml.push(raw.toString("utf8"));
    }
  };

  if (eocdOffset !== -1) {
    const cdSize = buffer.readUInt32LE(eocdOffset + 12);
    const cdOffset = buffer.readUInt32LE(eocdOffset + 16);
    let ptr = cdOffset;
    const cdEnd = Math.min(buffer.length, cdOffset + cdSize);

    while (ptr + 46 <= cdEnd) {
      if (
        buffer[ptr] !== 0x50 ||
        buffer[ptr + 1] !== 0x4b ||
        buffer[ptr + 2] !== 0x01 ||
        buffer[ptr + 3] !== 0x02
      ) {
        break;
      }
      const method = buffer.readUInt16LE(ptr + 10);
      const compSize = buffer.readUInt32LE(ptr + 20);
      const nameLen = buffer.readUInt16LE(ptr + 28);
      const extraLen = buffer.readUInt16LE(ptr + 30);
      const commentLen = buffer.readUInt16LE(ptr + 32);
      const localHeaderOffset = buffer.readUInt32LE(ptr + 42);
      const filename = buffer
        .subarray(ptr + 46, ptr + 46 + nameLen)
        .toString("utf8");

      if (
        localHeaderOffset + 30 <= buffer.length &&
        buffer[localHeaderOffset] === 0x50 &&
        buffer[localHeaderOffset + 1] === 0x4b
      ) {
        const lhNameLen = buffer.readUInt16LE(localHeaderOffset + 26);
        const lhExtraLen = buffer.readUInt16LE(localHeaderOffset + 28);
        const dataStart = localHeaderOffset + 30 + lhNameLen + lhExtraLen;
        const dataEnd = Math.min(buffer.length, dataStart + compSize);
        if (dataEnd > dataStart) {
          pushEntry(filename, method, buffer.subarray(dataStart, dataEnd));
        }
      }

      ptr += 46 + nameLen + extraLen + commentLen;
    }
  } else {
    while (offset + 30 <= buffer.length) {
      if (
        buffer[offset] !== 0x50 ||
        buffer[offset + 1] !== 0x4b ||
        buffer[offset + 2] !== 0x03 ||
        buffer[offset + 3] !== 0x04
      ) {
        break;
      }
      const flags = buffer.readUInt16LE(offset + 6);
      const method = buffer.readUInt16LE(offset + 8);
      const compSize = buffer.readUInt32LE(offset + 18);
      const nameLen = buffer.readUInt16LE(offset + 26);
      const extraLen = buffer.readUInt16LE(offset + 28);
      const filename = buffer
        .subarray(offset + 30, offset + 30 + nameLen)
        .toString("utf8");
      const dataStart = offset + 30 + nameLen + extraLen;
      if ((flags & 0x08) !== 0 || compSize === 0) break;
      const dataEnd = Math.min(buffer.length, dataStart + compSize);
      pushEntry(filename, method, buffer.subarray(dataStart, dataEnd));
      offset = dataEnd;
    }
  }

  if (entriesXml.length === 0) return "";

  return entriesXml
    .map((xml) =>
      decodeXmlEntities(
        xml
          .replace(/<w:tab[^>]*\/>/g, " ")
          .replace(/<w:br[^>]*\/>/g, "\n")
          .replace(/<\/w:p>/g, "\n")
          .replace(/<[^>]+>/g, ""),
      ),
    )
    .join("\n")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function unescapePdfLiteral(raw: string): string {
  return raw
    .replace(/\\n/g, "\n")
    .replace(/\\r/g, " ")
    .replace(/\\t/g, " ")
    .replace(/\\([()\\])/g, "$1")
    .replace(/\\([0-7]{1,3})/g, (_, oct) =>
      String.fromCharCode(Number.parseInt(oct, 8)),
    );
}

function extractPdfOperatorsFromStream(content: string): string[] {
  const parts: string[] = [];
  const textBlocks = content.match(/BT[\s\S]*?ET/g) ?? [content];

  for (const block of textBlocks) {
    // Ekstrak array TJ: [(...) -20 (...)] TJ
    const tjArrays = block.match(/\[[\s\S]*?\]\s*TJ/g) ?? [];
    for (const arr of tjArrays) {
      const strs = arr.match(/\((?:\\.|[^\\)])*\)/g) ?? [];
      if (strs.length > 0) {
        parts.push(strs.map((s) => unescapePdfLiteral(s.slice(1, -1))).join(""));
      }
    }

    // Ekstrak string tunggal Tj / ' / "
    const singles = block.match(/\((?:\\.|[^\\)])*\)\s*(?:Tj|'|")/g) ?? [];
    for (const single of singles) {
      const inner = single.match(/^\(([\s\S]*)\)\s*(?:Tj|'|")$/);
      if (inner?.[1]) {
        parts.push(unescapePdfLiteral(inner[1]));
      }
    }
  }

  return parts;
}

/**
 * Mengekstrak teks dari stream PDF terkompresi FlateDecode maupun tidak terkompresi.
 */
function extractTextFromPdfBuffer(buffer: Buffer): string {
  const collected: string[] = [];
  const rawLatin = buffer.toString("latin1");
  const streamRegex = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
  let match: RegExpExecArray | null;

  while ((match = streamRegex.exec(rawLatin)) !== null) {
    const rawStream = Buffer.from(match[1], "latin1");
    let decodedText = "";
    try {
      decodedText = inflateSync(rawStream).toString("latin1");
    } catch {
      try {
        decodedText = inflateRawSync(rawStream).toString("latin1");
      } catch {
        decodedText = match[1];
      }
    }
    const extracted = extractPdfOperatorsFromStream(decodedText);
    if (extracted.length > 0) {
      collected.push(extracted.join(" "));
    }
  }

  if (collected.length > 0) {
    return collected
      .join("\n")
      .replace(/[ \t]{2,}/g, " ")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
  }

  // Fallback jika PDF memakai teks polos tanpa FlateDecode standar
  const utf8 = buffer.toString("utf8");
  const readableRuns = utf8.match(/[\p{L}\p{N}\s.,;:!?()'"-]{12,}/gu) ?? [];
  return readableRuns.join(" ").replace(/\s+/g, " ").trim();
}

export function extractIndexableTextFromBuffer(
  buffer: Buffer,
  ext: string,
): string {
  if (ext === ".txt" || ext === ".md" || ext === ".csv") {
    return buffer.toString("utf8");
  }

  if (ext === ".docx") {
    try {
      const parsed = extractTextFromDocxZip(buffer);
      if (parsed.length > 0) return parsed;
    } catch {
      // Fallback ke pembacaan teks terbaca di bawah
    }
  }

  if (ext === ".pdf") {
    try {
      const parsed = extractTextFromPdfBuffer(buffer);
      if (parsed.length > 0) return parsed;
    } catch {
      // Fallback ke pembacaan teks terbaca di bawah
    }
  }

  const latin = buffer.toString("utf8");
  const readableRuns = latin.match(/[\p{L}\p{N}\s.,;:!?()'"-]{12,}/gu) ?? [];
  return readableRuns.join(" ").replace(/\s+/g, " ").trim();
}

function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length === 0 || a.length !== b.length) return 0;
  let dot = 0;
  let magA = 0;
  let magB = 0;
  for (let i = 0; i < a.length; i += 1) {
    dot += a[i] * b[i];
    magA += a[i] * a[i];
    magB += b[i] * b[i];
  }
  if (magA === 0 || magB === 0) return 0;
  return dot / (Math.sqrt(magA) * Math.sqrt(magB));
}

function keywordOverlapScore(query: string, text: string): number {
  const tokens = query
    .toLowerCase()
    .split(/[^a-z0-9\u00c0-\u024f]+/i)
    .filter((w) => w.length >= 3 && !STOPWORDS_ID.has(w));
  if (tokens.length === 0) return 0;
  const hay = text.toLowerCase();
  let hits = 0;
  for (const tok of tokens) {
    if (hay.includes(tok)) hits += 1;
  }
  return hits / tokens.length;
}

/**
 * Mengindeks dokumen tervalidasi ke tabel context_chunks (PostgreSQL + pgvector jika tersedia).
 * Bila embedding provider tidak tersedia, teks tetap terindeks untuk pencarian full-text Indonesia.
 */
export async function indexValidatedDocumentChunks(
  ctx: RlsContext,
  params: {
    documentId: string;
    title: string;
    source: string;
    validatorName: string;
    rawText: string;
    liteLlmOverrides?: LiteLlmConfigOverrides;
  },
): Promise<{ chunkCount: number; vectorEnabled: boolean }> {
  const header = `Judul: ${params.title}\nSumber: ${params.source}\nValidator: ${params.validatorName}`;
  const bodyChunks = splitTextIntoChunks(params.rawText);
  const fullChunks =
    bodyChunks.length > 0
      ? bodyChunks.map((c, idx) =>
          idx === 0 ? `${header}\n\n${c}` : `[${params.title}] ${c}`,
        )
      : [header];

  const vectors = await callLiteLlmEmbedding({
    texts: fullChunks,
    overrides: params.liteLlmOverrides,
  });

  await withRlsContext(ctx, async (tx) => {
    await tx
      .delete(contextChunks)
      .where(eq(contextChunks.documentId, params.documentId));

    const hasVectorColRes = await tx.execute(sql`
      SELECT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'context_chunks' AND column_name = 'embedding'
      ) AS has_vec
    `);
    const hasVectorCol = Boolean(
      (hasVectorColRes.rows[0] as { has_vec?: boolean } | undefined)?.has_vec,
    );

    for (let i = 0; i < fullChunks.length; i += 1) {
      const vec = vectors?.[i] ?? null;
      const [inserted] = await tx
        .insert(contextChunks)
        .values({
          documentId: params.documentId,
          organizationId: ctx.organizationId,
          chunkIndex: i,
          content: fullChunks[i],
          embeddingJson: vec,
          embeddingDim: vec ? vec.length : 0,
        })
        .returning({ id: contextChunks.id });

      if (hasVectorCol && vec && inserted) {
        const vectorLiteral = `[${vec.join(",")}]`;
        await tx.execute(sql`
          UPDATE context_chunks
          SET embedding = ${vectorLiteral}::vector
          WHERE id = ${inserted.id}::uuid
        `);
      }
    }
  });

  return {
    chunkCount: fullChunks.length,
    vectorEnabled: Boolean(vectors),
  };
}

export async function clearDocumentChunks(
  ctx: RlsContext,
  documentId: string,
): Promise<void> {
  await withRlsContext(ctx, async (tx) => {
    await tx
      .delete(contextChunks)
      .where(eq(contextChunks.documentId, documentId));
  });
}

/**
 * Mengambil potongan pustaka tervalidasi terbaik (Hybrid Vector + Indonesian Full-Text Search).
 * Hanya membaca dokumen berstatus 'validated'.
 */
export async function retrieveValidatedRagChunks(
  ctx: RlsContext,
  params: {
    queryText: string;
    topK?: number;
    liteLlmOverrides?: LiteLlmConfigOverrides;
  },
): Promise<RetrievedRagChunk[]> {
  const topK = params.topK ?? 4;
  const queryVectors = await callLiteLlmEmbedding({
    texts: [params.queryText],
    overrides: params.liteLlmOverrides,
  });
  const queryVec = queryVectors?.[0] ?? null;

  return withRlsContext(ctx, async (tx) => {
    const rows = await tx
      .select({
        chunkId: contextChunks.id,
        documentId: contextChunks.documentId,
        documentTitle: contextDocuments.title,
        source: contextDocuments.source,
        validatorName: contextDocuments.validatorName,
        content: contextChunks.content,
        embeddingJson: contextChunks.embeddingJson,
      })
      .from(contextChunks)
      .innerJoin(
        contextDocuments,
        eq(contextChunks.documentId, contextDocuments.id),
      )
      .where(
        and(
          eq(contextDocuments.status, "validated"),
          isNull(contextDocuments.deletedAt),
        ),
      );

    if (rows.length === 0) return [];

    // Hitung skor FTS PostgreSQL bila tersedia
    const cleanTerms = params.queryText
      .toLowerCase()
      .split(/[^a-z0-9\u00c0-\u024f]+/i)
      .filter((w) => w.length >= 3 && !STOPWORDS_ID.has(w))
      .slice(0, 12);

    const ftsScores = new Map<string, number>();
    if (cleanTerms.length > 0) {
      const orQuery = cleanTerms.join(" OR ");
      const ftsRows = await tx.execute(sql`
        SELECT cc.id, ts_rank_cd(cc.search_vector, websearch_to_tsquery('indonesian', ${orQuery})) AS rank
        FROM context_chunks cc
        JOIN context_documents cd ON cd.id = cc.document_id
        WHERE cd.status = 'validated' AND cd.deleted_at IS NULL
      `);
      for (const r of ftsRows.rows as Array<{ id: string; rank: number }>) {
        ftsScores.set(String(r.id), Number(r.rank ?? 0));
      }
    }

    const scored = rows.map((row) => {
      const fts = ftsScores.get(row.chunkId) ?? 0;
      const kw = keywordOverlapScore(params.queryText, row.content);
      const vecScore =
        queryVec && row.embeddingJson && row.embeddingJson.length === queryVec.length
          ? Math.max(0, cosineSimilarity(queryVec, row.embeddingJson))
          : 0;

      const combinedScore = queryVec
        ? vecScore * 0.65 + Math.min(1, fts) * 0.2 + kw * 0.15
        : Math.min(1, fts) * 0.6 + kw * 0.4 + 0.05;

      return {
        chunkId: row.chunkId,
        documentId: row.documentId,
        documentTitle: row.documentTitle,
        source: row.source,
        validatorName: row.validatorName,
        content: row.content,
        score: Number(combinedScore.toFixed(4)),
      };
    });

    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, topK);
  });
}
