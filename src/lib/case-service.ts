import { and, asc, desc, eq, inArray, isNotNull, isNull } from "drizzle-orm";
import { db, withRlsContext, type RlsContext } from "@/db";
import {
  analyses,
  auditLogs,
  cases,
  checklistResults,
  checklistTemplates,
  contextDocuments,
  drafts,
  draftVersions,
  modelRoutingConfigs,
  modelUsageLogs,
  publications,
  reviews,
  users,
} from "@/db/schema";
import { evaluateChecklistCompleteness } from "./checklist-guard";
import { listAnalysisParameters } from "./analysis-params-service";
import {
  AiGatewayError,
  type LiteLlmConfigOverrides,
} from "./litellm-client";
import {
  inspectPublicationLink,
  type MetadataFetchStatus,
} from "./link-metadata";
import { redactPii } from "./pii-redactor";
import { analysisOutputSchema, type AnalysisOutput } from "./schemas";
import {
  runAnalysisWorkflow,
  runAutoFixDraftWorkflow,
  runCheckWorkflow,
  runDraftWorkflow,
  type UiLanguage,
} from "./workflow-engine";
import {
  canRestoreCase,
  canSoftDeleteCase,
  canViewDeletedCases,
} from "./permissions";
import { getEffectiveStyleGuide } from "./style-guide-service";

export class AppWorkflowError extends Error {
  readonly statusCode: number;
  readonly errorCode: string;

  constructor(message: string, statusCode: number, errorCode: string) {
    super(message);
    this.statusCode = statusCode;
    this.errorCode = errorCode;
  }
}

async function resolveAssignableReviewerInTx(
  tx: Pick<typeof db, "select">,
  organizationId: string,
  reviewerId: string,
) {
  const [reviewer] = await tx
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      role: users.role,
      isActive: users.isActive,
      organizationId: users.organizationId,
    })
    .from(users)
    .where(
      and(
        eq(users.id, reviewerId),
        eq(users.organizationId, organizationId),
        eq(users.isActive, true),
      ),
    )
    .limit(1);

  if (
    !reviewer ||
    (reviewer.role !== "reviewer" && reviewer.role !== "admin")
  ) {
    throw new AppWorkflowError(
      "Peninjau yang dipilih tidak valid, nonaktif, atau bukan berperan Reviewer/Admin di LSM ini.",
      400,
      "INVALID_REVIEWER_ASSIGNEE",
    );
  }

  return reviewer;
}

async function isCaseAlreadyPublished(
  tx: Pick<typeof db, "select">,
  caseId: string,
): Promise<boolean> {
  const [caseRow] = await tx
    .select({ status: cases.status })
    .from(cases)
    .where(eq(cases.id, caseId))
    .limit(1);
  if (caseRow?.status === "published") return true;

  const [pubRow] = await tx
    .select({ id: publications.id })
    .from(publications)
    .where(eq(publications.caseId, caseId))
    .limit(1);
  return Boolean(pubRow);
}

export async function listCasesForOrg(
  ctx: RlsContext,
  options?: { onlyDeleted?: boolean; includeDeleted?: boolean },
) {
  return withRlsContext(ctx, async (tx) => {
    const whereClause = options?.onlyDeleted
      ? canViewDeletedCases(ctx.role)
        ? ctx.role === "admin"
          ? isNotNull(cases.deletedAt)
          : and(isNotNull(cases.deletedAt), eq(cases.createdBy, ctx.userId!))
        : eq(cases.id, "00000000-0000-0000-0000-000000000000")
      : options?.includeDeleted
        ? undefined
        : isNull(cases.deletedAt);

    const caseRows = whereClause
      ? await tx
          .select()
          .from(cases)
          .where(whereClause)
          .orderBy(
            options?.onlyDeleted ? desc(cases.deletedAt) : desc(cases.updatedAt),
          )
      : await tx.select().from(cases).orderBy(desc(cases.updatedAt));

    if (caseRows.length === 0) {
      return [];
    }

    const userIds = Array.from(
      new Set(
        caseRows
          .flatMap((c) => [
            c.createdBy,
            c.updatedBy,
            c.deletedBy,
            c.assignedReviewerId,
          ])
          .filter((id): id is string => Boolean(id)),
      ),
    );
    const userMap = new Map<string, string>();
    if (userIds.length > 0) {
      const userRows = await tx
        .select({ id: users.id, name: users.name })
        .from(users)
        .where(inArray(users.id, userIds));
      for (const u of userRows) {
        userMap.set(u.id, u.name);
      }
    }

    const caseIds = caseRows.map((c) => c.id);
    const analysisRows = await tx
      .select({
        caseId: analyses.caseId,
        riskLevel: analyses.riskLevel,
        nveIndication: analyses.nveIndication,
        createdAt: analyses.createdAt,
      })
      .from(analyses)
      .where(inArray(analyses.caseId, caseIds))
      .orderBy(desc(analyses.createdAt));

    const latestAnalysisByCase = new Map<
      string,
      { riskLevel: "rendah" | "sedang" | "tinggi" | "ekstrem"; nveIndication: boolean }
    >();
    for (const row of analysisRows) {
      if (!latestAnalysisByCase.has(row.caseId)) {
        latestAnalysisByCase.set(row.caseId, {
          riskLevel: row.riskLevel,
          nveIndication: row.nveIndication,
        });
      }
    }

    const requiredTemplates = await tx
      .select({ id: checklistTemplates.id })
      .from(checklistTemplates)
      .where(
        and(
          eq(checklistTemplates.isActive, true),
          eq(checklistTemplates.isRequired, true),
        ),
      );
    const requiredIdSet = new Set(requiredTemplates.map((t) => t.id));
    const checklistTotal = requiredTemplates.length;

    const selectedVersionIds = caseRows
      .map((c) => c.selectedDraftVersionId)
      .filter((id): id is string => Boolean(id));

    const passedByVersion = new Map<string, number>();
    if (selectedVersionIds.length > 0 && checklistTotal > 0) {
      const checkRows = await tx
        .select({
          draftVersionId: checklistResults.draftVersionId,
          templateId: checklistResults.templateId,
        })
        .from(checklistResults)
        .where(
          and(
            inArray(checklistResults.draftVersionId, selectedVersionIds),
            eq(checklistResults.humanChecked, true),
            isNotNull(checklistResults.checkedBy),
          ),
        );

      for (const row of checkRows) {
        if (requiredIdSet.has(row.templateId)) {
          passedByVersion.set(
            row.draftVersionId,
            (passedByVersion.get(row.draftVersionId) ?? 0) + 1,
          );
        }
      }
    }

    return caseRows.map((c) => {
      const analysisSummary = latestAnalysisByCase.get(c.id);
      const checklistDone = c.selectedDraftVersionId
        ? passedByVersion.get(c.selectedDraftVersionId) ?? 0
        : 0;
      const effectiveUpdatedBy = c.updatedBy ?? c.createdBy;
      return {
        ...c,
        createdByName: userMap.get(c.createdBy) ?? "Staf LSM",
        updatedBy: effectiveUpdatedBy,
        updatedByName: userMap.get(effectiveUpdatedBy) ?? "Staf LSM",
        assignedReviewerId: c.assignedReviewerId ?? null,
        assignedReviewerName: c.assignedReviewerId
          ? userMap.get(c.assignedReviewerId) ?? "Reviewer"
          : null,
        deletedByName: c.deletedBy
          ? userMap.get(c.deletedBy) ?? "Staf LSM"
          : null,
        riskLevel: analysisSummary?.riskLevel ?? null,
        nveIndication: analysisSummary?.nveIndication ?? false,
        checklistDone,
        checklistTotal,
        canDelete:
          !c.deletedAt &&
          canSoftDeleteCase({
            role: ctx.role,
            userId: ctx.userId ?? "",
            caseCreatedBy: c.createdBy,
          }),
        canRestore:
          Boolean(c.deletedAt) &&
          canRestoreCase({
            role: ctx.role,
            userId: ctx.userId ?? "",
            caseCreatedBy: c.createdBy,
          }),
      };
    });
  });
}

export async function createRedactedCase(
  ctx: RlsContext,
  input: {
    title: string;
    sourcePlatform: string;
    rawText: string;
  },
) {
  const redaction = redactPii(input.rawText);

  return withRlsContext(ctx, async (tx) => {
    const [created] = await tx
      .insert(cases)
      .values({
        organizationId: ctx.organizationId,
        createdBy: ctx.userId!,
        updatedBy: ctx.userId!,
        title: input.title.trim(),
        sourcePlatform: input.sourcePlatform || "lainnya",
        redactedText: redaction.redactedText,
        redactionSummary: {
          removedCount: redaction.removedCount,
          categories: redaction.categories,
        },
        status: "draft_analysis",
      })
      .returning();

    await tx.insert(auditLogs).values({
      organizationId: ctx.organizationId,
      userId: ctx.userId,
      action: "case.created",
      entityType: "case",
      entityId: created.id,
      metadata: {
        sourcePlatform: created.sourcePlatform,
        redactedPiiCount: redaction.removedCount,
      },
    });

    return created;
  });
}

export async function getCaseWorkspace(ctx: RlsContext, caseId: string) {
  return withRlsContext(ctx, async (tx) => {
    const [caseRow] = await tx
      .select()
      .from(cases)
      .where(and(eq(cases.id, caseId), isNull(cases.deletedAt)))
      .limit(1);

    if (!caseRow) {
      return null;
    }

    const auditUserIds = Array.from(
      new Set(
        [
          caseRow.createdBy,
          caseRow.updatedBy,
          caseRow.assignedReviewerId,
          caseRow.assignedReviewerBy,
        ].filter((id): id is string => Boolean(id)),
      ),
    );
    const auditUserMap = new Map<string, string>();
    if (auditUserIds.length > 0) {
      const uRows = await tx
        .select({ id: users.id, name: users.name })
        .from(users)
        .where(inArray(users.id, auditUserIds));
      for (const u of uRows) auditUserMap.set(u.id, u.name);
    }

    const rawReviewers = await tx
      .select({
        id: users.id,
        name: users.name,
        email: users.email,
        role: users.role,
      })
      .from(users)
      .where(
        and(
          eq(users.organizationId, caseRow.organizationId),
          eq(users.isActive, true),
          inArray(users.role, ["reviewer", "admin"]),
        ),
      )
      .orderBy(asc(users.name));

    const assignableReviewers = [...rawReviewers].sort((a, b) => {
      if (a.role === b.role) return a.name.localeCompare(b.name);
      return a.role === "reviewer" ? -1 : 1;
    });
    const effectiveUpdatedBy = caseRow.updatedBy ?? caseRow.createdBy;

    const analysisRows = await tx
      .select()
      .from(analyses)
      .where(eq(analyses.caseId, caseId))
      .orderBy(desc(analyses.createdAt))
      .limit(1);

    const draftRows = await tx
      .select()
      .from(drafts)
      .where(eq(drafts.caseId, caseId))
      .orderBy(desc(drafts.createdAt));

    const latestDraft = draftRows[0] ?? null;

    const versions = latestDraft
      ? await tx
          .select()
          .from(draftVersions)
          .where(eq(draftVersions.draftId, latestDraft.id))
          .orderBy(asc(draftVersions.versionNumber))
      : [];

    const templates = await tx
      .select()
      .from(checklistTemplates)
      .where(eq(checklistTemplates.isActive, true))
      .orderBy(asc(checklistTemplates.sortOrder));

    const activeVersionId =
      caseRow.selectedDraftVersionId || versions[0]?.id || null;

    const checks = activeVersionId
      ? await tx
          .select()
          .from(checklistResults)
          .where(eq(checklistResults.draftVersionId, activeVersionId))
      : [];

    const validatedDocs = await tx
      .select({
        id: contextDocuments.id,
        title: contextDocuments.title,
        source: contextDocuments.source,
        validatorName: contextDocuments.validatorName,
      })
      .from(contextDocuments)
      .where(
        and(
          eq(contextDocuments.status, "validated"),
          isNull(contextDocuments.deletedAt),
        ),
      )
      .orderBy(desc(contextDocuments.validatedAt));

    const reviewRows = await tx
      .select({
        id: reviews.id,
        caseId: reviews.caseId,
        draftVersionId: reviews.draftVersionId,
        reviewerId: reviews.reviewerId,
        reviewerName: users.name,
        reviewerRole: users.role,
        decision: reviews.decision,
        comment: reviews.comment,
        createdAt: reviews.createdAt,
      })
      .from(reviews)
      .innerJoin(users, eq(reviews.reviewerId, users.id))
      .where(eq(reviews.caseId, caseId))
      .orderBy(desc(reviews.createdAt));

    const publicationRows = await tx
      .select()
      .from(publications)
      .where(eq(publications.caseId, caseId))
      .orderBy(desc(publications.publishedAt));

    return {
      caseItem: {
        ...caseRow,
        createdByName: auditUserMap.get(caseRow.createdBy) ?? "Staf LSM",
        updatedBy: effectiveUpdatedBy,
        updatedByName: auditUserMap.get(effectiveUpdatedBy) ?? "Staf LSM",
        assignedReviewerId: caseRow.assignedReviewerId ?? null,
        assignedReviewerName: caseRow.assignedReviewerId
          ? auditUserMap.get(caseRow.assignedReviewerId) ?? "Reviewer"
          : null,
        assignedReviewerAt: caseRow.assignedReviewerAt ?? null,
        assignedReviewerByName: caseRow.assignedReviewerBy
          ? auditUserMap.get(caseRow.assignedReviewerBy) ?? "Staf LSM"
          : null,
        canDelete: canSoftDeleteCase({
          role: ctx.role,
          userId: ctx.userId ?? "",
          caseCreatedBy: caseRow.createdBy,
        }),
      },
      assignableReviewers,
      analysis: analysisRows[0] ?? null,
      draft: latestDraft,
      draftVersions: versions,
      checklistTemplates: templates,
      checklistResults: checks,
      activeVersionId,
      validatedContextDocs: validatedDocs,
      reviews: reviewRows,
      publications: publicationRows,
    };
  }).then(async (workspace) => {
    if (!workspace) return null;
    const [effectiveStyle, routingRows, analysisParameters] = await Promise.all([
      getEffectiveStyleGuide(ctx),
      db.select().from(modelRoutingConfigs),
      listAnalysisParameters({ activeOnly: true }),
    ]);
    const routeMap = new Map(routingRows.map((r) => [r.aliasName, r]));
    const pickRoute = (alias: string, defaultMax: number) => {
      const r = routeMap.get(alias);
      return {
        isEnabled: r?.isEnabled ?? true,
        maxOutputTokens: r?.maxOutputTokens ?? defaultMax,
        outputTokenTarget: r?.outputTokenTarget ?? null,
      };
    };

    return {
      ...workspace,
      analysisParameters,
      styleGuide: {
        name: effectiveStyle.name,
        voiceSummary: effectiveStyle.voiceSummary,
        hasOrgOverride: effectiveStyle.hasOrgOverride,
      },
      workflowConfigs: {
        analisis: pickRoute("analysis-model", 2000),
        draf: pickRoute("draft-model", 3200),
        cek: pickRoute("check-model", 2800),
      },
    };
  });
}

export async function runCaseAnalysis(
  ctx: RlsContext,
  params: {
    caseId: string;
    uiLanguage?: UiLanguage;
    liteLlmOverrides?: LiteLlmConfigOverrides;
  },
) {
  const workspace = await getCaseWorkspace(ctx, params.caseId);
  if (!workspace) {
    throw new AppWorkflowError(
      "Kasus tidak ditemukan di LSM Anda.",
      404,
      "CASE_NOT_FOUND",
    );
  }

  try {
    const { data, meta, workflowRunId } = await runAnalysisWorkflow({
      redactedText: workspace.caseItem.redactedText,
      sourcePlatform: workspace.caseItem.sourcePlatform,
      userIdentifier: `${ctx.organizationId}:${ctx.userId}`,
      uiLanguage: params.uiLanguage,
      overrides: params.liteLlmOverrides,
    });

    return await withRlsContext(ctx, async (tx) => {
      const [inserted] = await tx
        .insert(analyses)
        .values({
          caseId: workspace.caseItem.id,
          organizationId: ctx.organizationId,
          narrativeType: data.narrative_type,
          targetGroups: data.target_groups,
          manipulationTechniques: data.manipulation_techniques,
          riskLevel: data.risk_level,
          nveIndication: data.nve_indication,
          nveNotes: data.nve_notes,
          shouldRespond: data.should_respond,
          recommendationReason: data.recommendation_reason,
          aiRawOutput: data,
          workflowRunId,
          createdBy: ctx.userId!,
        })
        .returning();

      await tx
        .update(cases)
        .set({ status: "drafting", updatedAt: new Date(), updatedBy: ctx.userId ?? null })
        .where(eq(cases.id, workspace.caseItem.id));

      await tx.insert(modelUsageLogs).values({
        organizationId: ctx.organizationId,
        userId: ctx.userId,
        caseId: workspace.caseItem.id,
        workflowName: "analisis",
        aliasUsed: meta.modelAlias,
        actualProviderModel: meta.actualProviderModel,
        promptTokens: meta.promptTokens,
        completionTokens: meta.completionTokens,
        latencyMs: meta.elapsedMs,
        status: meta.fallbackUsed ? "fallback_success" : "success",
      });

      await tx.insert(auditLogs).values({
        organizationId: ctx.organizationId,
        userId: ctx.userId,
        action: "analysis.completed",
        entityType: "analysis",
        entityId: inserted.id,
        metadata: {
          riskLevel: data.risk_level,
          nveIndication: data.nve_indication,
          workflowRunId,
          fallbackUsed: meta.fallbackUsed,
        },
      });

      return inserted;
    });
  } catch (err) {
    await recordWorkflowError(
      ctx,
      workspace.caseItem.id,
      "analisis",
      "analysis-model",
      err,
    );
    throw err;
  }
}

export async function saveAnalysisCorrection(
  ctx: RlsContext,
  params: {
    caseId: string;
    correction: AnalysisOutput;
  },
) {
  const validated = analysisOutputSchema.parse(params.correction);

  return withRlsContext(ctx, async (tx) => {
    const [latest] = await tx
      .select()
      .from(analyses)
      .where(eq(analyses.caseId, params.caseId))
      .orderBy(desc(analyses.createdAt))
      .limit(1);

    if (!latest) {
      throw new AppWorkflowError(
        "Belum ada hasil analisis untuk dikoreksi.",
        404,
        "ANALYSIS_NOT_FOUND",
      );
    }

    const [updated] = await tx
      .update(analyses)
      .set({
        narrativeType: validated.narrative_type,
        targetGroups: validated.target_groups,
        manipulationTechniques: validated.manipulation_techniques,
        riskLevel: validated.risk_level,
        nveIndication: validated.nve_indication,
        nveNotes: validated.nve_notes,
        shouldRespond: validated.should_respond,
        recommendationReason: validated.recommendation_reason,
        humanCorrectedOutput: validated,
        isHumanCorrected: true,
        updatedAt: new Date(),
      })
      .where(eq(analyses.id, latest.id))
      .returning();

    await tx
      .update(cases)
      .set({ updatedAt: new Date(), updatedBy: ctx.userId ?? null })
      .where(eq(cases.id, params.caseId));

    await tx.insert(auditLogs).values({
      organizationId: ctx.organizationId,
      userId: ctx.userId,
      action: "analysis.corrected_by_human",
      entityType: "analysis",
      entityId: updated.id,
      metadata: {
        riskLevel: validated.risk_level,
        shouldRespond: validated.should_respond,
      },
    });

    return updated;
  });
}

export async function generateCaseDrafts(
  ctx: RlsContext,
  params: {
    caseId: string;
    targetAudience: string;
    platform: "instagram" | "tiktok" | "facebook" | "x" | "whatsapp";
    format: "caption" | "carousel" | "short_video_script" | "comment_reply";
    tone: string;
    uiLanguage?: UiLanguage;
    liteLlmOverrides?: LiteLlmConfigOverrides;
  },
) {
  const workspace = await getCaseWorkspace(ctx, params.caseId);
  if (!workspace || !workspace.analysis) {
    throw new AppWorkflowError(
      "Jalankan Analisis terlebih dahulu sebelum menyusun draf.",
      400,
      "ANALYSIS_REQUIRED",
    );
  }

  const effectiveAnalysis: AnalysisOutput = {
    narrative_type: workspace.analysis.narrativeType,
    target_groups: workspace.analysis.targetGroups,
    manipulation_techniques: workspace.analysis.manipulationTechniques,
    risk_level: workspace.analysis.riskLevel,
    nve_indication: workspace.analysis.nveIndication,
    nve_notes: workspace.analysis.nveNotes,
    should_respond: workspace.analysis.shouldRespond,
    recommendation_reason: workspace.analysis.recommendationReason,
  };

  try {
    const { data, meta, workflowRunId, retrievedChunks, styleGuideName } =
      await runDraftWorkflow(ctx, {
        analysis: effectiveAnalysis,
        targetAudience: params.targetAudience,
        platform: params.platform,
        format: params.format,
        tone: params.tone,
        userIdentifier: `${ctx.organizationId}:${ctx.userId}`,
        uiLanguage: params.uiLanguage,
        overrides: params.liteLlmOverrides,
      });

    return await withRlsContext(ctx, async (tx) => {
      const [createdDraft] = await tx
        .insert(drafts)
        .values({
          caseId: workspace.caseItem.id,
          analysisId: workspace.analysis!.id,
          organizationId: ctx.organizationId,
          targetAudience: params.targetAudience,
          platform: params.platform,
          format: params.format,
          tone: params.tone,
          workflowRunId,
          createdBy: ctx.userId!,
        })
        .returning();

      const insertedVersions = [];
      for (let i = 0; i < data.options.length; i += 1) {
        const opt = data.options[i];
        const [ver] = await tx
          .insert(draftVersions)
          .values({
            draftId: createdDraft.id,
            organizationId: ctx.organizationId,
            versionNumber: i + 1,
            optionLabel: opt.option_label,
            content: opt.content,
            citations: opt.citations,
            unverifiedClaims: opt.unverified_claims,
            origin: "ai",
            createdBy: ctx.userId!,
          })
          .returning();
        insertedVersions.push(ver);
      }

      if (insertedVersions[0]) {
        await tx
          .update(cases)
          .set({
            selectedDraftVersionId: insertedVersions[0].id,
            status: "checking",
            updatedAt: new Date(),
            updatedBy: ctx.userId ?? null,
          })
          .where(eq(cases.id, workspace.caseItem.id));
      }

      await tx.insert(modelUsageLogs).values({
        organizationId: ctx.organizationId,
        userId: ctx.userId,
        caseId: workspace.caseItem.id,
        workflowName: "draf",
        aliasUsed: meta.modelAlias,
        actualProviderModel: meta.actualProviderModel,
        promptTokens: meta.promptTokens,
        completionTokens: meta.completionTokens,
        latencyMs: meta.elapsedMs,
        status: meta.fallbackUsed ? "fallback_success" : "success",
      });

      await tx.insert(auditLogs).values({
        organizationId: ctx.organizationId,
        userId: ctx.userId,
        action: "draft.generated",
        entityType: "draft",
        entityId: createdDraft.id,
        metadata: {
          optionCount: insertedVersions.length,
          platform: params.platform,
          format: params.format,
          fallbackUsed: meta.fallbackUsed,
          styleGuideName,
          ragChunksCount: retrievedChunks.length,
        },
      });

      return { draft: createdDraft, versions: insertedVersions };
    });
  } catch (err) {
    await recordWorkflowError(
      ctx,
      workspace.caseItem.id,
      "draf",
      "draft-model",
      err,
    );
    throw err;
  }
}

export async function saveHumanDraftVersion(
  ctx: RlsContext,
  params: {
    caseId: string;
    draftId: string;
    optionLabel: string;
    content: string;
    selectAsActive?: boolean;
  },
) {
  return withRlsContext(ctx, async (tx) => {
    const existing = await tx
      .select()
      .from(draftVersions)
      .where(eq(draftVersions.draftId, params.draftId))
      .orderBy(desc(draftVersions.versionNumber));

    const nextVersion = (existing[0]?.versionNumber ?? 0) + 1;
    const baseCitations = existing[0]?.citations ?? [];
    const baseUnverified = existing[0]?.unverifiedClaims ?? [];

    const [created] = await tx
      .insert(draftVersions)
      .values({
        draftId: params.draftId,
        organizationId: ctx.organizationId,
        versionNumber: nextVersion,
        optionLabel:
          params.optionLabel.trim() || `Revisi Manusia v${nextVersion}`,
        content: params.content,
        citations: baseCitations,
        unverifiedClaims: baseUnverified,
        origin: "human_edit",
        createdBy: ctx.userId!,
      })
      .returning();

    if (params.selectAsActive !== false) {
      await tx
        .update(cases)
        .set({
          selectedDraftVersionId: created.id,
          status: "checking",
          updatedAt: new Date(),
          updatedBy: ctx.userId ?? null,
        })
        .where(eq(cases.id, params.caseId));
    }

    await tx.insert(auditLogs).values({
      organizationId: ctx.organizationId,
      userId: ctx.userId,
      action: "draft_version.edited_by_human",
      entityType: "draft_version",
      entityId: created.id,
      metadata: { versionNumber: nextVersion },
    });

    return created;
  });
}

export async function selectActiveDraftVersion(
  ctx: RlsContext,
  params: { caseId: string; draftVersionId: string },
) {
  return withRlsContext(ctx, async (tx) => {
    const [ver] = await tx
      .select()
      .from(draftVersions)
      .where(eq(draftVersions.id, params.draftVersionId))
      .limit(1);

    if (!ver) {
      throw new AppWorkflowError(
        "Versi draf tidak ditemukan.",
        404,
        "VERSION_NOT_FOUND",
      );
    }

    const requiredTemplates = await tx
      .select()
      .from(checklistTemplates)
      .where(eq(checklistTemplates.isActive, true));
    const requiredIds = requiredTemplates
      .filter((t) => t.isRequired)
      .map((t) => t.id);

    const results = await tx
      .select()
      .from(checklistResults)
      .where(eq(checklistResults.draftVersionId, ver.id));

    const evaluation = evaluateChecklistCompleteness({
      requiredTemplateIds: requiredIds,
      results,
    });

    const alreadyPublished = await isCaseAlreadyPublished(tx, params.caseId);
    const [updated] = await tx
      .update(cases)
      .set({
        selectedDraftVersionId: ver.id,
        status: evaluation.complete
          ? alreadyPublished
            ? "published"
            : "ready_to_publish"
          : "checking",
        updatedAt: new Date(),
        updatedBy: ctx.userId ?? null,
      })
      .where(eq(cases.id, params.caseId))
      .returning();

    return updated;
  });
}

export async function runAiChecklistNotes(
  ctx: RlsContext,
  params: {
    caseId: string;
    draftVersionId: string;
    uiLanguage?: UiLanguage;
    liteLlmOverrides?: LiteLlmConfigOverrides;
  },
) {
  const workspace = await getCaseWorkspace(ctx, params.caseId);
  if (!workspace) {
    throw new AppWorkflowError("Kasus tidak ditemukan.", 404, "CASE_NOT_FOUND");
  }

  const version = workspace.draftVersions.find(
    (v) => v.id === params.draftVersionId,
  );
  if (!version) {
    throw new AppWorkflowError(
      "Versi draf tidak ditemukan.",
      404,
      "VERSION_NOT_FOUND",
    );
  }

  try {
    const { data, meta, workflowRunId } = await runCheckWorkflow(ctx, {
      draftContent: version.content,
      citations: version.citations,
      checklistItems: workspace.checklistTemplates.map((t) => ({
        code: t.code,
        category: t.category,
        title: t.title,
        description: t.description,
      })),
      platform: workspace.draft?.platform,
      userIdentifier: `${ctx.organizationId}:${ctx.userId}`,
      uiLanguage: params.uiLanguage,
      overrides: params.liteLlmOverrides,
    });

    return await withRlsContext(ctx, async (tx) => {
      const codeMap = new Map(
        workspace.checklistTemplates.map((t) => [t.code.trim().toUpperCase(), t.id]),
      );

      for (const aiItem of data.items) {
        const templateId = codeMap.get(aiItem.code.trim().toUpperCase());
        if (!templateId) continue;

        // AI hanya mengisi aiNote dan aiStatusHint; humanChecked tetap tidak disentuh AI
        await tx
          .insert(checklistResults)
          .values({
            draftVersionId: version.id,
            templateId,
            organizationId: ctx.organizationId,
            aiNote: aiItem.ai_note,
            aiStatusHint: aiItem.ai_status_hint,
            humanChecked: false,
            humanNote: "",
            workflowRunId,
          })
          .onConflictDoUpdate({
            target: [checklistResults.draftVersionId, checklistResults.templateId],
            set: {
              aiNote: aiItem.ai_note,
              aiStatusHint: aiItem.ai_status_hint,
              workflowRunId,
              updatedAt: new Date(),
            },
          });
      }

      const [alreadyPublished, reqTemplates, currentChecks] = await Promise.all([
        isCaseAlreadyPublished(tx, workspace.caseItem.id),
        tx
          .select({ id: checklistTemplates.id, isRequired: checklistTemplates.isRequired })
          .from(checklistTemplates)
          .where(eq(checklistTemplates.isActive, true)),
        tx
          .select()
          .from(checklistResults)
          .where(eq(checklistResults.draftVersionId, version.id)),
      ]);
      const versionComplete = evaluateChecklistCompleteness({
        requiredTemplateIds: reqTemplates.filter((t) => t.isRequired).map((t) => t.id),
        results: currentChecks,
      }).complete;

      await tx
        .update(cases)
        .set({
          selectedDraftVersionId: version.id,
          status: alreadyPublished && versionComplete ? "published" : "checking",
          updatedAt: new Date(),
          updatedBy: ctx.userId ?? null,
        })
        .where(eq(cases.id, workspace.caseItem.id));

      await tx.insert(modelUsageLogs).values({
        organizationId: ctx.organizationId,
        userId: ctx.userId,
        caseId: workspace.caseItem.id,
        workflowName: "cek",
        aliasUsed: meta.modelAlias,
        actualProviderModel: meta.actualProviderModel,
        promptTokens: meta.promptTokens,
        completionTokens: meta.completionTokens,
        latencyMs: meta.elapsedMs,
        status: meta.fallbackUsed ? "fallback_success" : "success",
      });

      return tx
        .select()
        .from(checklistResults)
        .where(eq(checklistResults.draftVersionId, version.id));
    });
  } catch (err) {
    await recordWorkflowError(
      ctx,
      workspace.caseItem.id,
      "cek",
      "check-model",
      err,
    );
    throw err;
  }
}

export async function autoFixDraftFromChecklist(
  ctx: RlsContext,
  params: {
    caseId: string;
    draftVersionId: string;
    templateIds?: string[];
    recheckAfterFix?: boolean;
    uiLanguage?: UiLanguage;
    liteLlmOverrides?: LiteLlmConfigOverrides;
  },
) {
  const workspace = await getCaseWorkspace(ctx, params.caseId);
  if (!workspace) {
    throw new AppWorkflowError("Kasus tidak ditemukan.", 404, "CASE_NOT_FOUND");
  }

  const version = workspace.draftVersions.find(
    (v) => v.id === params.draftVersionId,
  );
  if (!version) {
    throw new AppWorkflowError(
      "Versi draf tidak ditemukan.",
      404,
      "VERSION_NOT_FOUND",
    );
  }

  const resultsByTemplate = new Map(
    workspace.checklistResults
      .filter((r) => r.draftVersionId === version.id)
      .map((r) => [r.templateId, r]),
  );

  const filterTemplateIds =
    params.templateIds && params.templateIds.length > 0
      ? new Set(params.templateIds)
      : null;

  const flaggedItems = workspace.checklistTemplates
    .filter((tmpl) => {
      if (filterTemplateIds && !filterTemplateIds.has(tmpl.id)) {
        return false;
      }
      const res = resultsByTemplate.get(tmpl.id);
      if (!res) return false;
      if (filterTemplateIds) {
        return Boolean(res.aiNote?.trim() || res.humanNote?.trim());
      }
      return (
        res.aiStatusHint === "perlu_perhatian" ||
        res.aiStatusHint === "perlu_verifikasi" ||
        (Boolean(res.humanNote?.trim()) && !res.humanChecked)
      );
    })
    .map((tmpl) => {
      const res = resultsByTemplate.get(tmpl.id)!;
      return {
        code: tmpl.code,
        category: tmpl.category,
        title: tmpl.title,
        description: tmpl.description,
        aiStatusHint: res.aiStatusHint,
        aiNote: res.aiNote,
        humanNote: res.humanNote,
      };
    });

  if (flaggedItems.length === 0) {
    throw new AppWorkflowError(
      "Tidak ada butir checklist bermasalah atau catatan perlu perbaikan pada versi draf ini.",
      400,
      "NO_CHECKLIST_ISSUES",
    );
  }

  const analysisSummary = workspace.analysis
    ? `${workspace.analysis.narrativeType} — sasaran: ${workspace.analysis.targetGroups.join(", ")}`
    : workspace.caseItem.title;

  try {
    const { data, meta, workflowRunId, retrievedChunks } =
      await runAutoFixDraftWorkflow(ctx, {
        draftContent: version.content,
        citations: version.citations,
        platform: workspace.draft?.platform,
        format: workspace.draft?.format,
        tone: workspace.draft?.tone,
        targetAudience: workspace.draft?.targetAudience,
        analysisSummary,
        flaggedItems,
        userIdentifier: `${ctx.organizationId}:${ctx.userId}`,
        uiLanguage: params.uiLanguage,
        overrides: params.liteLlmOverrides,
      });

    const createdVersion = await withRlsContext(ctx, async (tx) => {
      const existingVersions = await tx
        .select({ versionNumber: draftVersions.versionNumber })
        .from(draftVersions)
        .where(eq(draftVersions.draftId, version.draftId))
        .orderBy(desc(draftVersions.versionNumber));

      const nextVersion = (existingVersions[0]?.versionNumber ?? 0) + 1;
      const mergedCitationsMap = new Map<
        string,
        { title: string; source: string; excerpt?: string }
      >();
      for (const cit of version.citations) {
        mergedCitationsMap.set(`${cit.title}::${cit.source}`, cit);
      }
      for (const chunk of retrievedChunks) {
        const key = `${chunk.documentTitle}::${chunk.source}`;
        if (!mergedCitationsMap.has(key)) {
          mergedCitationsMap.set(key, {
            title: chunk.documentTitle,
            source: chunk.source,
            excerpt: chunk.content.slice(0, 180),
          });
        }
      }

      const targetCodes =
        data.addressed_codes.length > 0
          ? data.addressed_codes
          : flaggedItems.map((i) => i.code);
      const codePreview =
        targetCodes.length <= 3
          ? targetCodes.join(", ")
          : `${targetCodes.slice(0, 3).join(", ")} +${targetCodes.length - 3}`;

      const [insertedVersion] = await tx
        .insert(draftVersions)
        .values({
          draftId: version.draftId,
          organizationId: ctx.organizationId,
          versionNumber: nextVersion,
          optionLabel:
            params.uiLanguage === "en"
              ? `AI Checklist Auto-Fix (${codePreview})`
              : `Perbaikan AI Checklist (${codePreview})`,
          content: data.fixed_content.trim(),
          citations: Array.from(mergedCitationsMap.values()),
          unverifiedClaims: data.unverified_claims,
          origin: "ai",
          createdBy: ctx.userId!,
        })
        .returning();

      await tx
        .update(cases)
        .set({
          selectedDraftVersionId: insertedVersion.id,
          status: "checking",
          updatedAt: new Date(),
          updatedBy: ctx.userId ?? null,
        })
        .where(eq(cases.id, workspace.caseItem.id));

      await tx.insert(modelUsageLogs).values({
        organizationId: ctx.organizationId,
        userId: ctx.userId,
        caseId: workspace.caseItem.id,
        workflowName: "draf",
        aliasUsed: meta.modelAlias,
        actualProviderModel: meta.actualProviderModel,
        promptTokens: meta.promptTokens,
        completionTokens: meta.completionTokens,
        latencyMs: meta.elapsedMs,
        status: meta.fallbackUsed ? "fallback_success" : "success",
      });

      await tx.insert(auditLogs).values({
        organizationId: ctx.organizationId,
        userId: ctx.userId,
        action: "draft_version.auto_fixed_from_checklist",
        entityType: "draft_version",
        entityId: insertedVersion.id,
        metadata: {
          caseId: workspace.caseItem.id,
          sourceDraftVersionId: version.id,
          targetCodes,
          changeSummary: data.change_summary,
          workflowRunId,
        },
      });

      return insertedVersion;
    });

    let rechecked = false;
    let recheckWarning: string | null = null;
    let checklistResultsAfter: Awaited<ReturnType<typeof runAiChecklistNotes>> =
      [];

    if (params.recheckAfterFix !== false) {
      try {
        checklistResultsAfter = await runAiChecklistNotes(ctx, {
          caseId: params.caseId,
          draftVersionId: createdVersion.id,
          uiLanguage: params.uiLanguage,
          liteLlmOverrides: params.liteLlmOverrides,
        });
        rechecked = true;
      } catch (recheckErr) {
        recheckWarning =
          recheckErr instanceof Error
            ? recheckErr.message
            : "Pemeriksaan ulang otomatis tertunda; silakan jalankan Cek AI secara manual.";
      }
    }

    return {
      version: createdVersion,
      changeSummary: data.change_summary,
      addressedCodes:
        data.addressed_codes.length > 0
          ? data.addressed_codes
          : flaggedItems.map((i) => i.code),
      rechecked,
      recheckWarning,
      checklistResults: checklistResultsAfter,
    };
  } catch (err) {
    await recordWorkflowError(
      ctx,
      workspace.caseItem.id,
      "draf",
      "draft-model",
      err,
    );
    throw err;
  }
}

export async function toggleHumanChecklistItem(
  ctx: RlsContext,
  params: {
    draftVersionId: string;
    templateId: string;
    humanChecked: boolean;
    humanNote?: string;
  },
) {
  return withRlsContext(ctx, async (tx) => {
    const [result] = await tx
      .insert(checklistResults)
      .values({
        draftVersionId: params.draftVersionId,
        templateId: params.templateId,
        organizationId: ctx.organizationId,
        humanChecked: params.humanChecked,
        humanNote: params.humanNote ?? "",
        checkedBy: params.humanChecked ? ctx.userId! : null,
        checkedAt: params.humanChecked ? new Date() : null,
      })
      .onConflictDoUpdate({
        target: [checklistResults.draftVersionId, checklistResults.templateId],
        set: {
          humanChecked: params.humanChecked,
          humanNote: params.humanNote ?? "",
          checkedBy: params.humanChecked ? ctx.userId! : null,
          checkedAt: params.humanChecked ? new Date() : null,
          updatedAt: new Date(),
        },
      })
      .returning();

    await tx.insert(auditLogs).values({
      organizationId: ctx.organizationId,
      userId: ctx.userId,
      action: "checklist.human_toggled",
      entityType: "checklist_result",
      entityId: result.id,
      metadata: {
        templateId: params.templateId,
        humanChecked: params.humanChecked,
      },
    });

    return result;
  });
}

export async function markCaseReadyToPublish(
  ctx: RlsContext,
  params: { caseId: string; draftVersionId: string },
) {
  return withRlsContext(ctx, async (tx) => {
    const requiredTemplates = await tx
      .select()
      .from(checklistTemplates)
      .where(eq(checklistTemplates.isActive, true));

    const requiredIds = requiredTemplates
      .filter((t) => t.isRequired)
      .map((t) => t.id);

    const results = await tx
      .select()
      .from(checklistResults)
      .where(eq(checklistResults.draftVersionId, params.draftVersionId));

    const evaluation = evaluateChecklistCompleteness({
      requiredTemplateIds: requiredIds,
      results,
    });

    if (!evaluation.complete) {
      throw new AppWorkflowError(
        `Checklist belum lengkap (${evaluation.completedCount}/${evaluation.totalRequired} butir wajib dicentang manusia). Draf belum bisa ditandai Siap Terbit.`,
        422,
        "CHECKLIST_INCOMPLETE",
      );
    }

    const alreadyPublished = await isCaseAlreadyPublished(tx, params.caseId);
    const [updated] = await tx
      .update(cases)
      .set({
        selectedDraftVersionId: params.draftVersionId,
        status: alreadyPublished ? "published" : "ready_to_publish",
        updatedAt: new Date(),
        updatedBy: ctx.userId ?? null,
      })
      .where(eq(cases.id, params.caseId))
      .returning();

    await tx.insert(auditLogs).values({
      organizationId: ctx.organizationId,
      userId: ctx.userId,
      action: "case.marked_ready_to_publish",
      entityType: "case",
      entityId: updated.id,
      metadata: {
        draftVersionId: params.draftVersionId,
        completedChecklistCount: evaluation.completedCount,
      },
    });

    return updated;
  });
}

export async function assignCaseReviewer(
  ctx: RlsContext,
  params: { caseId: string; reviewerId: string | null },
) {
  return withRlsContext(ctx, async (tx) => {
    const [existing] = await tx
      .select()
      .from(cases)
      .where(and(eq(cases.id, params.caseId), isNull(cases.deletedAt)))
      .limit(1);

    if (!existing) {
      throw new AppWorkflowError(
        "Kasus tidak ditemukan.",
        404,
        "CASE_NOT_FOUND",
      );
    }

    const assignedReviewer = params.reviewerId
      ? await resolveAssignableReviewerInTx(
          tx,
          ctx.organizationId,
          params.reviewerId,
        )
      : null;

    const now = new Date();
    const [updated] = await tx
      .update(cases)
      .set({
        assignedReviewerId: assignedReviewer?.id ?? null,
        assignedReviewerAt: assignedReviewer ? now : null,
        assignedReviewerBy: assignedReviewer ? ctx.userId ?? null : null,
        updatedAt: now,
        updatedBy: ctx.userId ?? null,
      })
      .where(eq(cases.id, existing.id))
      .returning();

    await tx.insert(auditLogs).values({
      organizationId: ctx.organizationId,
      userId: ctx.userId,
      action: assignedReviewer
        ? "case.reviewer_assigned"
        : "case.reviewer_unassigned",
      entityType: "case",
      entityId: updated.id,
      metadata: {
        assignedReviewerId: assignedReviewer?.id ?? null,
        assignedReviewerName: assignedReviewer?.name ?? null,
      },
    });

    return {
      caseItem: updated,
      assignedReviewer: assignedReviewer
        ? {
            id: assignedReviewer.id,
            name: assignedReviewer.name,
            email: assignedReviewer.email,
            role: assignedReviewer.role,
          }
        : null,
    };
  });
}

export async function submitCaseForReview(
  ctx: RlsContext,
  params: {
    caseId: string;
    draftVersionId: string;
    assignedReviewerId?: string | null;
  },
) {
  return withRlsContext(ctx, async (tx) => {
    const [ver] = await tx
      .select()
      .from(draftVersions)
      .where(eq(draftVersions.id, params.draftVersionId))
      .limit(1);

    if (!ver) {
      throw new AppWorkflowError("Versi draf tidak ditemukan.", 404, "VERSION_NOT_FOUND");
    }

    if (await isCaseAlreadyPublished(tx, params.caseId)) {
      throw new AppWorkflowError(
        "Kasus ini sudah memiliki log publikasi sehingga status tetap Terbit. Gunakan 'Tulis tinjauan reviewer' untuk menambahkan catatan.",
        409,
        "CASE_ALREADY_PUBLISHED",
      );
    }

    const assignedReviewer =
      params.assignedReviewerId === undefined
        ? undefined
        : params.assignedReviewerId
          ? await resolveAssignableReviewerInTx(
              tx,
              ctx.organizationId,
              params.assignedReviewerId,
            )
          : null;

    const now = new Date();
    const [updated] = await tx
      .update(cases)
      .set({
        selectedDraftVersionId: ver.id,
        status: "in_review",
        ...(assignedReviewer !== undefined
          ? {
              assignedReviewerId: assignedReviewer?.id ?? null,
              assignedReviewerAt: assignedReviewer ? now : null,
              assignedReviewerBy: assignedReviewer ? ctx.userId ?? null : null,
            }
          : {}),
        updatedAt: now,
        updatedBy: ctx.userId ?? null,
      })
      .where(eq(cases.id, params.caseId))
      .returning();

    await tx.insert(auditLogs).values({
      organizationId: ctx.organizationId,
      userId: ctx.userId,
      action: "case.submitted_for_review",
      entityType: "case",
      entityId: updated.id,
      metadata: {
        draftVersionId: ver.id,
        assignedReviewerId:
          assignedReviewer !== undefined
            ? assignedReviewer?.id ?? null
            : updated.assignedReviewerId ?? null,
      },
    });

    return updated;
  });
}

export async function submitCaseReview(
  ctx: RlsContext,
  params: {
    caseId: string;
    draftVersionId: string;
    decision: "approved" | "returned" | "commented";
    comment: string;
  },
) {
  if (
    (params.decision === "approved" || params.decision === "returned") &&
    ctx.role !== "reviewer" &&
    ctx.role !== "admin"
  ) {
    throw new AppWorkflowError(
      "Hanya Reviewer atau Admin Bersinergi yang dapat menyetujui atau mengembalikan draf.",
      403,
      "FORBIDDEN_REVIEW_DECISION",
    );
  }

  const trimmedComment = params.comment.trim();
  if (params.decision === "returned" && trimmedComment.length < 3) {
    throw new AppWorkflowError(
      "Tuliskan catatan perbaikan ketika mengembalikan draf ke editor.",
      400,
      "COMMENT_REQUIRED",
    );
  }
  if (params.decision === "commented" && trimmedComment.length < 2) {
    throw new AppWorkflowError(
      "Komentar tinjauan tidak boleh kosong.",
      400,
      "COMMENT_REQUIRED",
    );
  }

  return withRlsContext(ctx, async (tx) => {
    const [createdReview] = await tx
      .insert(reviews)
      .values({
        caseId: params.caseId,
        draftVersionId: params.draftVersionId,
        organizationId: ctx.organizationId,
        reviewerId: ctx.userId!,
        decision: params.decision,
        comment: trimmedComment,
      })
      .returning();

    if (params.decision === "approved" || params.decision === "returned") {
      await tx
        .update(cases)
        .set({
          selectedDraftVersionId: params.draftVersionId,
          status: params.decision === "approved" ? "approved" : "returned",
          updatedAt: new Date(),
          updatedBy: ctx.userId ?? null,
        })
        .where(eq(cases.id, params.caseId));
    }

    await tx.insert(auditLogs).values({
      organizationId: ctx.organizationId,
      userId: ctx.userId,
      action: `review.${params.decision}`,
      entityType: "review",
      entityId: createdReview.id,
      metadata: {
        caseId: params.caseId,
        draftVersionId: params.draftVersionId,
      },
    });

    return createdReview;
  });
}

export async function recordManualPublication(
  ctx: RlsContext,
  params: {
    caseId: string;
    draftVersionId: string;
    platform: "instagram" | "tiktok" | "facebook" | "x" | "whatsapp";
    publishedUrl: string;
    publishedAt: Date;
    reachCount: number;
    engagementCount: number;
    likesCount?: number;
    commentsCount?: number;
    previewTitle?: string;
    thumbnailUrl?: string | null;
    metadataStatus?: MetadataFetchStatus;
    metadataNote?: string;
    metadataFetchedAt?: Date | null;
    notes?: string;
  },
) {
  return withRlsContext(ctx, async (tx) => {
    const requiredTemplates = await tx
      .select()
      .from(checklistTemplates)
      .where(eq(checklistTemplates.isActive, true));
    const requiredIds = requiredTemplates
      .filter((t) => t.isRequired)
      .map((t) => t.id);

    const results = await tx
      .select()
      .from(checklistResults)
      .where(eq(checklistResults.draftVersionId, params.draftVersionId));

    const evaluation = evaluateChecklistCompleteness({
      requiredTemplateIds: requiredIds,
      results,
    });

    if (!evaluation.complete) {
      throw new AppWorkflowError(
        `Checklist belum lengkap (${evaluation.completedCount}/${evaluation.totalRequired}). Selesaikan checklist sebelum mencatat publikasi manual.`,
        422,
        "CHECKLIST_INCOMPLETE",
      );
    }

    const safeLikes = Math.max(0, Math.floor(params.likesCount ?? 0));
    const safeComments = Math.max(0, Math.floor(params.commentsCount ?? 0));
    const rawEngagement = Math.max(0, Math.floor(params.engagementCount));
    const effectiveEngagement =
      rawEngagement > 0 ? rawEngagement : safeLikes + safeComments;

    const [createdPub] = await tx
      .insert(publications)
      .values({
        caseId: params.caseId,
        draftVersionId: params.draftVersionId,
        organizationId: ctx.organizationId,
        platform: params.platform,
        publishedUrl: params.publishedUrl.trim(),
        publishedAt: params.publishedAt,
        reachCount: Math.max(0, Math.floor(params.reachCount)),
        engagementCount: effectiveEngagement,
        likesCount: safeLikes,
        commentsCount: safeComments,
        previewTitle: params.previewTitle?.trim() ?? "",
        thumbnailUrl: params.thumbnailUrl ?? null,
        metadataStatus: params.metadataStatus ?? "manual",
        metadataNote: params.metadataNote?.trim() ?? "",
        metadataFetchedAt: params.metadataFetchedAt ?? null,
        notes: params.notes?.trim() ?? "",
        recordedBy: ctx.userId!,
      })
      .returning();

    await tx
      .update(cases)
      .set({
        selectedDraftVersionId: params.draftVersionId,
        status: "published",
        updatedAt: new Date(),
        updatedBy: ctx.userId ?? null,
      })
      .where(eq(cases.id, params.caseId));

    await tx.insert(auditLogs).values({
      organizationId: ctx.organizationId,
      userId: ctx.userId,
      action: "publication.recorded_manually",
      entityType: "publication",
      entityId: createdPub.id,
      metadata: {
        caseId: params.caseId,
        platform: params.platform,
        reachCount: params.reachCount,
        likesCount: safeLikes,
        commentsCount: safeComments,
        metadataStatus: createdPub.metadataStatus,
      },
    });

    return createdPub;
  });
}

export async function refreshPublicationMetadata(
  ctx: RlsContext,
  params: {
    caseId: string;
    publicationId: string;
    allowPrivateHostForTest?: boolean;
  },
) {
  const existing = await withRlsContext(ctx, async (tx) => {
    const [row] = await tx
      .select()
      .from(publications)
      .where(
        and(
          eq(publications.id, params.publicationId),
          eq(publications.caseId, params.caseId),
        ),
      )
      .limit(1);
    return row ?? null;
  });

  if (!existing) {
    throw new AppWorkflowError(
      "Catatan publikasi tidak ditemukan.",
      404,
      "PUBLICATION_NOT_FOUND",
    );
  }

  const fetched = await inspectPublicationLink(existing.publishedUrl, {
    timeoutMs: 5500,
    allowPrivateHostForTest: params.allowPrivateHostForTest,
  });

  const nextLikes = fetched.likesCount ?? existing.likesCount;
  const nextComments = fetched.commentsCount ?? existing.commentsCount;
  const nextReach =
    existing.reachCount > 0 ? existing.reachCount : fetched.viewsCount ?? 0;
  const nextEngagement = Math.max(
    existing.engagementCount,
    nextLikes + nextComments,
  );
  const now = new Date();

  return withRlsContext(ctx, async (tx) => {
    const [updated] = await tx
      .update(publications)
      .set({
        previewTitle: fetched.title ?? existing.previewTitle,
        thumbnailUrl: fetched.thumbnailUrl ?? existing.thumbnailUrl,
        likesCount: nextLikes,
        commentsCount: nextComments,
        reachCount: nextReach,
        engagementCount: nextEngagement,
        metadataStatus: fetched.status,
        metadataNote: fetched.note,
        metadataFetchedAt: now,
      })
      .where(eq(publications.id, existing.id))
      .returning();

    await tx.insert(auditLogs).values({
      organizationId: ctx.organizationId,
      userId: ctx.userId,
      action: "publication.metadata_refreshed",
      entityType: "publication",
      entityId: existing.id,
      metadata: {
        status: fetched.status,
        likesCount: nextLikes,
        commentsCount: nextComments,
      },
    });

    return updated;
  });
}

export async function softDeleteCase(
  ctx: RlsContext,
  params: { caseId: string; reason?: string },
) {
  return withRlsContext(ctx, async (tx) => {
    const [existing] = await tx
      .select()
      .from(cases)
      .where(and(eq(cases.id, params.caseId), isNull(cases.deletedAt)))
      .limit(1);

    if (!existing) {
      throw new AppWorkflowError(
        "Kasus tidak ditemukan atau sudah dihapus.",
        404,
        "CASE_NOT_FOUND",
      );
    }

    if (
      !canSoftDeleteCase({
        role: ctx.role,
        userId: ctx.userId ?? "",
        caseCreatedBy: existing.createdBy,
      })
    ) {
      throw new AppWorkflowError(
        "Anda tidak memiliki izin menghapus kasus ini. Admin dapat menghapus semua kasus LSM, sedangkan Editor hanya dapat menghapus kasus buatannya sendiri.",
        403,
        "FORBIDDEN_DELETE_CASE",
      );
    }

    const now = new Date();
    const [deleted] = await tx
      .update(cases)
      .set({
        deletedAt: now,
        deletedBy: ctx.userId ?? null,
        updatedAt: now,
        updatedBy: ctx.userId ?? null,
      })
      .where(eq(cases.id, existing.id))
      .returning();

    await tx.insert(auditLogs).values({
      organizationId: ctx.organizationId,
      userId: ctx.userId,
      action: "case.soft_deleted",
      entityType: "case",
      entityId: existing.id,
      metadata: {
        title: existing.title,
        reason: params.reason?.trim() || null,
      },
    });

    return deleted;
  });
}

export async function restoreSoftDeletedCase(
  ctx: RlsContext,
  params: { caseId: string },
) {
  return withRlsContext(ctx, async (tx) => {
    const [existing] = await tx
      .select()
      .from(cases)
      .where(and(eq(cases.id, params.caseId), isNotNull(cases.deletedAt)))
      .limit(1);

    if (!existing) {
      throw new AppWorkflowError(
        "Kasus terhapus tidak ditemukan.",
        404,
        "CASE_NOT_FOUND",
      );
    }

    if (
      !canRestoreCase({
        role: ctx.role,
        userId: ctx.userId ?? "",
        caseCreatedBy: existing.createdBy,
      })
    ) {
      throw new AppWorkflowError(
        "Anda tidak memiliki izin memulihkan kasus ini.",
        403,
        "FORBIDDEN_RESTORE_CASE",
      );
    }

    const [restored] = await tx
      .update(cases)
      .set({
        deletedAt: null,
        deletedBy: null,
        updatedAt: new Date(),
        updatedBy: ctx.userId ?? null,
      })
      .where(eq(cases.id, existing.id))
      .returning();

    await tx.insert(auditLogs).values({
      organizationId: ctx.organizationId,
      userId: ctx.userId,
      action: "case.restored",
      entityType: "case",
      entityId: existing.id,
      metadata: { title: existing.title },
    });

    return restored;
  });
}

export async function exportFinalDraftText(
  ctx: RlsContext,
  params: { caseId: string; format: "txt" | "md" },
) {
  const workspace = await getCaseWorkspace(ctx, params.caseId);
  if (!workspace || !workspace.activeVersionId) {
    throw new AppWorkflowError(
      "Belum ada versi draf yang dipilih untuk diekspor.",
      404,
      "VERSION_NOT_FOUND",
    );
  }

  const requiredIds = workspace.checklistTemplates
    .filter((t) => t.isRequired)
    .map((t) => t.id);

  const evaluation = evaluateChecklistCompleteness({
    requiredTemplateIds: requiredIds,
    results: workspace.checklistResults,
  });

  const isExportAllowedStatus =
    workspace.caseItem.status === "approved" ||
    workspace.caseItem.status === "ready_to_publish" ||
    workspace.caseItem.status === "published";

  if (!evaluation.complete || !isExportAllowedStatus) {
    throw new AppWorkflowError(
      `Ekspor final ditolak: checklist wajib baru terisi ${evaluation.completedCount}/${evaluation.totalRequired} dan kasus harus disetujui atau berstatus Siap Terbit.`,
      422,
      "CHECKLIST_INCOMPLETE",
    );
  }

  const activeVersion = workspace.draftVersions.find(
    (v) => v.id === workspace.activeVersionId,
  );
  if (!activeVersion) {
    throw new AppWorkflowError("Versi draf tidak ditemukan.", 404, "VERSION_NOT_FOUND");
  }

  const citationsText =
    activeVersion.citations.length > 0
      ? activeVersion.citations
          .map((c) => `- ${c.title} (${c.source})`)
          .join("\n")
      : "- Tidak ada rujukan pustaka tambahan";

  const body =
    params.format === "md"
      ? [
          `# ${workspace.caseItem.title}`,
          "",
          `- Versi: v${activeVersion.versionNumber} (${activeVersion.optionLabel})`,
          `- Platform target: ${workspace.draft?.platform ?? "-"}`,
          `- Format: ${workspace.draft?.format ?? "-"}`,
          "",
          "## Isi Draf Final",
          "",
          activeVersion.content,
          "",
          "## Rujukan Pustaka Konteks",
          citationsText,
        ].join("\n")
      : [
          workspace.caseItem.title,
          `Versi: v${activeVersion.versionNumber} (${activeVersion.optionLabel})`,
          `Platform: ${workspace.draft?.platform ?? "-"} | Format: ${workspace.draft?.format ?? "-"}`,
          "",
          activeVersion.content,
          "",
          "Rujukan Pustaka Konteks:",
          citationsText,
        ].join("\n");

  return {
    filename: `draf-final-${workspace.caseItem.id.slice(0, 8)}-v${activeVersion.versionNumber}.${params.format}`,
    contentType:
      params.format === "md"
        ? "text/markdown; charset=utf-8"
        : "text/plain; charset=utf-8",
    body,
  };
}

async function recordWorkflowError(
  ctx: RlsContext,
  caseId: string,
  workflowName: "analisis" | "draf" | "cek",
  aliasUsed: string,
  err: unknown,
) {
  const isGatewayErr = err instanceof AiGatewayError;
  const status =
    isGatewayErr && err.errorCode === "RATE_LIMITED_429" ? "rate_limited" : "error";
  const errorCode = isGatewayErr ? err.errorCode : "UNKNOWN_ERROR";

  try {
    await withRlsContext(ctx, async (tx) => {
      await tx.insert(modelUsageLogs).values({
        organizationId: ctx.organizationId,
        userId: ctx.userId,
        caseId,
        workflowName,
        aliasUsed,
        status,
        errorCode,
      });
    });
  } catch {
    // Jangan tutupi error utama jika pencatatan log gagal
  }
}
