import { randomUUID } from "node:crypto";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { and, asc, desc, eq, inArray, isNotNull, isNull } from "drizzle-orm";
import { withRlsContext, type RlsContext } from "@/db";
import { auditLogs, contextChunks, contextDocuments, users } from "@/db/schema";
import type { LiteLlmConfigOverrides } from "./litellm-client";
import {
  canRestoreContextDocument,
  canSoftDeleteContextDocument,
} from "./permissions";
import {
  clearDocumentChunks,
  extractIndexableTextFromBuffer,
  indexValidatedDocumentChunks,
} from "./rag-service";

export class ContextDocumentError extends Error {
  readonly statusCode: number;
  readonly errorCode: string;

  constructor(message: string, statusCode: number, errorCode: string) {
    super(message);
    this.statusCode = statusCode;
    this.errorCode = errorCode;
  }
}

const ALLOWED_EXTENSIONS = new Set([".txt", ".md", ".pdf", ".docx", ".csv"]);
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

export function getContextStorageDir(): string {
  return (
    process.env.CONTEXT_STORAGE_DIR ||
    path.join(process.cwd(), "uploads", "context-docs")
  );
}

function sanitizeSafeExtension(filename: string): string {
  const ext = path.extname(filename).toLowerCase();
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    throw new ContextDocumentError(
      "Format berkas belum didukung. Gunakan .txt, .md, .pdf, .docx, atau .csv.",
      400,
      "UNSUPPORTED_FILE_TYPE",
    );
  }
  return ext;
}

function resolveSafeStoragePath(storageDir: string, relativeOrStored: string): string {
  const resolvedRoot = path.resolve(storageDir);
  const candidate = path.resolve(resolvedRoot, path.basename(relativeOrStored));
  if (!candidate.startsWith(resolvedRoot + path.sep)) {
    throw new ContextDocumentError("Jalur penyimpanan berkas tidak valid.", 400, "INVALID_PATH");
  }
  return candidate;
}

function parseCsvPreview(rawCsv: string, maxRows = 100): {
  headers: string[];
  rows: string[][];
  truncated: boolean;
} {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < rawCsv.length; i += 1) {
    const ch = rawCsv[i];
    const next = rawCsv[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || (ch === "\r" && next === "\n")) {
      if (ch === "\r") i += 1;
      row.push(cell);
      if (row.some((c) => c.trim().length > 0)) {
        rows.push(row);
      }
      row = [];
      cell = "";
      if (rows.length > maxRows + 1) {
        return {
          headers: rows[0] ?? [],
          rows: rows.slice(1, maxRows + 1),
          truncated: true,
        };
      }
    } else if (ch !== "\r") {
      cell += ch;
    }
  }

  row.push(cell);
  if (row.some((c) => c.trim().length > 0)) {
    rows.push(row);
  }

  return {
    headers: rows[0] ?? [],
    rows: rows.slice(1, maxRows + 1),
    truncated: rows.length > maxRows + 1,
  };
}

export async function listContextDocuments(
  ctx: RlsContext,
  options?: { onlyDeleted?: boolean },
) {
  return withRlsContext(ctx, async (tx) => {
    const rows = options?.onlyDeleted
      ? await tx
          .select()
          .from(contextDocuments)
          .where(
            and(
              eq(contextDocuments.organizationId, ctx.organizationId),
              isNotNull(contextDocuments.deletedAt),
            ),
          )
          .orderBy(desc(contextDocuments.deletedAt))
      : await tx
          .select()
          .from(contextDocuments)
          .where(isNull(contextDocuments.deletedAt))
          .orderBy(desc(contextDocuments.createdAt));

    if (rows.length === 0) return [];

    const userIds = Array.from(
      new Set(
        rows
          .flatMap((d) => [d.uploadedBy, d.deletedBy])
          .filter((id): id is string => Boolean(id)),
      ),
    );
    const userMap = new Map<string, string>();
    if (userIds.length > 0) {
      const uRows = await tx
        .select({ id: users.id, name: users.name })
        .from(users)
        .where(inArray(users.id, userIds));
      for (const u of uRows) userMap.set(u.id, u.name);
    }

    return rows.map((d) => ({
      ...d,
      fileExt: path.extname(d.storagePath).toLowerCase() || ".txt",
      uploadedByName: userMap.get(d.uploadedBy) ?? "Staf LSM",
      deletedByName: d.deletedBy ? userMap.get(d.deletedBy) ?? "Staf LSM" : null,
      canDelete:
        !d.deletedAt &&
        canSoftDeleteContextDocument({
          role: ctx.role,
          userId: ctx.userId ?? "",
          userOrganizationId: ctx.organizationId,
          docOrganizationId: d.organizationId,
          docUploadedBy: d.uploadedBy,
          docStatus: d.status,
        }),
      canRestore:
        Boolean(d.deletedAt) &&
        canRestoreContextDocument({
          role: ctx.role,
          userOrganizationId: ctx.organizationId,
          docOrganizationId: d.organizationId,
        }),
    }));
  });
}

export async function createContextDocument(
  ctx: RlsContext,
  input: {
    title: string;
    source: string;
    validatorName?: string;
    file?: {
      filename: string;
      mimeType: string;
      buffer: Buffer;
    };
    textContent?: string;
  },
) {
  const title = input.title.trim();
  const source = input.source.trim();
  if (title.length < 3 || source.length < 2) {
    throw new ContextDocumentError(
      "Judul dokumen dan sumber wajib diisi.",
      400,
      "INVALID_METADATA",
    );
  }

  let ext = ".txt";
  let mimeType = "text/plain; charset=utf-8";
  let fileBuffer: Buffer;

  if (input.file) {
    if (input.file.buffer.byteLength === 0) {
      throw new ContextDocumentError("Berkas unggahan kosong.", 400, "EMPTY_FILE");
    }
    if (input.file.buffer.byteLength > MAX_UPLOAD_BYTES) {
      throw new ContextDocumentError(
        "Ukuran berkas melebihi batas 10 MB.",
        400,
        "FILE_TOO_LARGE",
      );
    }
    ext = sanitizeSafeExtension(input.file.filename);
    mimeType = input.file.mimeType || "application/octet-stream";
    fileBuffer = input.file.buffer;
  } else if (input.textContent && input.textContent.trim().length >= 20) {
    fileBuffer = Buffer.from(input.textContent.trim(), "utf8");
  } else {
    throw new ContextDocumentError(
      "Unggah berkas (.txt/.md/.pdf/.docx) atau isi ringkasan teks minimal 20 karakter.",
      400,
      "CONTENT_REQUIRED",
    );
  }

  const storageDir = getContextStorageDir();
  await mkdir(storageDir, { recursive: true });

  const storedFilename = `${ctx.organizationId}_${randomUUID()}${ext}`;
  const fullPath = resolveSafeStoragePath(storageDir, storedFilename);
  await writeFile(fullPath, fileBuffer);

  // Setiap unggahan baru selalu dimulai sebagai 'draft' sampai divalidasi oleh reviewer/admin
  return withRlsContext(ctx, async (tx) => {
    const [created] = await tx
      .insert(contextDocuments)
      .values({
        organizationId: ctx.organizationId,
        title,
        source,
        validatorName: input.validatorName?.trim() || null,
        validatedAt: null,
        status: "draft",
        storagePath: storedFilename,
        mimeType,
        chunkCount: 0,
        uploadedBy: ctx.userId!,
      })
      .returning();

    await tx.insert(auditLogs).values({
      organizationId: ctx.organizationId,
      userId: ctx.userId,
      action: "context_document.uploaded",
      entityType: "context_document",
      entityId: created.id,
      metadata: { title, source, status: "draft" },
    });

    return created;
  });
}

export async function updateContextDocumentStatus(
  ctx: RlsContext,
  params: {
    documentId: string;
    status: "draft" | "validated";
    title?: string;
    source?: string;
    validatorName?: string;
    liteLlmOverrides?: LiteLlmConfigOverrides;
  },
) {
  const existing = await withRlsContext(ctx, async (tx) => {
    const [row] = await tx
      .select()
      .from(contextDocuments)
      .where(
        and(
          eq(contextDocuments.id, params.documentId),
          isNull(contextDocuments.deletedAt),
        ),
      )
      .limit(1);
    return row ?? null;
  });

  if (!existing) {
    throw new ContextDocumentError(
      "Dokumen pustaka tidak ditemukan di LSM Anda.",
      404,
      "DOCUMENT_NOT_FOUND",
    );
  }

  if (existing.organizationId !== ctx.organizationId) {
    throw new ContextDocumentError(
      "Hanya LSM pemilik dokumen yang dapat mengubah status validasi dokumen ini.",
      403,
      "FORBIDDEN_CROSS_ORG",
    );
  }

  const nextTitle = params.title?.trim() || existing.title;
  const nextSource = params.source?.trim() || existing.source;

  if (params.status === "validated") {
    const validatorName = (
      params.validatorName?.trim() ||
      existing.validatorName ||
      ""
    ).trim();

    if (validatorName.length < 2) {
      throw new ContextDocumentError(
        "Nama validator wajib diisi sebelum menandai dokumen Tervalidasi.",
        400,
        "VALIDATOR_REQUIRED",
      );
    }

    const validatedAt = new Date();
    const storagePath = resolveSafeStoragePath(
      getContextStorageDir(),
      existing.storagePath,
    );
    const fileBuffer = await readFile(storagePath);
    const ext = path.extname(existing.storagePath).toLowerCase();
    const rawText = extractIndexableTextFromBuffer(fileBuffer, ext);

    const indexResult = await indexValidatedDocumentChunks(ctx, {
      documentId: existing.id,
      title: nextTitle,
      source: nextSource,
      validatorName,
      rawText,
      liteLlmOverrides: params.liteLlmOverrides,
    });

    const updated = await withRlsContext(ctx, async (tx) => {
      const [row] = await tx
        .update(contextDocuments)
        .set({
          title: nextTitle,
          source: nextSource,
          validatorName,
          validatedAt,
          status: "validated",
          chunkCount: indexResult.chunkCount,
          indexedAt: validatedAt,
        })
        .where(eq(contextDocuments.id, existing.id))
        .returning();

      await tx.insert(auditLogs).values({
        organizationId: ctx.organizationId,
        userId: ctx.userId,
        action: "context_document.validated",
        entityType: "context_document",
        entityId: row.id,
        metadata: {
          validatorName,
          chunkCount: indexResult.chunkCount,
          vectorEnabled: indexResult.vectorEnabled,
        },
      });

      return row;
    });

    return {
      document: updated,
      ragMessage: indexResult.vectorEnabled
        ? `Dokumen tervalidasi dan diindeks (${indexResult.chunkCount} potongan vektor + full-text PostgreSQL).`
        : `Dokumen tervalidasi dan diindeks (${indexResult.chunkCount} potongan full-text PostgreSQL).`,
    };
  }

  // Status dikembalikan ke 'draft': hapus dari indeks RAG agar tidak ikut dipakai menyusun draf
  await clearDocumentChunks(ctx, existing.id);

  const updated = await withRlsContext(ctx, async (tx) => {
    const [row] = await tx
      .update(contextDocuments)
      .set({
        title: nextTitle,
        source: nextSource,
        validatorName: params.validatorName?.trim() || existing.validatorName,
        validatedAt: null,
        status: "draft",
        chunkCount: 0,
        indexedAt: null,
      })
      .where(eq(contextDocuments.id, existing.id))
      .returning();

    await tx.insert(auditLogs).values({
      organizationId: ctx.organizationId,
      userId: ctx.userId,
      action: "context_document.reverted_to_draft",
      entityType: "context_document",
      entityId: row.id,
      metadata: { clearedChunks: true },
    });

    return row;
  });

  return {
    document: updated,
    ragMessage: "Dokumen dikembalikan ke Draf dan dikeluarkan dari indeks RAG.",
  };
}

export async function softDeleteContextDocument(
  ctx: RlsContext,
  params: { documentId: string; reason?: string },
) {
  const existing = await withRlsContext(ctx, async (tx) => {
    const [row] = await tx
      .select()
      .from(contextDocuments)
      .where(
        and(
          eq(contextDocuments.id, params.documentId),
          isNull(contextDocuments.deletedAt),
        ),
      )
      .limit(1);
    return row ?? null;
  });

  if (!existing) {
    throw new ContextDocumentError(
      "Dokumen pustaka tidak ditemukan atau sudah dihapus.",
      404,
      "DOCUMENT_NOT_FOUND",
    );
  }

  if (
    !canSoftDeleteContextDocument({
      role: ctx.role,
      userId: ctx.userId ?? "",
      userOrganizationId: ctx.organizationId,
      docOrganizationId: existing.organizationId,
      docUploadedBy: existing.uploadedBy,
      docStatus: existing.status,
    })
  ) {
    throw new ContextDocumentError(
      "Anda tidak memiliki izin menghapus dokumen ini. Admin/Reviewer dapat menghapus dokumen milik LSM-nya, sedangkan Editor hanya dapat menghapus dokumen draf unggahannya sendiri.",
      403,
      "FORBIDDEN_DELETE_DOCUMENT",
    );
  }

  // Segera hapus indeks RAG agar dokumen yang dihapus tidak ikut dipakai menyusun draf
  await clearDocumentChunks(ctx, existing.id);

  const now = new Date();
  return withRlsContext(ctx, async (tx) => {
    const [deleted] = await tx
      .update(contextDocuments)
      .set({
        status: "draft",
        validatedAt: null,
        chunkCount: 0,
        indexedAt: null,
        deletedAt: now,
        deletedBy: ctx.userId ?? null,
      })
      .where(eq(contextDocuments.id, existing.id))
      .returning();

    await tx.insert(auditLogs).values({
      organizationId: ctx.organizationId,
      userId: ctx.userId,
      action: "context_document.soft_deleted",
      entityType: "context_document",
      entityId: existing.id,
      metadata: {
        title: existing.title,
        reason: params.reason?.trim() || null,
      },
    });

    return deleted;
  });
}

export async function restoreContextDocument(
  ctx: RlsContext,
  params: { documentId: string },
) {
  const existing = await withRlsContext(ctx, async (tx) => {
    const [row] = await tx
      .select()
      .from(contextDocuments)
      .where(
        and(
          eq(contextDocuments.id, params.documentId),
          isNotNull(contextDocuments.deletedAt),
        ),
      )
      .limit(1);
    return row ?? null;
  });

  if (!existing) {
    throw new ContextDocumentError(
      "Dokumen terhapus tidak ditemukan.",
      404,
      "DOCUMENT_NOT_FOUND",
    );
  }

  if (
    !canRestoreContextDocument({
      role: ctx.role,
      userOrganizationId: ctx.organizationId,
      docOrganizationId: existing.organizationId,
    })
  ) {
    throw new ContextDocumentError(
      "Hanya Admin atau Reviewer LSM pemilik dokumen yang dapat memulihkan dokumen.",
      403,
      "FORBIDDEN_RESTORE_DOCUMENT",
    );
  }

  return withRlsContext(ctx, async (tx) => {
    const [restored] = await tx
      .update(contextDocuments)
      .set({
        status: "draft",
        deletedAt: null,
        deletedBy: null,
      })
      .where(eq(contextDocuments.id, existing.id))
      .returning();

    await tx.insert(auditLogs).values({
      organizationId: ctx.organizationId,
      userId: ctx.userId,
      action: "context_document.restored",
      entityType: "context_document",
      entityId: existing.id,
      metadata: { title: existing.title },
    });

    return restored;
  });
}

export async function buildContextDocumentPreview(
  ctx: RlsContext,
  documentId: string,
) {
  let docRow: typeof contextDocuments.$inferSelect | null = null;
  let ext = ".txt";
  let buffer: Buffer | null = null;
  let reconstructedFromChunks = false;

  try {
    const fileData = await readContextDocumentFile(ctx, documentId);
    docRow = fileData.document;
    buffer = fileData.buffer;
    ext = fileData.ext || ".txt";
  } catch (err) {
    if (!(err instanceof ContextDocumentError) || err.errorCode !== "FILE_MISSING") {
      throw err;
    }

    const fallback = await withRlsContext(ctx, async (tx) => {
      const [doc] = await tx
        .select()
        .from(contextDocuments)
        .where(eq(contextDocuments.id, documentId))
        .limit(1);
      if (!doc) return null;
      const chunks = await tx
        .select({ content: contextChunks.content })
        .from(contextChunks)
        .where(eq(contextChunks.documentId, documentId))
        .orderBy(asc(contextChunks.chunkIndex));
      return { doc, chunks };
    });

    if (!fallback || fallback.chunks.length === 0) {
      throw err;
    }

    docRow = fallback.doc;
    ext = path.extname(fallback.doc.storagePath).toLowerCase() || ".txt";
    buffer = Buffer.from(fallback.chunks.map((c) => c.content).join("\n\n"), "utf8");
    reconstructedFromChunks = true;
  }

  const maxChars = 40000;
  const extractedRaw = reconstructedFromChunks
    ? buffer.toString("utf8")
    : extractIndexableTextFromBuffer(buffer, ext);
  const truncated = extractedRaw.length > maxChars;
  const extractedText = truncated
    ? `${extractedRaw.slice(0, maxChars)}\n\n[... pratinjau dipotong untuk menjaga kecepatan browser; unduh berkas untuk isi penuh ...]`
    : extractedRaw;

  const previewMode: "pdf" | "csv" | "markdown" | "docx" | "text" =
    reconstructedFromChunks
      ? "text"
      : ext === ".pdf"
        ? "pdf"
        : ext === ".csv"
          ? "csv"
          : ext === ".md"
            ? "markdown"
            : ext === ".docx"
              ? "docx"
              : "text";

  const csvData =
    previewMode === "csv"
      ? parseCsvPreview(buffer.toString("utf8"), 100)
      : undefined;

  return {
    id: docRow.id,
    title: docRow.title,
    source: docRow.source,
    status: docRow.status,
    ext,
    mimeType: docRow.mimeType,
    sizeBytes: buffer.byteLength,
    previewMode,
    extractedText,
    truncated,
    reconstructedFromChunks,
    csvData,
    inlineUrl: `/api/context-documents/${docRow.id}/download?inline=1`,
    downloadUrl: `/api/context-documents/${docRow.id}/download`,
  };
}

export async function readContextDocumentFile(ctx: RlsContext, documentId: string) {
  const doc = await withRlsContext(ctx, async (tx) => {
    const [row] = await tx
      .select()
      .from(contextDocuments)
      .where(eq(contextDocuments.id, documentId))
      .limit(1);
    return row ?? null;
  });

  if (!doc) {
    throw new ContextDocumentError("Dokumen tidak ditemukan.", 404, "DOCUMENT_NOT_FOUND");
  }

  const fullPath = resolveSafeStoragePath(getContextStorageDir(), doc.storagePath);
  const info = await stat(fullPath).catch(() => null);
  if (!info || !info.isFile()) {
    throw new ContextDocumentError(
      "Berkas fisik dokumen tidak ditemukan pada volume penyimpanan.",
      404,
      "FILE_MISSING",
    );
  }

  const buffer = await readFile(fullPath);
  return {
    document: doc,
    buffer,
    ext: path.extname(doc.storagePath).toLowerCase(),
  };
}
