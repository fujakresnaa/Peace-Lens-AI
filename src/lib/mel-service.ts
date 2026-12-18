import { desc, eq, isNull, sql } from "drizzle-orm";
import { withRlsContext, type RlsContext } from "@/db";
import {
  auditLogs,
  cases,
  checklistResults,
  drafts,
  organizations,
  publications,
  surveys,
  users,
} from "@/db/schema";

export interface MelOrgSummaryRow {
  organizationId: string;
  organizationName: string;
  organizationSlug: string;
  isCoordinator: boolean;
  caseCount: number;
  draftCount: number;
  checklistCompletedItems: number;
  readyOrPublishedCount: number;
  publishedCount: number;
  totalReach: number;
  surveyCount: number;
  avgRating: number | null;
  avgEaseScore: number | null;
}

export async function submitSatisfactionSurvey(
  ctx: RlsContext,
  input: {
    caseId?: string | null;
    rating: number;
    easeScore: number;
    feedback?: string;
  },
) {
  return withRlsContext(ctx, async (tx) => {
    const [created] = await tx
      .insert(surveys)
      .values({
        organizationId: ctx.organizationId,
        userId: ctx.userId!,
        caseId: input.caseId || null,
        rating: input.rating,
        easeScore: input.easeScore,
        feedback: input.feedback?.trim() ?? "",
      })
      .returning();

    await tx.insert(auditLogs).values({
      organizationId: ctx.organizationId,
      userId: ctx.userId,
      action: "mel.survey_submitted",
      entityType: "survey",
      entityId: created.id,
      metadata: {
        rating: input.rating,
        easeScore: input.easeScore,
      },
    });

    return created;
  });
}

export async function getMelDashboardData(ctx: RlsContext) {
  return withRlsContext(ctx, async (tx) => {
    const rawSummary = await tx.execute(sql`SELECT * FROM get_mel_org_summary()`);
    const orgSummaries: MelOrgSummaryRow[] = (
      rawSummary.rows as Array<Record<string, unknown>>
    ).map((r) => ({
      organizationId: String(r.organization_id),
      organizationName: String(r.organization_name),
      organizationSlug: String(r.organization_slug),
      isCoordinator: Boolean(r.is_coordinator),
      caseCount: Number(r.case_count ?? 0),
      draftCount: Number(r.draft_count ?? 0),
      checklistCompletedItems: Number(r.checklist_completed_items ?? 0),
      readyOrPublishedCount: Number(r.ready_or_published_count ?? 0),
      publishedCount: Number(r.published_count ?? 0),
      totalReach: Number(r.total_reach ?? 0),
      surveyCount: Number(r.survey_count ?? 0),
      avgRating: r.avg_rating !== null ? Number(r.avg_rating) : null,
      avgEaseScore: r.avg_ease_score !== null ? Number(r.avg_ease_score) : null,
    }));

    const surveyRows = await tx
      .select({
        id: surveys.id,
        organizationId: surveys.organizationId,
        organizationName: organizations.name,
        respondentName: users.name,
        caseId: surveys.caseId,
        caseTitle: cases.title,
        rating: surveys.rating,
        easeScore: surveys.easeScore,
        feedback: surveys.feedback,
        createdAt: surveys.createdAt,
      })
      .from(surveys)
      .innerJoin(organizations, eq(surveys.organizationId, organizations.id))
      .innerJoin(users, eq(surveys.userId, users.id))
      .leftJoin(cases, eq(surveys.caseId, cases.id))
      .orderBy(desc(surveys.createdAt))
      .limit(100);

    const orgCases = await tx
      .select({ id: cases.id, title: cases.title, status: cases.status })
      .from(cases)
      .where(isNull(cases.deletedAt))
      .orderBy(desc(cases.updatedAt))
      .limit(30);

    // Publikasi LSM aktif (terisolasi ketat oleh RLS publications_org_isolation)
    const orgPubRows = await tx
      .select({
        id: publications.id,
        caseId: publications.caseId,
        caseTitle: cases.title,
        platform: publications.platform,
        publishedUrl: publications.publishedUrl,
        previewTitle: publications.previewTitle,
        thumbnailUrl: publications.thumbnailUrl,
        metadataStatus: publications.metadataStatus,
        reachCount: publications.reachCount,
        likesCount: publications.likesCount,
        commentsCount: publications.commentsCount,
        engagementCount: publications.engagementCount,
        publishedAt: publications.publishedAt,
      })
      .from(publications)
      .innerJoin(cases, eq(publications.caseId, cases.id))
      .where(isNull(cases.deletedAt))
      .orderBy(desc(publications.publishedAt))
      .limit(50);

    const platformMap = new Map<
      string,
      {
        platform: string;
        count: number;
        reachCount: number;
        likesCount: number;
        commentsCount: number;
      }
    >();
    let orgLikes = 0;
    let orgComments = 0;
    let orgEngagement = 0;

    for (const p of orgPubRows) {
      orgLikes += p.likesCount;
      orgComments += p.commentsCount;
      orgEngagement += p.engagementCount;
      const cur = platformMap.get(p.platform) ?? {
        platform: p.platform,
        count: 0,
        reachCount: 0,
        likesCount: 0,
        commentsCount: 0,
      };
      cur.count += 1;
      cur.reachCount += p.reachCount;
      cur.likesCount += p.likesCount;
      cur.commentsCount += p.commentsCount;
      platformMap.set(p.platform, cur);
    }

    const platformBreakdown = Array.from(platformMap.values()).sort(
      (a, b) => b.count - a.count || b.reachCount - a.reachCount,
    );

    const totalReadyOrPublished = orgSummaries.reduce(
      (sum, row) => sum + row.readyOrPublishedCount,
      0,
    );
    const totalDrafts = orgSummaries.reduce(
      (sum, row) => sum + row.draftCount,
      0,
    );
    const totalChecklistChecks = orgSummaries.reduce(
      (sum, row) => sum + row.checklistCompletedItems,
      0,
    );

    const weightedRatingSum = surveyRows.reduce((s, r) => s + r.rating, 0);
    const weightedEaseSum = surveyRows.reduce((s, r) => s + r.easeScore, 0);
    const satisfactionPct =
      surveyRows.length > 0
        ? Math.round((weightedRatingSum / (surveyRows.length * 5)) * 100)
        : null;
    const avgEasePct =
      surveyRows.length > 0
        ? Math.round((weightedEaseSum / (surveyRows.length * 5)) * 100)
        : null;

    const ngoRows = orgSummaries.filter((r) => !r.isCoordinator);
    const ngoMeetingTargetCount = ngoRows.filter(
      (r) => r.readyOrPublishedCount >= 2,
    ).length;

    return {
      orgSummaries,
      recentSurveys: surveyRows,
      orgCases,
      recentPublications: orgPubRows.slice(0, 12),
      platformBreakdown,
      totals: {
        totalCases: orgSummaries.reduce((s, r) => s + r.caseCount, 0),
        totalDrafts,
        totalChecklistChecks,
        totalReadyOrPublished,
        totalPublished: orgSummaries.reduce((s, r) => s + r.publishedCount, 0),
        totalReach: orgSummaries.reduce((s, r) => s + r.totalReach, 0),
        orgLikes,
        orgComments,
        orgEngagement,
        surveyCount: surveyRows.length,
        satisfactionPct,
        avgEasePct,
        ngoMeetingTargetCount,
        totalNgos: ngoRows.length,
      },
    };
  });
}

function escapeCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? "" : String(value);
  // Lindungi dari CSV formula injection saat dibuka di Excel / Sheets
  const neutralized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  const escaped = neutralized.replace(/"/g, '""');
  return `"${escaped}"`;
}

function buildCsv(headers: string[], rows: unknown[][]): string {
  const lines = [
    headers.map(escapeCsvCell).join(","),
    ...rows.map((r) => r.map(escapeCsvCell).join(",")),
  ];
  return "\uFEFF" + lines.join("\r\n");
}

export async function exportMelCsv(
  ctx: RlsContext,
  type: "summary" | "cases" | "surveys",
): Promise<{ filename: string; csv: string }> {
  const stamp = new Date().toISOString().slice(0, 10);

  if (type === "summary") {
    const dashboard = await getMelDashboardData(ctx);
    const csv = buildCsv(
      [
        "Organisasi",
        "Jenis",
        "Jumlah Kasus",
        "Jumlah Draf AI",
        "Butir Checklist Dicentang Manusia",
        "Konten Siap Terbit/Terbit",
        "Sudah Terbit Manual",
        "Total Jangkauan",
        "Jumlah Survei",
        "Rata-rata Kepuasan (1-5)",
        "Rata-rata Kemudahan (1-5)",
      ],
      dashboard.orgSummaries.map((row) => [
        row.organizationName,
        row.isCoordinator ? "Koordinator" : "LSM",
        row.caseCount,
        row.draftCount,
        row.checklistCompletedItems,
        row.readyOrPublishedCount,
        row.publishedCount,
        row.totalReach,
        row.surveyCount,
        row.avgRating ?? "-",
        row.avgEaseScore ?? "-",
      ]),
    );
    return { filename: `mel-rekap-lsm-${stamp}.csv`, csv };
  }

  if (type === "surveys") {
    const dashboard = await getMelDashboardData(ctx);
    const csv = buildCsv(
      [
        "Tanggal",
        "Organisasi",
        "Skor Kepuasan (1-5)",
        "Skor Kemudahan (1-5)",
        "Masukan",
      ],
      dashboard.recentSurveys.map((s) => [
        new Date(s.createdAt).toISOString(),
        s.organizationName,
        s.rating,
        s.easeScore,
        s.feedback,
      ]),
    );
    return { filename: `mel-survei-kepuasan-${stamp}.csv`, csv };
  }

  // Ekspor detail kasus milik LSM (terisolasi RLS)
  return withRlsContext(ctx, async (tx) => {
    const caseRows = await tx
      .select()
      .from(cases)
      .where(isNull(cases.deletedAt))
      .orderBy(desc(cases.createdAt));

    const draftRows = await tx.select().from(drafts);
    const checkRows = await tx.select().from(checklistResults);
    const pubRows = await tx.select().from(publications);

    const draftByCase = new Map<string, number>();
    for (const d of draftRows) {
      draftByCase.set(d.caseId, (draftByCase.get(d.caseId) ?? 0) + 1);
    }

    const checkedByVersion = new Map<string, number>();
    for (const c of checkRows) {
      if (c.humanChecked && c.checkedBy) {
        checkedByVersion.set(
          c.draftVersionId,
          (checkedByVersion.get(c.draftVersionId) ?? 0) + 1,
        );
      }
    }

    const pubByCase = new Map(pubRows.map((p) => [p.caseId, p]));

    const csv = buildCsv(
      [
        "ID Kasus",
        "Judul Kasus",
        "Platform Sumber",
        "Status",
        "Jumlah Draf",
        "Checklist Tercentang (Versi Aktif)",
        "Tautan Terbit Manual",
        "Jangkauan",
        "Suka (Likes)",
        "Komentar",
        "Interaksi",
        "Thumbnail",
        "Dibuat Pada",
      ],
      caseRows.map((c) => {
        const pub = pubByCase.get(c.id);
        const checkedCount = c.selectedDraftVersionId
          ? (checkedByVersion.get(c.selectedDraftVersionId) ?? 0)
          : 0;
        return [
          c.id,
          c.title,
          c.sourcePlatform,
          c.status,
          draftByCase.get(c.id) ?? 0,
          checkedCount,
          pub?.publishedUrl ?? "-",
          pub?.reachCount ?? 0,
          pub?.likesCount ?? 0,
          pub?.commentsCount ?? 0,
          pub?.engagementCount ?? 0,
          pub?.thumbnailUrl ?? "-",
          new Date(c.createdAt).toISOString(),
        ];
      }),
    );

    return { filename: `mel-kasus-lsm-${stamp}.csv`, csv };
  });
}
