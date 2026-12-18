import "dotenv/config";
import http from "node:http";
import { rm } from "node:fs/promises";
import path from "node:path";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db, withRlsContext } from "@/db";
import { contextChunks, contextDocuments, organizations, users } from "@/db/schema";
import {
  createContextDocument,
  listContextDocuments,
  updateContextDocumentStatus,
} from "@/lib/context-service";
import { retrieveValidatedRagChunks } from "@/lib/rag-service";

const hasDb = Boolean(process.env.DATABASE_URL);

describe.skipIf(!hasDb)("Pustaka Konteks (RAG PostgreSQL) & Isolasi Dokumen Tervalidasi", () => {
  let mockLiteLlmServer: http.Server;
  let mockBaseUrl: string;
  let forceEmbeddingFailure = false;
  const embeddingCalls: Array<{ model: string; inputCount: number }> = [];

  let orgPelitaId: string;
  let orgSuaraId: string;
  let editorPelitaId: string;
  let reviewerPelitaId: string;
  let editorSuaraId: string;
  const createdDocIds: string[] = [];
  const tempStorageDir = path.join(
    process.cwd(),
    "uploads",
    "test-context-docs",
  );

  beforeAll(async () => {
    process.env.CONTEXT_STORAGE_DIR = tempStorageDir;

    const [pelita] = await db
      .select()
      .from(organizations)
      .where(eq(organizations.slug, "lsm-pelita-cirebon"))
      .limit(1);
    const [suara] = await db
      .select()
      .from(organizations)
      .where(eq(organizations.slug, "lsm-suara-warga"))
      .limit(1);

    orgPelitaId = pelita.id;
    orgSuaraId = suara.id;

    const pelitaUsers = await db
      .select()
      .from(users)
      .where(eq(users.organizationId, orgPelitaId));
    const suaraUsers = await db
      .select()
      .from(users)
      .where(eq(users.organizationId, orgSuaraId));

    editorPelitaId = pelitaUsers.find((u) => u.role === "editor")!.id;
    reviewerPelitaId = pelitaUsers.find((u) => u.role === "reviewer")!.id;
    editorSuaraId = suaraUsers.find((u) => u.role === "editor")!.id;

    mockLiteLlmServer = http.createServer((req, res) => {
      if (req.method !== "POST" || req.url !== "/v1/embeddings") {
        res.statusCode = 404;
        res.end();
        return;
      }

      if (forceEmbeddingFailure) {
        res.statusCode = 502;
        res.end(JSON.stringify({ error: { message: "Embedding unavailable" } }));
        return;
      }

      const chunks: Buffer[] = [];
      req.on("data", (c) => chunks.push(c));
      req.on("end", () => {
        const body = JSON.parse(Buffer.concat(chunks).toString("utf8")) as {
          model?: string;
          input?: string[];
        };
        const inputs = Array.isArray(body.input) ? body.input : [];
        embeddingCalls.push({
          model: String(body.model || ""),
          inputCount: inputs.length,
        });

        res.setHeader("Content-Type", "application/json");
        res.end(
          JSON.stringify({
            model: "gemini/gemini-embedding-001",
            data: inputs.map((text, idx) => ({
              embedding: [
                text.toLowerCase().includes("toleransi") ? 0.9 : 0.3,
                text.toLowerCase().includes("cirebon") ? 0.8 : 0.2,
                0.15 + idx * 0.05,
                0.4,
              ],
            })),
          }),
        );
      });
    });

    await new Promise<void>((resolve) => {
      mockLiteLlmServer.listen(0, "127.0.0.1", () => resolve());
    });
    const addr = mockLiteLlmServer.address() as { port: number };
    mockBaseUrl = `http://127.0.0.1:${addr.port}`;
  });

  afterAll(async () => {
    for (const id of createdDocIds) {
      await withRlsContext(
        { organizationId: orgPelitaId, userId: reviewerPelitaId, role: "reviewer" },
        async (tx) => {
          await tx.delete(contextDocuments).where(eq(contextDocuments.id, id));
        },
      );
    }
    await rm(tempStorageDir, { recursive: true, force: true });
    await new Promise<void>((resolve) => mockLiteLlmServer.close(() => resolve()));
  });

  it("hanya mengindeks dokumen berstatus 'validated' ke context_chunks, mendukung hybrid RAG/FTS fallback, dan menyembunyikan dokumen 'draft' dari LSM lain", async () => {
    const editorCtx = {
      organizationId: orgPelitaId,
      userId: editorPelitaId,
      role: "editor",
    };
    const reviewerCtx = {
      organizationId: orgPelitaId,
      userId: reviewerPelitaId,
      role: "reviewer",
    };
    const otherOrgCtx = {
      organizationId: orgSuaraId,
      userId: editorSuaraId,
      role: "editor",
    };
    const liteLlmOverrides = {
      baseUrl: mockBaseUrl,
      masterKey: "test-litellm-key",
    };

    // 1. Upload baru selalu masuk sebagai 'draft', chunkCount = 0, dan TIDAK memanggil embedding
    const uploaded = await createContextDocument(editorCtx, {
      title: "Panduan Toleransi Warga Cirebon",
      source: "FKUB Kab. Cirebon",
      textContent:
        "Prinsip dialog lintas iman di Cirebon mengutamakan silaturahmi, gotong royong kampung, dan verifikasi fakta sebelum menanggapi isu rumah ibadah.",
    });
    createdDocIds.push(uploaded.id);

    expect(uploaded.status).toBe("draft");
    expect(uploaded.chunkCount).toBe(0);
    expect(embeddingCalls).toHaveLength(0);

    // 2. LSM lain tidak dapat melihat dokumen berstatus 'draft' maupun potongan RAG-nya
    const docsForSuaraBefore = await listContextDocuments(otherOrgCtx);
    expect(docsForSuaraBefore.some((d) => d.id === uploaded.id)).toBe(false);
    const chunksBeforeValidate = await retrieveValidatedRagChunks(otherOrgCtx, {
      queryText: "dialog lintas iman cirebon rumah ibadah",
      liteLlmOverrides,
    });
    expect(chunksBeforeValidate.some((c) => c.documentId === uploaded.id)).toBe(
      false,
    );

    // 3. Reviewer memvalidasi -> dokumen dipecah, diembed via LiteLLM, dan disimpan di context_chunks
    const validated = await updateContextDocumentStatus(reviewerCtx, {
      documentId: uploaded.id,
      status: "validated",
      validatorName: "Kang Ahmad (FKUB Cirebon)",
      liteLlmOverrides,
    });

    expect(validated.document.status).toBe("validated");
    expect(validated.document.chunkCount).toBeGreaterThanOrEqual(1);
    expect(validated.document.indexedAt).not.toBeNull();
    expect(embeddingCalls.length).toBeGreaterThanOrEqual(1);
    expect(embeddingCalls[0].model).toBe("embedding-model");

    // 4. Setelah tervalidasi, LSM lain dapat melihat & mengambil chunk tervalidasi lewat RAG
    const docsForSuaraAfter = await listContextDocuments(otherOrgCtx);
    expect(docsForSuaraAfter.some((d) => d.id === uploaded.id)).toBe(true);

    const retrievedHybrid = await retrieveValidatedRagChunks(otherOrgCtx, {
      queryText: "toleransi dialog lintas iman cirebon",
      liteLlmOverrides,
    });
    expect(retrievedHybrid.some((c) => c.documentId === uploaded.id)).toBe(true);

    // 5. Jika embedding provider gagal (mis. GEMINI_API_KEY kosong), fallback PostgreSQL FTS tetap menemukan dokumen
    forceEmbeddingFailure = true;
    const retrievedFtsFallback = await retrieveValidatedRagChunks(otherOrgCtx, {
      queryText: "silaturahmi kampung rumah ibadah cirebon",
      liteLlmOverrides,
    });
    forceEmbeddingFailure = false;
    expect(retrievedFtsFallback.some((c) => c.documentId === uploaded.id)).toBe(
      true,
    );

    // 6. Jika dikembalikan ke 'draft', chunk wajib dihapus dari context_chunks
    const reverted = await updateContextDocumentStatus(reviewerCtx, {
      documentId: uploaded.id,
      status: "draft",
      liteLlmOverrides,
    });
    expect(reverted.document.status).toBe("draft");
    expect(reverted.document.chunkCount).toBe(0);
    expect(reverted.document.indexedAt).toBeNull();

    await withRlsContext(reviewerCtx, async (tx) => {
      const remaining = await tx
        .select()
        .from(contextChunks)
        .where(eq(contextChunks.documentId, uploaded.id));
      expect(remaining).toHaveLength(0);
    });
  });
});
