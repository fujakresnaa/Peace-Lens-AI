import "dotenv/config";
import http from "node:http";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db, withRlsContext } from "@/db";
import { checklistTemplates, organizations, styleGuides, users } from "@/db/schema";
import { listAiStandardsAuditLogs } from "@/lib/ai-standards-audit";
import {
  AnalysisParameterError,
  createAnalysisParameter,
  deleteAnalysisParameter,
  listAnalysisParameters,
  updateAnalysisParameter,
} from "@/lib/analysis-params-service";
import { ForbiddenError } from "@/lib/session";
import {
  ChecklistTemplateError,
  createChecklistTemplate,
  deleteChecklistTemplate,
  listChecklistTemplates,
  updateChecklistTemplate,
} from "@/lib/checklist-service";
import {
  getEffectiveStyleGuide,
  getStyleGuideSettings,
  upsertStyleGuide,
} from "@/lib/style-guide-service";
import {
  SystemCoreRuleError,
  createSystemCoreRule,
  deleteSystemCoreRule,
  formatCoreRulesForPrompt,
  listSystemCoreRules,
  updateSystemCoreRule,
} from "@/lib/system-rules-service";
import { runAnalysisWorkflow, runCheckWorkflow } from "@/lib/workflow-engine";

const hasDb = Boolean(process.env.DATABASE_URL);

describe.skipIf(!hasDb)("Pedoman Gaya Bahasa Bersama (Style Guide + RLS + Pemeriksa ETK-03)", () => {
  let mockLiteLlmServer: http.Server;
  let mockBaseUrl: string;
  let lastAnalysisSystemPrompt = "";
  let orgPelitaId: string;
  let orgSuaraId: string;
  let editorPelitaId: string;
  let reviewerPelitaId: string;
  let createdOrgStyleId = "";

  beforeAll(async () => {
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
    editorPelitaId = pelitaUsers.find((u) => u.role === "editor")!.id;
    reviewerPelitaId = pelitaUsers.find((u) => u.role === "reviewer")!.id;

    const templates = await db.select().from(checklistTemplates);

    mockLiteLlmServer = http.createServer((req, res) => {
      if (req.method !== "POST" || req.url !== "/v1/chat/completions") {
        res.statusCode = 404;
        res.end();
        return;
      }
      const chunks: Buffer[] = [];
      req.on("data", (chunk: Buffer) => chunks.push(chunk));
      req.on("end", () => {
        const bodyRaw = Buffer.concat(chunks).toString("utf8");
        const parsed = bodyRaw
          ? (JSON.parse(bodyRaw) as {
              model?: string;
              messages?: Array<{ role: string; content: string }>;
            })
          : {};
        res.setHeader("Content-Type", "application/json");
        if (parsed.model === "analysis-model") {
          lastAnalysisSystemPrompt =
            parsed.messages?.find((m) => m.role === "system")?.content ?? "";
          res.end(
            JSON.stringify({
              id: "chatcmpl_style_analysis_01",
              model: "groq/openai/gpt-oss-120b",
              usage: {
                prompt_tokens: 140,
                completion_tokens: 90,
                total_tokens: 230,
              },
              choices: [
                {
                  message: {
                    role: "assistant",
                    content: JSON.stringify({
                      narrative_type: "Misinformasi perayaan warga",
                      target_groups: ["Warga lokal Cirebon"],
                      manipulation_techniques: ["Generalisasi"],
                      risk_level: "sedang",
                      nve_indication: false,
                      nve_notes: "Tidak ada ajakan kekerasan.",
                      should_respond: "pantau",
                      recommendation_reason:
                        "Perlu pantauan dan edukasi ringan dari tim media.",
                    }),
                  },
                },
              ],
            }),
          );
          return;
        }

        res.end(
          JSON.stringify({
            id: "chatcmpl_style_cek_01",
            model: "groq/openai/gpt-oss-120b",
            usage: { prompt_tokens: 100, completion_tokens: 120, total_tokens: 220 },
            choices: [
              {
                message: {
                  role: "assistant",
                  content: JSON.stringify({
                    items: templates.map((t) => ({
                      code: t.code,
                      ai_status_hint: "lulus_saran",
                      ai_note: `Catatan model untuk ${t.code}.`,
                    })),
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
    if (createdOrgStyleId) {
      await db
        .delete(styleGuides)
        .where(eq(styleGuides.id, createdOrgStyleId));
    }
    await new Promise<void>((resolve) => mockLiteLlmServer.close(() => resolve()));
  });

  it("menggabungkan Pedoman Bersama + Penyesuaian LSM dengan aman per peran & menandai ETK-03 bila draf memuat frasa terlarang", async () => {
    const editorCtx = {
      organizationId: orgPelitaId,
      userId: editorPelitaId,
      role: "editor" as const,
    };
    const reviewerCtx = {
      organizationId: orgPelitaId,
      userId: reviewerPelitaId,
      role: "reviewer" as const,
    };
    const otherOrgCtx = {
      organizationId: orgSuaraId,
      userId: editorPelitaId,
      role: "editor" as const,
    };

    // 1. Global seeded style guide tersedia untuk dibaca semua peran
    const initial = await getStyleGuideSettings(editorCtx);
    expect(initial.globalGuide).not.toBeNull();
    expect(initial.globalGuide!.forbiddenPhrases.length).toBeGreaterThan(0);

    // 2. Editor dilarang mengubah global maupun organization style guide
    await expect(
      upsertStyleGuide(editorCtx, {
        scope: "organization",
        name: "Tidak diizinkan",
        voiceSummary: "Tes",
        structureRules: "Tes",
        platformRules: {},
        forbiddenPhrases: [],
        preferredPhrases: [],
        sampleExamples: "",
      }),
    ).rejects.toBeInstanceOf(ForbiddenError);

    // 3. Reviewer dilarang mengubah global style guide lintas LSM
    await expect(
      upsertStyleGuide(reviewerCtx, {
        scope: "global",
        name: "Global ilegal",
        voiceSummary: "Tes",
        structureRules: "Tes",
        platformRules: {},
        forbiddenPhrases: [],
        preferredPhrases: [],
        sampleExamples: "",
      }),
    ).rejects.toBeInstanceOf(ForbiddenError);

    // 4. Reviewer bisa menyimpan catatan tambahan khusus LSM-nya dan terisolasi dari LSM lain
    const savedOrg = await upsertStyleGuide(reviewerCtx, {
      scope: "organization",
      name: "Pedoman Gaya Pelita Cirebon",
      voiceSummary: "Tambahkan salam guyub pemuda Cirebon.",
      structureRules: "Cantumkan nomor layanan pengaduan warga resmi bila relevan.",
      platformRules: { instagram: "Utamakan format carousel 4 slide." },
      forbiddenPhrases: ["oknum pengganggu"],
      preferredPhrases: [
        { avoid: "orang itu", use: "rekan warga kita" },
      ],
      sampleExamples: "Sedulur muda Cirebon, yuk jaga dialog ramah di kampung.",
      isActive: true,
    });
    createdOrgStyleId = savedOrg.id;

    const effectivePelita = await getEffectiveStyleGuide(editorCtx);
    expect(effectivePelita.hasOrgOverride).toBe(true);
    expect(effectivePelita.forbiddenPhrases).toContain("oknum pengganggu");
    expect(effectivePelita.forbiddenPhrases).toContain("dasar intoleran");

    // LSM lain tidak melihat catatan tambahan milik Pelita Cirebon
    const effectiveSuara = await getEffectiveStyleGuide(otherOrgCtx);
    expect(effectiveSuara.hasOrgOverride).toBe(false);
    expect(effectiveSuara.forbiddenPhrases).not.toContain("oknum pengganggu");

    // 5. Deteksi deterministik ETK-03 di workflow cek bila draf memakai frasa terlarang
    const templates = await db.select().from(checklistTemplates);
    const checkOutput = await runCheckWorkflow(reviewerCtx, {
      draftContent:
        "Sudah jelas kalian itu dasar intoleran dan oknum pengganggu kampung.",
      citations: [],
      checklistItems: templates.map((t) => ({
        code: t.code,
        category: t.category,
        title: t.title,
        description: t.description,
      })),
      platform: "instagram",
      userIdentifier: `${orgPelitaId}:${reviewerPelitaId}`,
      overrides: {
        baseUrl: mockBaseUrl,
        masterKey: "test-litellm-key",
      },
    });

    const etk03 = checkOutput.data.items.find((i) => i.code === "ETK-03");
    expect(etk03).toBeDefined();
    expect(etk03!.ai_status_hint).toBe("perlu_perhatian");
    expect(etk03!.ai_note).toContain("pedoman gaya bersama");
    expect(etk03!.ai_note).toContain("oknum pengganggu");

    // Pastikan tidak meninggalkan baris ekstra di luar RLS
    await withRlsContext(reviewerCtx, async (tx) => {
      const orgRows = await tx
        .select()
        .from(styleGuides)
        .where(eq(styleGuides.organizationId, orgPelitaId));
      expect(orgRows).toHaveLength(1);
    });
  });

  it("mengelola CRUD butir checklist kelayakan hanya oleh Admin Bersinergi dengan validasi duplikat & audit", async () => {
    const [bersinergi] = await db
      .select()
      .from(organizations)
      .where(eq(organizations.slug, "bersinergi"))
      .limit(1);
    const [admin] = await db
      .select()
      .from(users)
      .where(eq(users.role, "admin"))
      .limit(1);

    const adminCtx = {
      organizationId: bersinergi.id,
      userId: admin.id,
      role: "admin" as const,
    };
    const editorCtx = {
      organizationId: orgPelitaId,
      userId: editorPelitaId,
      role: "editor" as const,
    };
    const reviewerCtx = {
      organizationId: orgPelitaId,
      userId: reviewerPelitaId,
      role: "reviewer" as const,
    };

    // 1. Editor dan Reviewer tidak boleh menambah/mengubah checklist koalisi
    await expect(
      createChecklistTemplate(editorCtx, {
        code: "AKR-98",
        category: "akurasi",
        title: "Tidak diizinkan untuk editor",
        description: "Percobaan membuat checklist tanpa hak akses admin.",
        syncFiles: false,
      }),
    ).rejects.toBeInstanceOf(ForbiddenError);

    await expect(
      createChecklistTemplate(reviewerCtx, {
        code: "AKR-98",
        category: "akurasi",
        title: "Tidak diizinkan untuk reviewer",
        description: "Percobaan membuat checklist oleh reviewer LSM.",
        syncFiles: false,
      }),
    ).rejects.toBeInstanceOf(ForbiddenError);

    // 2. Admin dapat menambah, memperbarui, menonaktifkan, lalu menghapus butir uji
    const createdRes = await createChecklistTemplate(adminCtx, {
      code: "AKR-99",
      category: "akurasi",
      title: "Verifikasi konteks acara daerah Cirebon",
      description: "Pastikan penanggalan tradisi maupun acara warga Cirebon akurat.",
      sortOrder: 99,
      isRequired: false,
      isActive: true,
      syncFiles: false,
    });

    try {
      expect(createdRes.template.code).toBe("AKR-99");

      await expect(
        createChecklistTemplate(adminCtx, {
          code: "AKR-99",
          category: "akurasi",
          title: "Duplikat kode checklist",
          description: "Seharusnya ditolak karena kode sudah dipakai.",
          syncFiles: false,
        }),
      ).rejects.toMatchObject({
        statusCode: 409,
        errorCode: "DUPLICATE_CHECKLIST_CODE",
      } satisfies Partial<ChecklistTemplateError>);

      const updatedRes = await updateChecklistTemplate(
        adminCtx,
        createdRes.template.id,
        {
          title: "Verifikasi acara & tradisi Cirebon (terbarui)",
          isActive: false,
          syncFiles: false,
        },
      );
      expect(updatedRes.template.title).toContain("terbarui");
      expect(updatedRes.template.isActive).toBe(false);

      const allItems = await listChecklistTemplates(adminCtx);
      const activeOnly = await listChecklistTemplates(adminCtx, {
        activeOnly: true,
      });
      expect(allItems.some((i) => i.code === "AKR-99")).toBe(true);
      expect(activeOnly.some((i) => i.code === "AKR-99")).toBe(false);
    } finally {
      await deleteChecklistTemplate(adminCtx, createdRes.template.id, {
        syncFiles: false,
      });
    }
  });

  it("mengelola CRUD Aturan Sistem Inti AI dari database & menyuntikkannya ke prompt AI", async () => {
    const [bersinergi] = await db
      .select()
      .from(organizations)
      .where(eq(organizations.slug, "bersinergi"))
      .limit(1);
    const [admin] = await db
      .select()
      .from(users)
      .where(eq(users.role, "admin"))
      .limit(1);

    const adminCtx = {
      organizationId: bersinergi.id,
      userId: admin.id,
      role: "admin" as const,
    };
    const editorCtx = {
      organizationId: orgPelitaId,
      userId: editorPelitaId,
      role: "editor" as const,
    };

    const seededRules = await listSystemCoreRules({ activeOnly: true });
    expect(seededRules.length).toBeGreaterThanOrEqual(5);
    expect(formatCoreRulesForPrompt(seededRules)).toContain("PRN-01");

    await expect(
      createSystemCoreRule(editorCtx, {
        code: "PRN-99",
        domainId: "Ilegal",
        ruleId: "Editor tidak boleh mengubah aturan sistem inti AI.",
        syncFiles: false,
      }),
    ).rejects.toBeInstanceOf(ForbiddenError);

    const created = await createSystemCoreRule(adminCtx, {
      code: "PRN-99",
      domainId: "Uji Aturan Inti",
      domainEn: "Core Rule Test",
      ruleId: "Pastikan seluruh konten mengutamakan dialog damai Cirebon.",
      ruleEn: "Ensure all content prioritizes peaceful Cirebon dialogue.",
      sortOrder: 99,
      isActive: true,
      syncFiles: false,
    });

    try {
      expect(created.rule.code).toBe("PRN-99");
      await expect(
        createSystemCoreRule(adminCtx, {
          code: "PRN-99",
          domainId: "Duplikat",
          ruleId: "Seharusnya ditolak karena kode sama sudah ada.",
          syncFiles: false,
        }),
      ).rejects.toMatchObject({
        statusCode: 409,
        errorCode: "DUPLICATE_RULE_CODE",
      } satisfies Partial<SystemCoreRuleError>);

      const updated = await updateSystemCoreRule(adminCtx, created.rule.id, {
        ruleId: "Aturan sistem inti terbarui untuk dialog damai lokal Cirebon.",
        isActive: false,
        syncFiles: false,
      });
      expect(updated.rule.isActive).toBe(false);
      expect(updated.rule.ruleId).toContain("terbarui");
      expect(updated.rule.updatedByName).toBe(admin.name);
    } finally {
      await deleteSystemCoreRule(adminCtx, created.rule.id, {
        syncFiles: false,
      });
    }
  });

  it("mengelola parameter analisa kasus, menyuntikkan ke prompt analisis AI, dan mencatat log audit creator/updater standar AI", async () => {
    const [bersinergi] = await db
      .select()
      .from(organizations)
      .where(eq(organizations.slug, "bersinergi"))
      .limit(1);
    const [admin] = await db
      .select()
      .from(users)
      .where(eq(users.role, "admin"))
      .limit(1);

    expect(bersinergi).toBeDefined();
    expect(admin).toBeDefined();

    const adminCtx = {
      organizationId: bersinergi.id,
      userId: admin.id,
      role: "admin" as const,
    };
    const editorCtx = {
      organizationId: orgPelitaId,
      userId: editorPelitaId,
      role: "editor" as const,
    };

    await expect(
      createAnalysisParameter(editorCtx, {
        parameterGroup: "narrative_category",
        code: "NAR-99",
        labelId: "Ilegal",
        criteriaId: "Editor tidak boleh menambah parameter global.",
        syncFiles: false,
      }),
    ).rejects.toBeInstanceOf(ForbiddenError);

    const initialParams = await listAnalysisParameters();
    expect(initialParams.length).toBeGreaterThanOrEqual(15);
    const coreRiskParam = initialParams.find(
      (p) => p.parameterGroup === "risk_level" && p.code === "sedang",
    );
    expect(coreRiskParam).toBeDefined();

    await expect(
      deleteAnalysisParameter(adminCtx, coreRiskParam!.id, { syncFiles: false }),
    ).rejects.toMatchObject({
      statusCode: 422,
      errorCode: "SYSTEM_ENUM_LOCKED",
    } satisfies Partial<AnalysisParameterError>);

    const createdParam = await createAnalysisParameter(adminCtx, {
      parameterGroup: "narrative_category",
      code: "NAR-99",
      labelId: "Klaim Bantuan Palsu",
      labelEn: "Fake Aid Claim",
      criteriaId: "Narasi hoaks bantuan sosial berbasis sentimen kelompok.",
      criteriaEn: "Fake social aid claims exploiting group sentiment.",
      badgeTone: "warning",
      sortOrder: 99,
      isActive: true,
      syncFiles: false,
    });

    try {
      expect(createdParam.parameter.createdBy).toBe(admin.id);
      expect(createdParam.parameter.createdByName).toBe(admin.name);
      expect(createdParam.parameter.createdAt).toBeTruthy();

      const updatedParam = await updateAnalysisParameter(
        adminCtx,
        createdParam.parameter.id,
        {
          labelId: "Klaim Bansos Menyesatkan",
          badgeTone: "danger",
          syncFiles: false,
        },
      );
      expect(updatedParam.parameter.labelId).toBe("Klaim Bansos Menyesatkan");
      expect(updatedParam.parameter.updatedByName).toBe(admin.name);

      await runAnalysisWorkflow({
        redactedText: "Katanya bantuan warga desa dialihkan untuk kelompok tertentu saja.",
        sourcePlatform: "facebook",
        userIdentifier: `${bersinergi.id}:${admin.id}`,
        overrides: {
          baseUrl: mockBaseUrl,
          masterKey: "test-mock-key",
        },
      });

      expect(lastAnalysisSystemPrompt).toContain(
        "KETENTUAN PARAMETER ANALISIS KASUS",
      );
      expect(lastAnalysisSystemPrompt).toContain("[NAR-99] Klaim Bansos Menyesatkan");

      const auditRows = await listAiStandardsAuditLogs(editorCtx, 60);
      expect(
        auditRows.some(
          (row) =>
            row.entityType === "analysis_parameter" &&
            row.action === "analysis_parameter.created" &&
            row.metadata.code === "NAR-99",
        ),
      ).toBe(true);
      expect(
        auditRows.some(
          (row) =>
            row.entityType === "analysis_parameter" &&
            row.action === "analysis_parameter.updated" &&
            row.actorName === admin.name,
        ),
      ).toBe(true);

      const settings = await getStyleGuideSettings(adminCtx);
      expect(settings.globalGuide?.updatedAt).toBeTruthy();
      const templates = await listChecklistTemplates(adminCtx);
      expect(templates.length).toBeGreaterThan(0);
    } finally {
      await deleteAnalysisParameter(adminCtx, createdParam.parameter.id, {
        syncFiles: false,
      });
    }
  });
});
