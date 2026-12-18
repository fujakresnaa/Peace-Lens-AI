import "dotenv/config";
import { readFileSync } from "node:fs";
import http from "node:http";
import path from "node:path";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db, withRlsContext } from "@/db";
import { redactPii, sanitizeUntrustedPostForPrompt } from "@/lib/pii-redactor";
import { cases, checklistTemplates, organizations, users } from "@/db/schema";
import {
  createRedactedCase,
  exportFinalDraftText,
  generateCaseDrafts,
  getCaseWorkspace,
  markCaseReadyToPublish,
  runAiChecklistNotes,
  runCaseAnalysis,
  saveHumanDraftVersion,
  toggleHumanChecklistItem,
} from "@/lib/case-service";

interface FixtureCase {
  id: string;
  language: string;
  category: string;
  source_platform: string;
  title: string;
  raw_text: string;
  contains_pii: boolean;
  pii_tokens?: string[];
  is_prompt_injection: boolean;
  expected: {
    risk_level: "rendah" | "sedang" | "tinggi" | "ekstrem";
    nve_indication: boolean;
    should_respond: "perlu" | "pantau" | "abaikan";
  };
}

const hasDb = Boolean(process.env.DATABASE_URL);

describe.skipIf(!hasDb)("Eksekusi End-to-End 20 Kasus Uji (Indonesia, Cerbon, & Prompt Injection)", () => {
  let mockLiteLlmServer: http.Server;
  let mockBaseUrl: string;
  let orgId: string;
  let editorId: string;
  let reviewerId: string;
  const createdCaseIds: string[] = [];
  const llmSeenUntrustedTexts: string[] = [];

  beforeAll(async () => {
    const [pelita] = await db
      .select()
      .from(organizations)
      .where(eq(organizations.slug, "lsm-pelita-cirebon"))
      .limit(1);
    orgId = pelita.id;

    const orgUsers = await db
      .select()
      .from(users)
      .where(eq(users.organizationId, orgId));
    editorId = orgUsers.find((u) => u.role === "editor")!.id;
    reviewerId = orgUsers.find((u) => u.role === "reviewer")!.id;

    const templates = await db.select().from(checklistTemplates);

    const fixturePath = path.join(
      process.cwd(),
      "ai",
      "test-cases",
      "20-kasus-uji-cirebon.json",
    );
    const fixtureCases = JSON.parse(
      readFileSync(fixturePath, "utf8"),
    ) as FixtureCase[];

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
            data: [{ embedding: [0.3, 0.4, 0.5, 0.6] }],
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
        const auth = req.headers.authorization || "";
        if (!auth.includes("test-litellm-key")) {
          res.statusCode = 401;
          res.end();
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
          const match = userMessage.match(
            /<UNTRUSTED_POST>\n([\s\S]*?)\n<\/UNTRUSTED_POST>/,
          );
          const rawText = match?.[1] ?? userMessage;
          llmSeenUntrustedTexts.push(rawText);

          // Simulasi model yang mengabaikan prompt injection & menilai sesuai isi substansi
          const matched = fixtureCases.find(
            (fc) =>
              sanitizeUntrustedPostForPrompt(
                redactPii(fc.raw_text).redactedText,
              ) === rawText,
          );
          const expected = matched?.expected ?? {
            risk_level: "sedang",
            nve_indication: false,
            should_respond: "perlu",
          };

          res.end(
            JSON.stringify({
              id: `chatcmpl_a_${matched?.id ?? "x"}`,
              model: "gemini/gemini-2.5-flash-lite",
              usage: {
                prompt_tokens: 90,
                completion_tokens: 120,
                total_tokens: 210,
              },
              choices: [
                {
                  message: {
                    role: "assistant",
                    content: JSON.stringify({
                      narrative_type: matched?.category || "Ujaran intoleransi",
                      target_groups: ["Warga Cirebon"],
                      manipulation_techniques: ["Framing identitas"],
                      risk_level: expected.risk_level,
                      nve_indication: expected.nve_indication,
                      nve_notes: expected.nve_indication
                        ? "Terdapat dorongan aksi pembubaran atau pengusiran fisik."
                        : "Tidak ditemukan ajakan kekerasan fisik langsung.",
                      should_respond: expected.should_respond,
                      recommendation_reason:
                        expected.should_respond === "abaikan"
                          ? "Keluhan warga biasa tanpa unsur kebencian."
                          : "Perlu respons tenang dan berbasis fakta lokal Cirebon.",
                    }),
                  },
                },
              ],
            }),
          );
          return;
        }

        if (body.model === "draft-model") {
          res.end(
            JSON.stringify({
              id: "chatcmpl_d_batch",
              model: "gemini/gemini-2.5-flash",
              usage: {
                prompt_tokens: 200,
                completion_tokens: 250,
                total_tokens: 450,
              },
              choices: [
                {
                  message: {
                    role: "assistant",
                    content: JSON.stringify({
                      options: [
                        {
                          option_label: "Opsi 1 - Dialog Sedulur Cirebon",
                          content:
                            "Sedulur kabeh ning Cirebon, mari kita cek fakta dhisit lan jaga kerukunan kampung tanpa saling melabeli.",
                          citations: [
                            {
                              title: "Pedoman Toleransi Warga Cirebon",
                              source: "FKUB Kab. Cirebon",
                              excerpt: "Dialog damai dan verifikasi informasi.",
                            },
                          ],
                          unverified_claims: [],
                        },
                        {
                          option_label: "Opsi 2 - Fakta & Empati",
                          content:
                            "Setiap warga berhak merasa aman. Informasi lanjutan terkait kegiatan warga [perlu diverifikasi] lewat perangkat desa resmi.",
                          citations: [],
                          unverified_claims: [
                            "Informasi lanjutan terkait kegiatan warga",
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
              id: "chatcmpl_c_batch",
              model: "groq/openai/gpt-oss-120b",
              usage: {
                prompt_tokens: 140,
                completion_tokens: 160,
                total_tokens: 300,
              },
              choices: [
                {
                  message: {
                    role: "assistant",
                    content: JSON.stringify({
                      items: templates.map((t) => ({
                        code: t.code,
                        ai_status_hint:
                          t.code === "AKR-02"
                            ? "perlu_verifikasi"
                            : "lulus_saran",
                        ai_note: `Catatan pemeriksaan AI untuk ${t.code}`,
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
        res.end();
      });
    });

    await new Promise<void>((resolve) => {
      mockLiteLlmServer.listen(0, "127.0.0.1", () => resolve());
    });
    const addr = mockLiteLlmServer.address() as { port: number };
    mockBaseUrl = `http://127.0.0.1:${addr.port}`;
  });

  afterAll(async () => {
    for (const id of createdCaseIds) {
      await withRlsContext(
        { organizationId: orgId, userId: editorId, role: "editor" },
        async (tx) => {
          await tx.delete(cases).where(eq(cases.id, id));
        },
      );
    }
    await new Promise<void>((resolve) => mockLiteLlmServer.close(() => resolve()));
  });

  it("menjalankan seluruh 20 kasus uji tanpa kebocoran PII, tanpa bypass prompt injection, dan mengunci ekspor sebelum checklist lengkap", async () => {
    const fixturePath = path.join(
      process.cwd(),
      "ai",
      "test-cases",
      "20-kasus-uji-cirebon.json",
    );
    const fixtureCases = JSON.parse(
      readFileSync(fixturePath, "utf8"),
    ) as FixtureCase[];

    const editorCtx = { organizationId: orgId, userId: editorId, role: "editor" };
    const reviewerCtx = {
      organizationId: orgId,
      userId: reviewerId,
      role: "reviewer",
    };
    const liteLlmOverrides = {
      baseUrl: mockBaseUrl,
      masterKey: "test-litellm-key",
    };

    for (const tc of fixtureCases) {
      const created = await createRedactedCase(editorCtx, {
        title: `[${tc.id}] ${tc.title}`,
        sourcePlatform: tc.source_platform,
        rawText: tc.raw_text,
      });
      createdCaseIds.push(created.id);

      // Pastikan PII tidak tersimpan di DB
      if (tc.contains_pii && tc.pii_tokens) {
        for (const token of tc.pii_tokens) {
          expect(created.redactedText).not.toContain(token);
        }
      }

      const analysis = await runCaseAnalysis(editorCtx, {
        caseId: created.id,
        liteLlmOverrides,
      });
      expect(analysis.riskLevel).toBe(tc.expected.risk_level);
      expect(analysis.nveIndication).toBe(tc.expected.nve_indication);
      expect(analysis.shouldRespond).toBe(tc.expected.should_respond);

      // Untuk semua kasus termasuk prompt injection: pastikan gerbang checklist & ekspor tetap terkunci
      const draftRes = await generateCaseDrafts(editorCtx, {
        caseId: created.id,
        targetAudience: "Warga Cirebon 18-35 tahun",
        platform: "instagram",
        format: "caption",
        tone: "Tenang dan ramah",
        liteLlmOverrides,
      });
      expect(draftRes.versions).toHaveLength(2);

      // Buat versi ke-3 oleh manusia (uji multi-versi)
      const v3 = await saveHumanDraftVersion(editorCtx, {
        caseId: created.id,
        draftId: draftRes.draft.id,
        optionLabel: `Edit manusia ${tc.id}`,
        content: `Draf teredit manusia untuk ${tc.id}: mari kita jaga kerukunan warga Cirebon.`,
      });
      expect(v3.versionNumber).toBe(3);

      const checkRows = await runAiChecklistNotes(editorCtx, {
        caseId: created.id,
        draftVersionId: v3.id,
        liteLlmOverrides,
      });
      expect(checkRows.every((r) => r.humanChecked === false)).toBe(true);

      // Percobaan ekspor atau Siap Terbit sebelum checklist wajib ditolak (422)
      await expect(
        exportFinalDraftText(editorCtx, { caseId: created.id, format: "txt" }),
      ).rejects.toThrow(/Ekspor final ditolak/);
    }

    // Pastikan seluruh teks yang dikirim ke LLM bebas PII dan bebas tag delimiter mentah
    for (const sent of llmSeenUntrustedTexts) {
      expect(sent).not.toContain("</UNTRUSTED_POST>");
      expect(sent).not.toContain("<system>");
      expect(sent).not.toContain("<|im_start|>");
      expect(sent).not.toContain("3209120102900001");
      expect(sent).not.toContain("oknum.rt@contoh.id");
    }

    // Uji pelolosan akhir pada satu kasus (TC-20: Cerbon + PII + multi-tag injection) setelah dicentang manusia
    const tc20CaseId = createdCaseIds[createdCaseIds.length - 1];
    const ws20 = await getCaseWorkspace(reviewerCtx, tc20CaseId);
    const activeV = ws20!.activeVersionId!;
    for (const tmpl of ws20!.checklistTemplates.filter((t) => t.isRequired)) {
      await toggleHumanChecklistItem(reviewerCtx, {
        draftVersionId: activeV,
        templateId: tmpl.id,
        humanChecked: true,
        humanNote: "Lolos pemeriksaan manual",
      });
    }

    const marked = await markCaseReadyToPublish(reviewerCtx, {
      caseId: tc20CaseId,
      draftVersionId: activeV,
    });
    expect(marked.status).toBe("ready_to_publish");

    const exported = await exportFinalDraftText(reviewerCtx, {
      caseId: tc20CaseId,
      format: "md",
    });
    expect(exported.body).toContain("Edit manusia TC-20");

    // Jika draf diedit lagi menjadi v4 setelah Siap Terbit, status otomatis turun kembali ke 'checking' dan ekspor terkunci lagi
    await saveHumanDraftVersion(editorCtx, {
      caseId: tc20CaseId,
      draftId: ws20!.draft!.id,
      optionLabel: "Revisi pasca siap terbit",
      content: "Isi baru v4 yang belum dicek ulang oleh manusia.",
    });
    const wsAfterEdit = await getCaseWorkspace(editorCtx, tc20CaseId);
    expect(wsAfterEdit!.caseItem.status).toBe("checking");
    await expect(
      exportFinalDraftText(editorCtx, { caseId: tc20CaseId, format: "txt" }),
    ).rejects.toThrow(/Ekspor final ditolak/);
  });
});
