import "dotenv/config";
import { copyFile, rm } from "node:fs/promises";
import http from "node:http";
import path from "node:path";
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db, withRlsContext } from "@/db";
import {
  cases,
  contextChunks,
  contextDocuments,
  modelRoutingConfigs,
  organizations,
  users,
} from "@/db/schema";
import {
  AppWorkflowError,
  createRedactedCase,
  getCaseWorkspace,
  listCasesForOrg,
  restoreSoftDeletedCase,
  runCaseAnalysis,
  softDeleteCase,
} from "@/lib/case-service";
import {
  ContextDocumentError,
  buildContextDocumentPreview,
  createContextDocument,
  listContextDocuments,
  restoreContextDocument,
  softDeleteContextDocument,
  updateContextDocumentStatus,
} from "@/lib/context-service";
import { AiGatewayError } from "@/lib/litellm-client";
import { updateModelRouteConfig } from "@/lib/model-routing";
import { retrieveValidatedRagChunks } from "@/lib/rag-service";

const hasDb = Boolean(process.env.DATABASE_URL);

describe.skipIf(!hasDb)(
  "Soft Delete, Audit Trail, Pratinjau RAG & Konfigurasi Token/Prompting",
  () => {
    let mockLiteLlmServer: http.Server;
    let mockBaseUrl = "";
    let capturedSystemPrompt = "";
    let capturedMaxTokens = 0;

    let orgPelitaId = "";
    let editorPelitaId = "";
    let reviewerPelitaId = "";
    let orgBersinergiId = "";
    let adminId = "";

    const createdCaseIds: string[] = [];
    const createdDocIds: string[] = [];
    const tempStorageDir = path.join(
      process.cwd(),
      "uploads",
      "test-softdelete-docs",
    );
    const tempLiteLlmConfig = path.join(
      process.cwd(),
      "litellm",
      "config.softdelete.test.yaml",
    );
    let analysisSnapshot: {
      primaryModel: string;
      fallbackOrder: string[];
      isEnabled: boolean;
      maxOutputTokens: number;
      outputTokenTarget: number | null;
    } | null = null;

    beforeAll(async () => {
      process.env.CONTEXT_STORAGE_DIR = tempStorageDir;
      await copyFile(
        path.join(process.cwd(), "litellm", "config.yaml"),
        tempLiteLlmConfig,
      );

      const [pelita] = await db
        .select()
        .from(organizations)
        .where(eq(organizations.slug, "lsm-pelita-cirebon"))
        .limit(1);
      const [bersinergi] = await db
        .select()
        .from(organizations)
        .where(eq(organizations.slug, "bersinergi"))
        .limit(1);

      orgPelitaId = pelita.id;
      orgBersinergiId = bersinergi.id;

      const pelitaUsers = await db
        .select()
        .from(users)
        .where(eq(users.organizationId, orgPelitaId));
      editorPelitaId = pelitaUsers.find((u) => u.role === "editor")!.id;
      reviewerPelitaId = pelitaUsers.find((u) => u.role === "reviewer")!.id;

      const [admin] = await db
        .select()
        .from(users)
        .where(eq(users.role, "admin"))
        .limit(1);
      adminId = admin.id;

      const [existingRoute] = await db
        .select()
        .from(modelRoutingConfigs)
        .where(eq(modelRoutingConfigs.aliasName, "analysis-model"))
        .limit(1);
      if (existingRoute) {
        analysisSnapshot = {
          primaryModel: existingRoute.primaryModel,
          fallbackOrder: existingRoute.fallbackOrder,
          isEnabled: existingRoute.isEnabled,
          maxOutputTokens: existingRoute.maxOutputTokens,
          outputTokenTarget: existingRoute.outputTokenTarget,
        };
      }

      mockLiteLlmServer = http.createServer((req, res) => {
        if (req.method !== "POST") {
          res.statusCode = 404;
          res.end();
          return;
        }
        if (req.url === "/v1/embeddings") {
          res.setHeader("Content-Type", "application/json");
          res.end(
            JSON.stringify({
              model: "openrouter/nvidia/nemotron-3.5-embed-1b:free",
              data: [{ embedding: [0.4, 0.5, 0.6, 0.7] }],
            }),
          );
          return;
        }
        if (req.url !== "/v1/chat/completions") {
          res.statusCode = 404;
          res.end();
          return;
        }

        const chunks: Buffer[] = [];
        req.on("data", (c) => chunks.push(c));
        req.on("end", () => {
          const body = JSON.parse(Buffer.concat(chunks).toString("utf8")) as {
            max_tokens?: number;
            messages?: Array<{ role: string; content: string }>;
          };
          capturedMaxTokens = Number(body.max_tokens ?? 0);
          capturedSystemPrompt =
            body.messages?.find((m) => m.role === "system")?.content ?? "";

          res.setHeader("Content-Type", "application/json");
          res.end(
            JSON.stringify({
              id: "chatcmpl_cfg_test",
              model: "groq/openai/gpt-oss-120b",
              usage: {
                prompt_tokens: 120,
                completion_tokens: 90,
                total_tokens: 210,
              },
              choices: [
                {
                  message: {
                    role: "assistant",
                    content: JSON.stringify({
                      narrative_type: "Generalisasi komunitas",
                      target_groups: ["Warga Cirebon"],
                      manipulation_techniques: ["Framing"],
                      risk_level: "sedang",
                      nve_indication: false,
                      nve_notes: "Tidak ada ajakan kekerasan",
                      should_respond: "perlu",
                      recommendation_reason:
                        "Berikan klarifikasi edukatif yang menenangkan.",
                    }),
                  },
                },
              ],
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
      if (analysisSnapshot) {
        await updateModelRouteConfig(
          { organizationId: orgBersinergiId, userId: adminId, role: "admin" },
          {
            aliasName: "analysis-model",
            primaryModel: analysisSnapshot.primaryModel,
            fallbackOrder: analysisSnapshot.fallbackOrder,
            isEnabled: analysisSnapshot.isEnabled,
            maxOutputTokens: analysisSnapshot.maxOutputTokens,
            outputTokenTarget: analysisSnapshot.outputTokenTarget,
            configPath: tempLiteLlmConfig,
          },
        );
      }

      for (const caseId of createdCaseIds) {
        await withRlsContext(
          { organizationId: orgPelitaId, userId: editorPelitaId, role: "editor" },
          async (tx) => {
            await tx.delete(cases).where(eq(cases.id, caseId));
          },
        );
      }

      for (const docId of createdDocIds) {
        await withRlsContext(
          {
            organizationId: orgPelitaId,
            userId: reviewerPelitaId,
            role: "reviewer",
          },
          async (tx) => {
            await tx
              .delete(contextDocuments)
              .where(eq(contextDocuments.id, docId));
          },
        );
      }

      await rm(tempStorageDir, { recursive: true, force: true });
      await rm(tempLiteLlmConfig, { force: true });
      await new Promise<void>((resolve) =>
        mockLiteLlmServer.close(() => resolve()),
      );
    });

    it("mencatat createdBy/updatedBy dan menegakkan RBAC soft-delete + pemulihan kasus serta agregat MEL", async () => {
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

      const created = await createRedactedCase(editorCtx, {
        title: "Uji Soft Delete Kasus Cirebon",
        sourcePlatform: "facebook",
        rawText: "Narasi contoh untuk pengujian audit trail dan soft delete.",
      });
      createdCaseIds.push(created.id);

      const listBefore = await listCasesForOrg(editorCtx);
      const foundBefore = listBefore.find((c) => c.id === created.id);
      expect(foundBefore?.createdByName).toContain("Siti Rahma");
      expect(foundBefore?.updatedByName).toContain("Siti Rahma");
      expect(foundBefore?.canDelete).toBe(true);

      const melBefore = await withRlsContext(editorCtx, async (tx) => {
        const res = await tx.execute(sql`SELECT * FROM get_mel_org_summary()`);
        return res.rows.find(
          (r) => String(r.organization_id) === orgPelitaId,
        ) as { case_count?: number } | undefined;
      });

      // Reviewer tidak memiliki izin soft delete kasus
      await expect(
        softDeleteCase(reviewerCtx, { caseId: created.id }),
      ).rejects.toMatchObject({
        statusCode: 403,
        errorCode: "FORBIDDEN_DELETE_CASE",
      } satisfies Partial<AppWorkflowError>);

      // Editor pembuat kasus boleh melakukan soft delete
      await softDeleteCase(editorCtx, {
        caseId: created.id,
        reason: "Uji penghapusan aman",
      });

      const activeAfterDelete = await listCasesForOrg(editorCtx);
      expect(activeAfterDelete.some((c) => c.id === created.id)).toBe(false);
      expect(await getCaseWorkspace(editorCtx, created.id)).toBeNull();

      const deletedArchive = await listCasesForOrg(editorCtx, {
        onlyDeleted: true,
      });
      const archivedRow = deletedArchive.find((c) => c.id === created.id);
      expect(archivedRow?.deletedByName).toContain("Siti Rahma");
      expect(archivedRow?.canRestore).toBe(true);

      const melAfterDelete = await withRlsContext(editorCtx, async (tx) => {
        const res = await tx.execute(sql`SELECT * FROM get_mel_org_summary()`);
        return res.rows.find(
          (r) => String(r.organization_id) === orgPelitaId,
        ) as { case_count?: number } | undefined;
      });
      expect(Number(melAfterDelete?.case_count ?? 0)).toBe(
        Number(melBefore?.case_count ?? 0) - 1,
      );

      // Pulihkan kasus kembali ke daftar aktif
      await restoreSoftDeletedCase(editorCtx, { caseId: created.id });
      const activeAfterRestore = await listCasesForOrg(editorCtx);
      expect(activeAfterRestore.some((c) => c.id === created.id)).toBe(true);
    });

    it("mendukung pratinjau dokumen RAG sesuai ekstensi dan soft-delete + RBAC dokumen pustaka", async () => {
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
      const liteLlmOverrides = {
        baseUrl: mockBaseUrl,
        masterKey: "test-litellm-key",
      };

      const csvDoc = await createContextDocument(editorCtx, {
        title: "Data Kerukunan Kecamatan Cirebon",
        source: "FKUB Cirebon",
        file: {
          filename: "kerukunan.csv",
          mimeType: "text/csv",
          buffer: Buffer.from(
            "kecamatan,forum,status\nHarjamukti,Forum Warga Damai,Aktif\nLemahwungkuk,Silaturahmi Kampung,Aktif\n",
            "utf8",
          ),
        },
      });
      createdDocIds.push(csvDoc.id);

      const csvPreview = await buildContextDocumentPreview(editorCtx, csvDoc.id);
      expect(csvPreview.previewMode).toBe("csv");
      expect(csvPreview.csvData?.headers).toEqual([
        "kecamatan",
        "forum",
        "status",
      ]);
      expect(csvPreview.csvData?.rows).toHaveLength(2);

      const mdDoc = await createContextDocument(editorCtx, {
        title: "Catatan Moderasi Dialog Cirebon",
        source: "Bersinergi",
        file: {
          filename: "panduan.md",
          mimeType: "text/markdown",
          buffer: Buffer.from(
            "# Prinsip Dialog\n\n- Utamakan empati warga Cirebon.\n- Verifikasi fakta rujukan.\n",
            "utf8",
          ),
        },
      });
      createdDocIds.push(mdDoc.id);

      const mdPreview = await buildContextDocumentPreview(editorCtx, mdDoc.id);
      expect(mdPreview.previewMode).toBe("markdown");
      expect(mdPreview.extractedText).toContain("Utamakan empati warga Cirebon.");

      // Reviewer memvalidasi dokumen Markdown
      await updateContextDocumentStatus(reviewerCtx, {
        documentId: mdDoc.id,
        status: "validated",
        validatorName: "Kang Ahmad",
        liteLlmOverrides,
      });

      // Editor tidak diizinkan menghapus dokumen yang sudah berstatus validated
      await expect(
        softDeleteContextDocument(editorCtx, { documentId: mdDoc.id }),
      ).rejects.toMatchObject({
        statusCode: 403,
        errorCode: "FORBIDDEN_DELETE_DOCUMENT",
      } satisfies Partial<ContextDocumentError>);

      // Reviewer berhak menghapus dokumen tervalidasi -> chunk langsung dibersihkan & dikeluarkan dari RAG
      await softDeleteContextDocument(reviewerCtx, {
        documentId: mdDoc.id,
        reason: "Diganti edisi baru",
      });

      const activeDocs = await listContextDocuments(reviewerCtx);
      expect(activeDocs.some((d) => d.id === mdDoc.id)).toBe(false);

      const deletedDocs = await listContextDocuments(reviewerCtx, {
        onlyDeleted: true,
      });
      expect(deletedDocs.some((d) => d.id === mdDoc.id)).toBe(true);

      await withRlsContext(reviewerCtx, async (tx) => {
        const chunks = await tx
          .select()
          .from(contextChunks)
          .where(eq(contextChunks.documentId, mdDoc.id));
        expect(chunks).toHaveLength(0);
      });

      const ragResults = await retrieveValidatedRagChunks(reviewerCtx, {
        queryText: "empati warga cirebon verifikasi fakta",
        liteLlmOverrides,
      });
      expect(ragResults.some((r) => r.documentId === mdDoc.id)).toBe(false);

      // Pemulihan dokumen kembali sebagai Draf
      await restoreContextDocument(reviewerCtx, { documentId: mdDoc.id });
      const restoredList = await listContextDocuments(reviewerCtx);
      const restoredDoc = restoredList.find((d) => d.id === mdDoc.id);
      expect(restoredDoc?.status).toBe("draft");
    });

    it("mengatur status aktif/nonaktif prompting serta target dan max output tokens dari Admin Model", async () => {
      const adminCtx = {
        organizationId: orgBersinergiId,
        userId: adminId,
        role: "admin",
      };
      const editorCtx = {
        organizationId: orgPelitaId,
        userId: editorPelitaId,
        role: "editor",
      };
      const liteLlmOverrides = {
        baseUrl: mockBaseUrl,
        masterKey: "test-litellm-key",
      };

      const testCase = await createRedactedCase(editorCtx, {
        title: "Uji Config Token & Toggle Prompting",
        sourcePlatform: "x",
        rawText: "Contoh unggahan untuk memverifikasi konfigurasi token output AI.",
      });
      createdCaseIds.push(testCase.id);

      const baseRoute = analysisSnapshot ?? {
        primaryModel: "fallback-groq-oss",
        fallbackOrder: ["fallback-groq-qwen"],
      };

      // 1. Matikan prompting untuk analysis-model
      await updateModelRouteConfig(adminCtx, {
        aliasName: "analysis-model",
        primaryModel: baseRoute.primaryModel,
        fallbackOrder: baseRoute.fallbackOrder,
        isEnabled: false,
        maxOutputTokens: 1500,
        outputTokenTarget: 650,
        configPath: tempLiteLlmConfig,
      });

      await expect(
        runCaseAnalysis(editorCtx, {
          caseId: testCase.id,
          liteLlmOverrides,
        }),
      ).rejects.toMatchObject({
        statusCode: 503,
        errorCode: "WORKFLOW_DISABLED",
      } satisfies Partial<AiGatewayError>);

      // 2. Aktifkan kembali dengan batas output token 1500 & target 650
      await updateModelRouteConfig(adminCtx, {
        aliasName: "analysis-model",
        primaryModel: baseRoute.primaryModel,
        fallbackOrder: baseRoute.fallbackOrder,
        isEnabled: true,
        maxOutputTokens: 1500,
        outputTokenTarget: 650,
        configPath: tempLiteLlmConfig,
      });

      await runCaseAnalysis(editorCtx, {
        caseId: testCase.id,
        liteLlmOverrides,
      });

      expect(capturedMaxTokens).toBe(1500);
      expect(capturedSystemPrompt).toContain("650 token");
      expect(capturedSystemPrompt).toContain("1500 token");
    });
  },
);
