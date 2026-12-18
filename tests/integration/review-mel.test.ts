import "dotenv/config";
import http from "node:http";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db, withRlsContext } from "@/db";
import {
  cases,
  checklistTemplates,
  drafts,
  draftVersions,
  organizations,
  surveys,
  users,
} from "@/db/schema";
import {
  assignCaseReviewer,
  createRedactedCase,
  exportFinalDraftText,
  getCaseWorkspace,
  listCasesForOrg,
  markCaseReadyToPublish,
  recordManualPublication,
  refreshPublicationMetadata,
  submitCaseForReview,
  submitCaseReview,
  toggleHumanChecklistItem,
} from "@/lib/case-service";
import {
  exportMelCsv,
  getMelDashboardData,
  submitSatisfactionSurvey,
} from "@/lib/mel-service";

const hasDb = Boolean(process.env.DATABASE_URL);

describe.skipIf(!hasDb)("Tinjauan Reviewer (UC-05), Publikasi Manual (UC-06), & Dasbor MEL/CSV/Survei (UC-08)", () => {
  let orgPelitaId: string;
  let orgSuaraId: string;
  let adminId: string;
  let adminOrgId: string;
  let editorPelitaId: string;
  let reviewerPelitaId: string;
  let editorSuaraId: string;

  let createdCaseId = "";
  let createdSurveyId = "";

  beforeAll(async () => {
    const [bersinergi] = await db
      .select()
      .from(organizations)
      .where(eq(organizations.slug, "bersinergi"))
      .limit(1);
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

    adminOrgId = bersinergi.id;
    orgPelitaId = pelita.id;
    orgSuaraId = suara.id;

    const [admin] = await db
      .select()
      .from(users)
      .where(eq(users.role, "admin"))
      .limit(1);
    adminId = admin.id;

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
  });

  afterAll(async () => {
    if (createdCaseId) {
      await withRlsContext(
        { organizationId: orgPelitaId, userId: editorPelitaId, role: "editor" },
        async (tx) => {
          await tx.delete(cases).where(eq(cases.id, createdCaseId));
        },
      );
    }
    if (createdSurveyId) {
      await withRlsContext(
        { organizationId: orgPelitaId, userId: editorPelitaId, role: "editor" },
        async (tx) => {
          await tx.delete(surveys).where(eq(surveys.id, createdSurveyId));
        },
      );
    }
  });

  it("menjalankan tinjauan reviewer, pencatatan terbit manual, survei kepuasan, dan ekspor CSV MEL tanpa bocor antar LSM", async () => {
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
    const suaraCtx = {
      organizationId: orgSuaraId,
      userId: editorSuaraId,
      role: "editor",
    };
    const adminCtx = {
      organizationId: adminOrgId,
      userId: adminId,
      role: "admin",
    };

    // 1. Siapkan kasus + 1 draf versi awal
    const created = await createRedactedCase(editorCtx, {
      title: "Uji Tinjauan & MEL Pelita Cirebon",
      sourcePlatform: "instagram",
      rawText: "Klaim intoleransi warga di sekitar pasar Cirebon.",
    });
    createdCaseId = created.id;

    let draftVersionId = "";
    await withRlsContext(editorCtx, async (tx) => {
      const [analysis] = await tx
        .insert((await import("@/db/schema")).analyses)
        .values({
          caseId: created.id,
          organizationId: orgPelitaId,
          narrativeType: "Provokasi",
          targetGroups: ["Warga Cirebon"],
          manipulationTechniques: ["Generalisasi"],
          riskLevel: "sedang",
          nveIndication: false,
          nveNotes: "",
          shouldRespond: "perlu",
          recommendationReason: "Perlu klarifikasi sejuk.",
          aiRawOutput: {},
          createdBy: editorPelitaId,
        })
        .returning();

      const [draft] = await tx
        .insert(drafts)
        .values({
          caseId: created.id,
          analysisId: analysis.id,
          organizationId: orgPelitaId,
          targetAudience: "Warga Cirebon",
          platform: "instagram",
          format: "caption",
          tone: "Hangat",
          createdBy: editorPelitaId,
        })
        .returning();

      const [ver] = await tx
        .insert(draftVersions)
        .values({
          draftId: draft.id,
          organizationId: orgPelitaId,
          versionNumber: 1,
          optionLabel: "Opsi 1",
          content:
            "Sedulur Cirebon, mari kita cek kebenaran kabar bersama dan jaga kerukunan.",
          origin: "ai",
          createdBy: editorPelitaId,
        })
        .returning();

      draftVersionId = ver.id;
      await tx
        .update(cases)
        .set({ selectedDraftVersionId: ver.id })
        .where(eq(cases.id, created.id));
    });

    // 2. Tugaskan user reviewer, lalu ajukan tinjauan; editor ditolak jika ditugaskan sebagai reviewer atau menyetujui sendiri
    await expect(
      assignCaseReviewer(editorCtx, {
        caseId: created.id,
        reviewerId: editorPelitaId,
      }),
    ).rejects.toMatchObject({ errorCode: "INVALID_REVIEWER_ASSIGNEE" });

    const assignedRes = await assignCaseReviewer(editorCtx, {
      caseId: created.id,
      reviewerId: reviewerPelitaId,
    });
    expect(assignedRes.assignedReviewer?.id).toBe(reviewerPelitaId);

    const submitted = await submitCaseForReview(editorCtx, {
      caseId: created.id,
      draftVersionId,
      assignedReviewerId: reviewerPelitaId,
    });
    expect(submitted.status).toBe("in_review");
    expect(submitted.assignedReviewerId).toBe(reviewerPelitaId);

    const wsWithAssignee = await getCaseWorkspace(editorCtx, created.id);
    expect(wsWithAssignee?.caseItem.assignedReviewerId).toBe(reviewerPelitaId);
    expect(
      wsWithAssignee?.assignableReviewers?.some((u) => u.id === reviewerPelitaId),
    ).toBe(true);

    await expect(
      submitCaseReview(editorCtx, {
        caseId: created.id,
        draftVersionId,
        decision: "approved",
        comment: "Saya setujui sendiri",
      }),
    ).rejects.toThrow(/Reviewer/);

    // 3. Reviewer mengembalikan draf -> lalu menyetujui
    const returned = await submitCaseReview(reviewerCtx, {
      caseId: created.id,
      draftVersionId,
      decision: "returned",
      comment: "Haluskan kalimat pembuka agar lebih ramah warga.",
    });
    expect(returned.decision).toBe("returned");

    const approved = await submitCaseReview(reviewerCtx, {
      caseId: created.id,
      draftVersionId,
      decision: "approved",
      comment: "Sudah sesuai pedoman redaksi Cirebon.",
    });
    expect(approved.decision).toBe("approved");

    // 4. Publikasi manual & ekspor ditolak sebelum checklist lengkap (meskipun sudah approved)
    await expect(
      exportFinalDraftText(editorCtx, { caseId: created.id, format: "txt" }),
    ).rejects.toThrow(/Ekspor final ditolak/);

    await expect(
      recordManualPublication(editorCtx, {
        caseId: created.id,
        draftVersionId,
        platform: "instagram",
        publishedUrl: "https://instagram.com/p/uji-cirebon-01",
        publishedAt: new Date(),
        reachCount: 1500,
        engagementCount: 120,
      }),
    ).rejects.toThrow(/Checklist belum lengkap/);

    // 5. Lengkapi checklist oleh manusia -> kasus 'approved' langsung dapat diekspor + Siap Terbit -> Catat publikasi manual
    const templates = await db.select().from(checklistTemplates);
    for (const tmpl of templates.filter((t) => t.isRequired)) {
      await toggleHumanChecklistItem(reviewerCtx, {
        draftVersionId,
        templateId: tmpl.id,
        humanChecked: true,
        humanNote: "Terverifikasi",
      });
    }

    const exportedAfterCheck = await exportFinalDraftText(editorCtx, {
      caseId: created.id,
      format: "txt",
    });
    expect(exportedAfterCheck.body).toContain("Sedulur Cirebon");

    const inboxRows = await listCasesForOrg(editorCtx);
    const inboxMatch = inboxRows.find((r) => r.id === created.id);
    expect(inboxMatch?.assignedReviewerId).toBe(reviewerPelitaId);
    expect(inboxMatch?.assignedReviewerName).toContain("Reviewer Pelita");
    expect(inboxMatch?.riskLevel).toBe("sedang");
    expect(inboxMatch?.checklistTotal).toBeGreaterThan(0);
    expect(inboxMatch?.checklistDone).toBe(inboxMatch?.checklistTotal);

    const readyCase = await markCaseReadyToPublish(reviewerCtx, {
      caseId: created.id,
      draftVersionId,
    });
    expect(readyCase.status).toBe("ready_to_publish");

    const mockSocialServer = http.createServer((_req, res) => {
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.end(`
        <html>
          <head>
            <meta property="og:title" content="Postingan Damai Cirebon" />
            <meta property="og:image" content="/poster.jpg" />
            <meta property="og:description" content="410 likes, 32 comments - Ajak warga cek fakta." />
          </head>
        </html>
      `);
    });
    await new Promise<void>((resolve) =>
      mockSocialServer.listen(0, "127.0.0.1", () => resolve()),
    );
    const socialPort = (mockSocialServer.address() as { port: number }).port;

    let pub;
    try {
      pub = await recordManualPublication(editorCtx, {
        caseId: created.id,
        draftVersionId,
        platform: "instagram",
        publishedUrl: `http://127.0.0.1:${socialPort}/p/uji-cirebon-01`,
        publishedAt: new Date(),
        reachCount: 2400,
        engagementCount: 185,
        notes: "Respons komentar warga positif.",
      });
      expect(pub.reachCount).toBe(2400);

      const refreshedPub = await refreshPublicationMetadata(editorCtx, {
        caseId: created.id,
        publicationId: pub.id,
        allowPrivateHostForTest: true,
      });
      expect(refreshedPub.thumbnailUrl).toBe(
        `http://127.0.0.1:${socialPort}/poster.jpg`,
      );
      expect(refreshedPub.likesCount).toBe(410);
      expect(refreshedPub.commentsCount).toBe(32);
      expect(refreshedPub.engagementCount).toBe(442);
      expect(refreshedPub.metadataStatus).toBe("fetched");
    } finally {
      await new Promise<void>((resolve) =>
        mockSocialServer.close(() => resolve()),
      );
    }

    const workspaceAfterPub = await getCaseWorkspace(editorCtx, created.id);
    expect(workspaceAfterPub?.caseItem.status).toBe("published");
    expect(workspaceAfterPub?.reviews).toHaveLength(2);
    expect(workspaceAfterPub?.publications).toHaveLength(1);

    // 5b. Pengajuan tinjau ulang pada kasus yang sudah Terbit tidak boleh menurunkan status atau menghilangkan log publikasi
    await expect(
      submitCaseForReview(editorCtx, {
        caseId: created.id,
        draftVersionId,
      }),
    ).rejects.toMatchObject({
      statusCode: 409,
      errorCode: "CASE_ALREADY_PUBLISHED",
    });

    const workspaceAfterBlockedResubmit = await getCaseWorkspace(
      editorCtx,
      created.id,
    );
    expect(workspaceAfterBlockedResubmit?.caseItem.status).toBe("published");
    expect(workspaceAfterBlockedResubmit?.publications).toHaveLength(1);

    // 6. Isi survei kepuasan singkat
    const survey = await submitSatisfactionSurvey(editorCtx, {
      caseId: created.id,
      rating: 5,
      easeScore: 4,
      feedback: "Bahasa Cerbon di draf membantu tim relawan.",
    });
    createdSurveyId = survey.id;

    // 7. Verifikasi Dasbor MEL & isolasi data antar LSM
    const melForAdmin = await getMelDashboardData(adminCtx);
    expect(melForAdmin.orgSummaries.length).toBeGreaterThanOrEqual(6);
    const pelitaSummary = melForAdmin.orgSummaries.find(
      (s) => s.organizationId === orgPelitaId,
    );
    expect(pelitaSummary?.publishedCount).toBeGreaterThanOrEqual(1);
    expect(pelitaSummary?.totalReach).toBeGreaterThanOrEqual(2400);
    expect(melForAdmin.totals.satisfactionPct).toBe(100);

    // LSM lain (Suara Warga) hanya melihat rekap miliknya sendiri, bukan kasus Pelita
    const melForSuara = await getMelDashboardData(suaraCtx);
    expect(melForSuara.orgSummaries).toHaveLength(1);
    expect(melForSuara.orgSummaries[0].organizationId).toBe(orgSuaraId);

    const csvSuaraCases = await exportMelCsv(suaraCtx, "cases");
    expect(csvSuaraCases.csv).not.toContain("Uji Tinjauan & MEL Pelita Cirebon");

    const csvAdminSummary = await exportMelCsv(adminCtx, "summary");
    expect(csvAdminSummary.csv).toContain("LSM Pelita Cirebon");
    expect(csvAdminSummary.csv).toContain("2400");

    const csvAdminSurveys = await exportMelCsv(adminCtx, "surveys");
    expect(csvAdminSurveys.csv).toContain(
      "Bahasa Cerbon di draf membantu tim relawan.",
    );
  });
});
