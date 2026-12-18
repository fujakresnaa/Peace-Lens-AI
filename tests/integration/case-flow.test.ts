import "dotenv/config";
import http from "node:http";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db, withRlsContext } from "@/db";
import {
  auditLogs,
  cases,
  checklistTemplates,
  modelUsageLogs,
  organizations,
  users,
} from "@/db/schema";
import {
  createRedactedCase,
  generateCaseDrafts,
  getCaseWorkspace,
  markCaseReadyToPublish,
  runAiChecklistNotes,
  runCaseAnalysis,
  saveAnalysisCorrection,
  saveHumanDraftVersion,
  toggleHumanChecklistItem,
} from "@/lib/case-service";
import { AiGatewayError } from "@/lib/litellm-client";

const hasDb = Boolean(process.env.DATABASE_URL);

describe.skipIf(!hasDb)("Alur End-to-End Satu Kasus (Tempel Teks -> Analisis -> Draf -> Cek)", () => {
  let mockLiteLlmServer: http.Server;
  let mockBaseUrl: string;
  let forceRateLimit = false;
  let receivedPromptInAnalysis = "";
  let receivedPromptInDraft = "";

  let orgId: string;
  let editorId: string;
  let reviewerId: string;
  let createdCaseId = "";

  beforeAll(async () => {
    const [pelita] = await db
      .select()
      .from(organizations)
      .where(eq(organizations.slug, "lsm-pelita-cirebon"))
      .limit(1);
    if (!pelita) {
      throw new Error("Jalankan db:migrate dan db:seed sebelum integration test.");
    }
    orgId = pelita.id;

    const orgUsers = await db
      .select()
      .from(users)
      .where(eq(users.organizationId, orgId));
    editorId = orgUsers.find((u) => u.role === "editor")!.id;
    reviewerId = orgUsers.find((u) => u.role === "reviewer")!.id;

    const templates = await db.select().from(checklistTemplates);

    // Server LiteLLM tiruan untuk menguji endpoint /v1/chat/completions & /v1/embeddings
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
            model: "gemini/gemini-embedding-001",
            data: [{ embedding: [0.2, 0.4, 0.6, 0.8] }],
          }),
        );
        return;
      }

      if (req.url !== "/v1/chat/completions") {
        res.statusCode = 404;
        res.end();
        return;
      }

      if (forceRateLimit) {
        res.statusCode = 429;
        res.setHeader("Content-Type", "application/json");
        res.end(
          JSON.stringify({
            error: { code: "rate_limit", message: "429 Too Many Requests" },
          }),
        );
        return;
      }

      const chunks: Buffer[] = [];
      req.on("data", (c) => chunks.push(c));
      req.on("end", () => {
        const authHeader = req.headers.authorization || "";
        if (!authHeader.includes("test-litellm-key")) {
          res.statusCode = 401;
          res.end(JSON.stringify({ error: { message: "Unauthorized" } }));
          return;
        }

        const body = JSON.parse(Buffer.concat(chunks).toString("utf8")) as {
          model?: string;
          messages?: Array<{ role: string; content: string }>;
        };
        const userMessage =
          body.messages?.find((m) => m.role === "user")?.content ?? "";

        res.setHeader("Content-Type", "application/json");

        if (body.model === "analysis-model") {
          receivedPromptInAnalysis = userMessage;
          res.end(
            JSON.stringify({
              id: "chatcmpl_analisis_01",
              model: "gemini/gemini-2.5-flash-lite",
              usage: {
                prompt_tokens: 140,
                completion_tokens: 180,
                total_tokens: 320,
              },
              choices: [
                {
                  message: {
                    role: "assistant",
                    content: JSON.stringify({
                      narrative_type: "Provokasi intoleransi ruang ibadah",
                      target_groups: ["Warga lintas iman Cirebon"],
                      manipulation_techniques: ["Framing ancaman", "Generalisasi"],
                      risk_level: "tinggi",
                      nve_indication: false,
                      nve_notes:
                        "Menggunakan retorika eksklusif tanpa ajakan kekerasan fisik.",
                      should_respond: "perlu",
                      recommendation_reason:
                        "Perlu klarifikasi tenang dengan data kerukunan warga setempat.",
                    }),
                  },
                },
              ],
            }),
          );
          return;
        }

        if (body.model === "draft-model") {
          receivedPromptInDraft = userMessage;
          res.end(
            JSON.stringify({
              id: "chatcmpl_draf_01",
              model: "gemini/gemini-2.5-flash",
              usage: {
                prompt_tokens: 260,
                completion_tokens: 350,
                total_tokens: 610,
              },
              choices: [
                {
                  message: {
                    role: "assistant",
                    content: JSON.stringify({
                      options: [
                        {
                          option_label: "Opsi 1 - Dialog Warga Cirebon",
                          content:
                            "Sedulur Cirebon, mari cek kembali informasi sebelum diteruskan. Ruang bersama kita terjaga karena saling menghormati.",
                          citations: [
                            {
                              title: "Pedoman Literasi Damai Cirebon",
                              source: "Bersinergi (Tervalidasi)",
                              excerpt: "Prinsip tabayyun dan empati lokal.",
                            },
                          ],
                          unverified_claims: [],
                        },
                        {
                          option_label: "Opsi 2 - Fakta & Ajakan Tenang",
                          content:
                            "Data forum warga menunjukkan dialog berjalan baik [perlu diverifikasi]. Mari hindari narasi yang memecah persaudaraan.",
                          citations: [],
                          unverified_claims: [
                            "Data forum warga menunjukkan dialog berjalan baik",
                          ],
                        },
                      ],
                    }),
                  },
                },
              ],
            }),
          );
          return;
        }

        if (body.model === "check-model") {
          res.end(
            JSON.stringify({
              id: "chatcmpl_cek_01",
              model: "groq/openai/gpt-oss-120b",
              usage: {
                prompt_tokens: 190,
                completion_tokens: 220,
                total_tokens: 410,
              },
              choices: [
                {
                  message: {
                    role: "assistant",
                    content: JSON.stringify({
                      items: templates.map((t) => ({
                        code: t.code,
                        ai_status_hint:
                          t.code === "AKR-02" ? "perlu_verifikasi" : "lulus_saran",
                        ai_note: `Catatan pemeriksaan awal untuk ${t.code}`,
                      })),
                    }),
                  },
                },
              ],
            }),
          );
          return;
        }

        res.statusCode = 400;
        res.end(JSON.stringify({ error: { message: "Unknown model alias" } }));
      });
    });

    await new Promise<void>((resolve) => {
      mockLiteLlmServer.listen(0, "127.0.0.1", () => resolve());
    });
    const addr = mockLiteLlmServer.address() as { port: number };
    mockBaseUrl = `http://127.0.0.1:${addr.port}`;
  });

  afterAll(async () => {
    if (createdCaseId) {
      await withRlsContext(
        { organizationId: orgId, userId: editorId, role: "editor" },
        async (tx) => {
          await tx.delete(cases).where(eq(cases.id, createdCaseId));
        },
      );
    }
    await new Promise<void>((resolve) => mockLiteLlmServer.close(() => resolve()));
  });

  it("menjalankan siklus penuh kasus, menjaga privasi PII, menyuntikkan Pedoman Gaya Bersama, dan mengunci Siap Terbit sebelum checklist selesai", async () => {
    const ctx = { organizationId: orgId, userId: editorId, role: "editor" };
    const liteLlmOverrides = {
      baseUrl: mockBaseUrl,
      masterKey: "test-litellm-key",
    };

    // 1. Tempel teks bermasalah berisi PII -> disensor sebelum disimpan
    const created = await createRedactedCase(ctx, {
      title: "Provokasi kegiatan warga Cirebon",
      sourcePlatform: "instagram",
      rawText:
        "Lihat postingan @akun_provokator di https://instagram.com/akun_provokator! Hubungi 081234567890 atau pelaku@mail.id NIK 3209012345678901. Jangan beri izin warga minoritas!",
    });
    createdCaseId = created.id;

    expect(created.redactedText).not.toContain("@akun_provokator");
    expect(created.redactedText).not.toContain("081234567890");
    expect(created.redactedText).not.toContain("pelaku@mail.id");
    expect(created.redactedText).not.toContain("3209012345678901");

    // 2. Uji pesan error ramah 429 tanpa menghilangkan data kasus
    forceRateLimit = true;
    await expect(
      runCaseAnalysis(ctx, { caseId: created.id, liteLlmOverrides }),
    ).rejects.toBeInstanceOf(AiGatewayError);
    forceRateLimit = false;

    // 3. Jalankan Analisis via LiteLLM -> pastikan PII sudah hilang saat sampai di LLM
    const analysis = await runCaseAnalysis(ctx, {
      caseId: created.id,
      liteLlmOverrides,
    });
    expect(receivedPromptInAnalysis).not.toContain("@akun_provokator");
    expect(analysis.riskLevel).toBe("tinggi");

    // 4. Manusia mengoreksi hasil analisis
    const corrected = await saveAnalysisCorrection(ctx, {
      caseId: created.id,
      correction: {
        narrative_type: "Provokasi intoleransi lokal Cirebon",
        target_groups: ["Warga lintas iman Cirebon"],
        manipulation_techniques: ["Framing ancaman"],
        risk_level: "sedang",
        nve_indication: false,
        nve_notes: "Belum ada ancaman kekerasan langsung.",
        should_respond: "perlu",
        recommendation_reason: "Klarifikasi edukatif bersama tokoh warga.",
      },
    });
    expect(corrected.isHumanCorrected).toBe(true);
    expect(corrected.riskLevel).toBe("sedang");

    // 5. Susun 2 opsi draf dari PostgreSQL RAG + Pedoman Gaya Bersama + simpan revisi versi manusia
    const draftResult = await generateCaseDrafts(ctx, {
      caseId: created.id,
      targetAudience: "Warga Cirebon usia 18-35",
      platform: "instagram",
      format: "caption",
      tone: "Hangat dan tenang",
      liteLlmOverrides,
    });
    expect(draftResult.versions).toHaveLength(2);
    expect(receivedPromptInDraft).toContain("PEDOMAN GAYA BAHASA BERSAMA:");

    const editedVersion = await saveHumanDraftVersion(ctx, {
      caseId: created.id,
      draftId: draftResult.draft.id,
      optionLabel: "Revisi final tim media",
      content:
        "Sedulur Cirebon, mari jaga kerukunan kampung kita bersama dengan saling memeriksa informasi sebelum berbagi.",
    });
    expect(editedVersion.versionNumber).toBe(3);

    // 6. Jalankan workflow Cek -> AI hanya isi catatan, humanChecked tetap false
    const checkRows = await runAiChecklistNotes(ctx, {
      caseId: created.id,
      draftVersionId: editedVersion.id,
      liteLlmOverrides,
    });
    expect(checkRows.length).toBeGreaterThan(0);
    expect(checkRows.every((r) => r.humanChecked === false)).toBe(true);

    // 7. Pastikan Siap Terbit DITOLAK sebelum checklist dicentang manusia (guard & DB trigger)
    await expect(
      markCaseReadyToPublish(ctx, {
        caseId: created.id,
        draftVersionId: editedVersion.id,
      }),
    ).rejects.toThrow(/Checklist belum lengkap/);

    let dbTriggerErrMessage = "";
    try {
      await withRlsContext(ctx, async (tx) => {
        await tx
          .update(cases)
          .set({ status: "ready_to_publish" })
          .where(eq(cases.id, created.id));
      });
    } catch (err) {
      const e = err as { message?: string; cause?: { message?: string } };
      dbTriggerErrMessage = `${e.message ?? ""} ${e.cause?.message ?? ""}`;
    }
    expect(dbTriggerErrMessage).toMatch(/CHECKLIST_INCOMPLETE/);

    // 8. Manusia mencentang semua butir wajib (misal dilakukan reviewer)
    const reviewerCtx = {
      organizationId: orgId,
      userId: reviewerId,
      role: "reviewer",
    };
    const workspace = await getCaseWorkspace(reviewerCtx, created.id);
    expect(workspace?.styleGuide?.name).toBeTruthy();

    for (const tmpl of workspace!.checklistTemplates.filter((t) => t.isRequired)) {
      await toggleHumanChecklistItem(reviewerCtx, {
        draftVersionId: editedVersion.id,
        templateId: tmpl.id,
        humanChecked: true,
        humanNote: "Terverifikasi oleh reviewer",
      });
    }

    // 9. Kini Siap Terbit BERHASIL + audit log & usage log tercatat
    const readyCase = await markCaseReadyToPublish(reviewerCtx, {
      caseId: created.id,
      draftVersionId: editedVersion.id,
    });
    expect(readyCase.status).toBe("ready_to_publish");

    await withRlsContext(ctx, async (tx) => {
      const usage = await tx
        .select()
        .from(modelUsageLogs)
        .where(eq(modelUsageLogs.caseId, created.id));
      expect(usage.length).toBeGreaterThanOrEqual(4); // 1 error 429 + 3 success

      const audits = await tx
        .select()
        .from(auditLogs)
        .where(eq(auditLogs.entityId, created.id));
      expect(audits.some((a) => a.action === "case.marked_ready_to_publish")).toBe(
        true,
      );
    });
  });
});
