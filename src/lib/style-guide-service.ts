import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { and, eq, isNull } from "drizzle-orm";
import { withRlsContext, type RlsContext } from "@/db";
import { auditLogs, styleGuides } from "@/db/schema";
import { resolveUserNamesMap } from "./ai-standards-audit";
import { ForbiddenError } from "./session";

interface DefaultStyleFilePayload {
  name: string;
  voiceSummary: string;
  structureRules: string;
  platformRules: Record<string, string>;
  forbiddenPhrases: string[];
  preferredPhrases: PreferredPhraseRule[];
  sampleExamples: string;
}

export async function readDefaultStyleFallbackFile(
  baseDir = process.cwd(),
): Promise<DefaultStyleFilePayload | null> {
  try {
    const filePath = path.join(
      baseDir,
      "ai",
      "style-guide",
      "default-style.json",
    );
    const raw = await readFile(filePath, "utf8");
    return JSON.parse(raw) as DefaultStyleFilePayload;
  } catch {
    return null;
  }
}

async function syncDefaultStyleJsonFile(
  payload: DefaultStyleFilePayload,
  baseDir = process.cwd(),
): Promise<boolean> {
  if (process.env.VITEST) return false;
  try {
    const filePath = path.join(
      baseDir,
      "ai",
      "style-guide",
      "default-style.json",
    );
    await writeFile(filePath, JSON.stringify(payload, null, 2) + "\n", "utf8");
    return true;
  } catch {
    return false;
  }
}

export interface PreferredPhraseRule {
  avoid: string;
  use: string;
}

export interface EffectiveStyleGuide {
  globalGuideId: string | null;
  orgGuideId: string | null;
  name: string;
  voiceSummary: string;
  structureRules: string;
  platformRules: Record<string, string>;
  forbiddenPhrases: string[];
  preferredPhrases: PreferredPhraseRule[];
  sampleExamples: string;
  hasOrgOverride: boolean;
}

export async function getStyleGuideSettings(ctx: RlsContext) {
  return withRlsContext(ctx, async (tx) => {
    const [globalGuide] = await tx
      .select()
      .from(styleGuides)
      .where(isNull(styleGuides.organizationId))
      .limit(1);

    const [orgGuide] = await tx
      .select()
      .from(styleGuides)
      .where(eq(styleGuides.organizationId, ctx.organizationId))
      .limit(1);

    const userMap = await resolveUserNamesMap(tx, [
      globalGuide?.createdBy,
      globalGuide?.updatedBy,
      orgGuide?.createdBy,
      orgGuide?.updatedBy,
    ]);

    return {
      globalGuide: globalGuide
        ? {
            ...globalGuide,
            createdByName: globalGuide.createdBy
              ? userMap.get(globalGuide.createdBy)
              : undefined,
            updatedByName: globalGuide.updatedBy
              ? userMap.get(globalGuide.updatedBy)
              : undefined,
          }
        : null,
      orgGuide: orgGuide
        ? {
            ...orgGuide,
            createdByName: orgGuide.createdBy
              ? userMap.get(orgGuide.createdBy)
              : undefined,
            updatedByName: orgGuide.updatedBy
              ? userMap.get(orgGuide.updatedBy)
              : undefined,
          }
        : null,
    };
  });
}

export async function getEffectiveStyleGuide(
  ctx: RlsContext,
): Promise<EffectiveStyleGuide> {
  const { globalGuide, orgGuide } = await getStyleGuideSettings(ctx);
  const fileFallback = globalGuide ? null : await readDefaultStyleFallbackFile();

  const activeOrg = orgGuide && orgGuide.isActive ? orgGuide : null;
  const baseGlobal = globalGuide ?? fileFallback;

  const mergedPlatformRules: Record<string, string> = {
    ...(baseGlobal?.platformRules ?? {}),
    ...(activeOrg?.platformRules ?? {}),
  };

  const mergedForbidden = [
    ...new Set([
      ...(baseGlobal?.forbiddenPhrases ?? []),
      ...(activeOrg?.forbiddenPhrases ?? []),
    ]),
  ];

  const mergedPreferred = [
    ...(baseGlobal?.preferredPhrases ?? []),
    ...(activeOrg?.preferredPhrases ?? []),
  ];

  return {
    globalGuideId: globalGuide?.id ?? null,
    orgGuideId: activeOrg?.id ?? null,
    name: activeOrg?.name || baseGlobal?.name || "Standar & Aturan AI",
    voiceSummary: [baseGlobal?.voiceSummary, activeOrg?.voiceSummary]
      .filter(Boolean)
      .join("\nCatatan khusus LSM: "),
    structureRules: [baseGlobal?.structureRules, activeOrg?.structureRules]
      .filter(Boolean)
      .join("\nTambahan struktur LSM: "),
    platformRules: mergedPlatformRules,
    forbiddenPhrases: mergedForbidden,
    preferredPhrases: mergedPreferred,
    sampleExamples: activeOrg?.sampleExamples || baseGlobal?.sampleExamples || "",
    hasOrgOverride: Boolean(activeOrg),
  };
}

export async function upsertStyleGuide(
  ctx: RlsContext,
  input: {
    scope: "global" | "organization";
    name: string;
    voiceSummary: string;
    structureRules: string;
    platformRules: Record<string, string>;
    forbiddenPhrases: string[];
    preferredPhrases: PreferredPhraseRule[];
    sampleExamples: string;
    isActive?: boolean;
    syncFiles?: boolean;
  },
) {
  if (input.scope === "global" && ctx.role !== "admin") {
    throw new ForbiddenError(
      "Hanya Admin Bersinergi yang dapat mengubah Pedoman Gaya Bersama lintas LSM.",
    );
  }
  if (
    input.scope === "organization" &&
    ctx.role !== "admin" &&
    ctx.role !== "reviewer"
  ) {
    throw new ForbiddenError(
      "Hanya Reviewer LSM atau Admin Bersinergi yang dapat mengubah catatan gaya LSM.",
    );
  }

  const dedupedForbidden = [
    ...new Set(input.forbiddenPhrases.map((p) => p.trim()).filter(Boolean)),
  ];

  const saved = await withRlsContext(ctx, async (tx) => {
    const targetOrgId = input.scope === "global" ? null : ctx.organizationId;
    const existing = await tx
      .select({ id: styleGuides.id })
      .from(styleGuides)
      .where(
        targetOrgId === null
          ? isNull(styleGuides.organizationId)
          : and(eq(styleGuides.organizationId, targetOrgId)),
      )
      .limit(1);

    let savedRow;
    if (existing.length > 0) {
      [savedRow] = await tx
        .update(styleGuides)
        .set({
          name: input.name.trim(),
          voiceSummary: input.voiceSummary.trim(),
          structureRules: input.structureRules.trim(),
          platformRules: input.platformRules,
          forbiddenPhrases: dedupedForbidden,
          preferredPhrases: input.preferredPhrases.filter(
            (p) => p.avoid.trim() && p.use.trim(),
          ),
          sampleExamples: input.sampleExamples.trim(),
          isActive: input.isActive ?? true,
          updatedBy: ctx.userId ?? null,
          updatedAt: new Date(),
        })
        .where(eq(styleGuides.id, existing[0].id))
        .returning();
    } else {
      [savedRow] = await tx
        .insert(styleGuides)
        .values({
          organizationId: targetOrgId,
          name: input.name.trim(),
          voiceSummary: input.voiceSummary.trim(),
          structureRules: input.structureRules.trim(),
          platformRules: input.platformRules,
          forbiddenPhrases: dedupedForbidden,
          preferredPhrases: input.preferredPhrases.filter(
            (p) => p.avoid.trim() && p.use.trim(),
          ),
          sampleExamples: input.sampleExamples.trim(),
          isActive: input.isActive ?? true,
          createdBy: ctx.userId ?? null,
          updatedBy: ctx.userId ?? null,
        })
        .returning();
    }

    await tx.insert(auditLogs).values({
      organizationId: ctx.organizationId,
      userId: ctx.userId,
      action:
        input.scope === "global"
          ? "style_guide.global_updated"
          : "style_guide.org_updated",
      entityType: "style_guide",
      entityId: savedRow.id,
      metadata: {
        name: savedRow.name,
        scope: input.scope,
        changeType: existing.length > 0 ? "updated" : "created",
      },
    });

    const userMap = await resolveUserNamesMap(tx, [
      savedRow.createdBy,
      savedRow.updatedBy,
    ]);

    return {
      ...savedRow,
      createdByName: savedRow.createdBy
        ? userMap.get(savedRow.createdBy)
        : undefined,
      updatedByName: savedRow.updatedBy
        ? userMap.get(savedRow.updatedBy)
        : undefined,
    };
  });

  if (input.scope === "global" && input.syncFiles !== false) {
    await syncDefaultStyleJsonFile({
      name: saved.name,
      voiceSummary: saved.voiceSummary,
      structureRules: saved.structureRules,
      platformRules: saved.platformRules ?? {},
      forbiddenPhrases: saved.forbiddenPhrases ?? [],
      preferredPhrases: saved.preferredPhrases ?? [],
      sampleExamples: saved.sampleExamples,
    });
  }

  return saved;
}

export function formatStyleGuideForPrompt(
  guide: EffectiveStyleGuide,
  platform?: string,
): string {
  const lines = [
    `NAMA PEDOMAN: ${guide.name}`,
    `KARAKTER SUARA: ${guide.voiceSummary}`,
    `STRUKTUR BAKU: ${guide.structureRules}`,
  ];

  if (platform && guide.platformRules[platform]) {
    lines.push(
      `ATURAN KHUSUS PLATFORM (${platform.toUpperCase()}): ${guide.platformRules[platform]}`,
    );
  }

  if (guide.forbiddenPhrases.length > 0) {
    lines.push(
      `FRASA TERLARANG (JANGAN DIPAKAI): ${guide.forbiddenPhrases.join(", ")}`,
    );
  }

  if (guide.preferredPhrases.length > 0) {
    lines.push("PADANAN KALIMAT YANG DIANJURKAN:");
    for (const pair of guide.preferredPhrases.slice(0, 6)) {
      lines.push(`- Hindari "${pair.avoid}" -> Gunakan "${pair.use}"`);
    }
  }

  if (guide.sampleExamples) {
    lines.push(`CONTOH GAYA ACUAN:\n${guide.sampleExamples}`);
  }

  return lines.join("\n");
}

export function findForbiddenStylePhrases(
  text: string,
  guide: EffectiveStyleGuide,
): string[] {
  const lower = text.toLowerCase();
  return guide.forbiddenPhrases.filter((phrase) =>
    lower.includes(phrase.toLowerCase()),
  );
}
