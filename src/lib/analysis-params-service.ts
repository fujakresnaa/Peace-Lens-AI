import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { and, asc, eq } from "drizzle-orm";
import { db, withRlsContext, type RlsContext } from "@/db";
import { analysisParameterConfigs, auditLogs } from "@/db/schema";
import {
  ANALYSIS_BADGE_TONES,
  ANALYSIS_PARAMETER_GROUPS,
  type AnalysisBadgeTone,
  type AnalysisParameterGroup,
  type AnalysisParameterItem,
} from "./analysis-params-shared";
import { resolveUserNamesMap } from "./ai-standards-audit";
import { ForbiddenError } from "./session";

export {
  ANALYSIS_BADGE_TONES,
  ANALYSIS_PARAMETER_GROUPS,
  type AnalysisBadgeTone,
  type AnalysisParameterGroup,
  type AnalysisParameterItem,
};

export class AnalysisParameterError extends Error {
  readonly statusCode: number;
  readonly errorCode: string;

  constructor(message: string, statusCode: number, errorCode: string) {
    super(message);
    this.statusCode = statusCode;
    this.errorCode = errorCode;
  }
}

const PARAM_CODE_REGEX = /^[A-Za-z0-9_-]{2,24}$/;
const CORE_ENUM_GROUPS = new Set<AnalysisParameterGroup>([
  "risk_level",
  "response_status",
]);

export async function readAnalysisParametersFallbackFile(
  baseDir = process.cwd(),
): Promise<AnalysisParameterItem[]> {
  try {
    const filePath = path.join(
      baseDir,
      "ai",
      "style-guide",
      "analysis-parameters.json",
    );
    const raw = await readFile(filePath, "utf8");
    const parsed = JSON.parse(raw) as Array<{
      parameterGroup: AnalysisParameterGroup;
      code: string;
      labelId: string;
      labelEn: string;
      criteriaId: string;
      criteriaEn: string;
      badgeTone?: AnalysisBadgeTone;
      sortOrder?: number;
      isSystemEnum?: boolean;
      isActive?: boolean;
    }>;

    return parsed.map((item, idx) => ({
      id: `file-${item.parameterGroup}-${item.code}`,
      parameterGroup: item.parameterGroup,
      code: item.code,
      labelId: item.labelId,
      labelEn: item.labelEn,
      criteriaId: item.criteriaId,
      criteriaEn: item.criteriaEn,
      badgeTone: item.badgeTone ?? "neutral",
      sortOrder: item.sortOrder ?? idx + 1,
      isSystemEnum: Boolean(item.isSystemEnum),
      isActive: item.isActive ?? true,
    }));
  } catch {
    return [];
  }
}

async function syncAnalysisParametersJsonFile(
  items: AnalysisParameterItem[],
  baseDir = process.cwd(),
): Promise<boolean> {
  if (process.env.VITEST) return false;
  try {
    const filePath = path.join(
      baseDir,
      "ai",
      "style-guide",
      "analysis-parameters.json",
    );
    const payload = [...items]
      .sort(
        (a, b) =>
          a.parameterGroup.localeCompare(b.parameterGroup) ||
          a.sortOrder - b.sortOrder ||
          a.code.localeCompare(b.code),
      )
      .map((item) => ({
        parameterGroup: item.parameterGroup,
        code: item.code,
        labelId: item.labelId,
        labelEn: item.labelEn,
        criteriaId: item.criteriaId,
        criteriaEn: item.criteriaEn,
        badgeTone: item.badgeTone,
        sortOrder: item.sortOrder,
        isSystemEnum: item.isSystemEnum,
        isActive: item.isActive,
      }));
    await writeFile(filePath, JSON.stringify(payload, null, 2) + "\n", "utf8");
    return true;
  } catch {
    return false;
  }
}

export async function listAnalysisParameters(options?: {
  activeOnly?: boolean;
}): Promise<AnalysisParameterItem[]> {
  try {
    const rows = options?.activeOnly
      ? await db
          .select()
          .from(analysisParameterConfigs)
          .where(eq(analysisParameterConfigs.isActive, true))
          .orderBy(
            asc(analysisParameterConfigs.parameterGroup),
            asc(analysisParameterConfigs.sortOrder),
            asc(analysisParameterConfigs.code),
          )
      : await db
          .select()
          .from(analysisParameterConfigs)
          .orderBy(
            asc(analysisParameterConfigs.parameterGroup),
            asc(analysisParameterConfigs.sortOrder),
            asc(analysisParameterConfigs.code),
          );

    if (rows.length > 0) {
      const nameMap = await resolveUserNamesMap(
        db,
        rows.flatMap((r) => [r.createdBy, r.updatedBy]),
      );
      return rows.map((row) => ({
        ...row,
        parameterGroup: row.parameterGroup as AnalysisParameterGroup,
        badgeTone: (ANALYSIS_BADGE_TONES.includes(
          row.badgeTone as AnalysisBadgeTone,
        )
          ? row.badgeTone
          : "neutral") as AnalysisBadgeTone,
        createdByName: row.createdBy
          ? nameMap.get(row.createdBy) ?? "Admin Sistem"
          : "Seed Awal Sistem",
        updatedByName: row.updatedBy
          ? nameMap.get(row.updatedBy) ?? "Admin Sistem"
          : "Seed Awal Sistem",
      }));
    }
  } catch {
    // Fallback ke file JSON di repo saat uji unit terisolasi tanpa DB
  }

  const fromFile = await readAnalysisParametersFallbackFile();
  return options?.activeOnly ? fromFile.filter((r) => r.isActive) : fromFile;
}

export function formatAnalysisParametersForPrompt(
  items: AnalysisParameterItem[],
): string {
  const active = items
    .filter((i) => i.isActive)
    .sort((a, b) => a.sortOrder - b.sortOrder || a.code.localeCompare(b.code));
  if (active.length === 0) return "";

  const groupDefs: Array<{
    key: AnalysisParameterGroup;
    heading: string;
    note: string;
  }> = [
    {
      key: "risk_level",
      heading: "TINGKAT RISIKO (`risk_level`) — pilih kode enum yang aktif:",
      note: "Gunakan kode persis (`rendah` / `sedang` / `tinggi` / `ekstrem` yang aktif) sesuai ketentuan berikut:",
    },
    {
      key: "response_status",
      heading: "STATUS REKOMENDASI RESPONS (`should_respond`) — pilih kode enum yang aktif:",
      note: "Gunakan kode persis (`perlu` / `pantau` / `abaikan` yang aktif) sesuai ketentuan berikut:",
    },
    {
      key: "narrative_category",
      heading: "KATEGORI JENIS NARASI ACUAN (`narrative_type`):",
      note: "Prioritaskan penamaan jenis narasi sesuai taksonomi koalisi berikut bila cocok:",
    },
    {
      key: "manipulation_technique",
      heading: "TEKNIK MANIPULASI ACUAN (`manipulation_techniques`):",
      note: "Identifikasi teknik manipulasi sesuai daftar berikut:",
    },
    {
      key: "nve_indicator",
      heading: "KETENTUAN INDIKASI NVE / EKSTREMISME (`nve_indication` & `nve_notes`):",
      note: "Evaluasi indikasi NVE berdasarkan kriteria berikut:",
    },
  ];

  const blocks: string[] = ["KETENTUAN PARAMETER ANALISIS KASUS (KONFIGURASI KOALISI):"];
  for (const grp of groupDefs) {
    const matched = active.filter((i) => i.parameterGroup === grp.key);
    if (matched.length === 0) continue;
    blocks.push(grp.heading);
    blocks.push(grp.note);
    for (const item of matched) {
      blocks.push(`- [${item.code}] ${item.labelId}: ${item.criteriaId}`);
    }
  }

  return blocks.join("\n");
}

export async function createAnalysisParameter(
  ctx: RlsContext,
  input: {
    parameterGroup: AnalysisParameterGroup;
    code: string;
    labelId: string;
    labelEn?: string;
    criteriaId: string;
    criteriaEn?: string;
    badgeTone?: AnalysisBadgeTone;
    sortOrder?: number;
    isActive?: boolean;
    syncFiles?: boolean;
  },
): Promise<{ parameter: AnalysisParameterItem; syncedFiles: boolean }> {
  if (ctx.role !== "admin") {
    throw new ForbiddenError(
      "Hanya Admin Bersinergi yang dapat menambah parameter analisis kasus.",
    );
  }

  if (CORE_ENUM_GROUPS.has(input.parameterGroup)) {
    throw new AnalysisParameterError(
      "Tingkat risiko dan status respons inti memakai kode baku sistem. Gunakan tombol Edit pada item yang sudah ada untuk mengatur label, status aktif, atau ketentuannya.",
      400,
      "CORE_ENUM_GROUP_LOCKED",
    );
  }

  const normalizedCode = input.code.trim().toUpperCase();
  if (!PARAM_CODE_REGEX.test(normalizedCode)) {
    throw new AnalysisParameterError(
      "Kode parameter harus 2-24 karakter huruf/angka/tanda hubung (mis. NAR-05, TEK-05, NVE-03).",
      400,
      "INVALID_PARAMETER_CODE",
    );
  }

  const labelId = input.labelId.trim();
  const labelEn = (input.labelEn || labelId).trim();
  const criteriaId = input.criteriaId.trim();
  const criteriaEn = (input.criteriaEn || criteriaId).trim();

  if (labelId.length < 2 || criteriaId.length < 6) {
    throw new AnalysisParameterError(
      "Label minimal 2 karakter dan ketentuan kriteria minimal 6 karakter.",
      400,
      "INVALID_PARAMETER_CONTENT",
    );
  }

  const existing = await db
    .select({ id: analysisParameterConfigs.id })
    .from(analysisParameterConfigs)
    .where(
      and(
        eq(analysisParameterConfigs.parameterGroup, input.parameterGroup),
        eq(analysisParameterConfigs.code, normalizedCode),
      ),
    )
    .limit(1);

  if (existing.length > 0) {
    throw new AnalysisParameterError(
      `Kode '${normalizedCode}' pada kelompok '${input.parameterGroup}' sudah terdaftar.`,
      409,
      "DUPLICATE_PARAMETER_CODE",
    );
  }

  const groupRows = await db
    .select({ sortOrder: analysisParameterConfigs.sortOrder })
    .from(analysisParameterConfigs)
    .where(eq(analysisParameterConfigs.parameterGroup, input.parameterGroup));
  const nextOrder =
    input.sortOrder ??
    (groupRows.length > 0
      ? Math.max(...groupRows.map((r) => r.sortOrder)) + 1
      : 1);

  const [created] = await db
    .insert(analysisParameterConfigs)
    .values({
      parameterGroup: input.parameterGroup,
      code: normalizedCode,
      labelId,
      labelEn,
      criteriaId,
      criteriaEn,
      badgeTone: input.badgeTone ?? "neutral",
      sortOrder: Math.max(0, Math.floor(nextOrder)),
      isSystemEnum: false,
      isActive: input.isActive ?? true,
      createdBy: ctx.userId ?? null,
      updatedBy: ctx.userId ?? null,
    })
    .returning();

  await withRlsContext(ctx, async (tx) => {
    await tx.insert(auditLogs).values({
      organizationId: ctx.organizationId,
      userId: ctx.userId,
      action: "analysis_parameter.created",
      entityType: "analysis_parameter",
      entityId: created.id,
      metadata: {
        parameterGroup: created.parameterGroup,
        code: created.code,
        labelId: created.labelId,
        isActive: created.isActive,
      },
    });
  });

  const allItems = await listAnalysisParameters();
  const syncedFiles =
    input.syncFiles === false ? false : await syncAnalysisParametersJsonFile(allItems);
  const hydrated = allItems.find((item) => item.id === created.id) ?? {
    ...created,
    parameterGroup: created.parameterGroup as AnalysisParameterGroup,
    badgeTone: created.badgeTone as AnalysisBadgeTone,
  };

  return { parameter: hydrated, syncedFiles };
}

export async function updateAnalysisParameter(
  ctx: RlsContext,
  paramId: string,
  input: {
    code?: string;
    labelId?: string;
    labelEn?: string;
    criteriaId?: string;
    criteriaEn?: string;
    badgeTone?: AnalysisBadgeTone;
    sortOrder?: number;
    isActive?: boolean;
    syncFiles?: boolean;
  },
): Promise<{ parameter: AnalysisParameterItem; syncedFiles: boolean }> {
  if (ctx.role !== "admin") {
    throw new ForbiddenError(
      "Hanya Admin Bersinergi yang dapat mengubah parameter analisis kasus.",
    );
  }

  const [existing] = await db
    .select()
    .from(analysisParameterConfigs)
    .where(eq(analysisParameterConfigs.id, paramId))
    .limit(1);

  if (!existing) {
    throw new AnalysisParameterError(
      "Parameter analisis kasus tidak ditemukan.",
      404,
      "ANALYSIS_PARAMETER_NOT_FOUND",
    );
  }

  const group = existing.parameterGroup as AnalysisParameterGroup;
  let nextCode = existing.code;

  if (input.code !== undefined) {
    const requestedCode = existing.isSystemEnum
      ? input.code.trim().toLowerCase()
      : input.code.trim().toUpperCase();

    if (existing.isSystemEnum && requestedCode !== existing.code) {
      throw new AnalysisParameterError(
        `Kode enum inti '${existing.code}' tidak dapat diubah. Anda dapat mengubah label, ketentuan kriteria, warna, atau status aktifnya.`,
        400,
        "SYSTEM_ENUM_CODE_LOCKED",
      );
    }

    if (!existing.isSystemEnum) {
      if (!PARAM_CODE_REGEX.test(requestedCode)) {
        throw new AnalysisParameterError(
          "Kode parameter harus 2-24 karakter huruf/angka/tanda hubung.",
          400,
          "INVALID_PARAMETER_CODE",
        );
      }
      if (requestedCode !== existing.code) {
        const clash = await db
          .select({ id: analysisParameterConfigs.id })
          .from(analysisParameterConfigs)
          .where(
            and(
              eq(analysisParameterConfigs.parameterGroup, group),
              eq(analysisParameterConfigs.code, requestedCode),
            ),
          )
          .limit(1);
        if (clash.length > 0) {
          throw new AnalysisParameterError(
            `Kode '${requestedCode}' pada kelompok '${group}' sudah dipakai.`,
            409,
            "DUPLICATE_PARAMETER_CODE",
          );
        }
        nextCode = requestedCode;
      }
    }
  }

  const nextLabelId =
    input.labelId !== undefined ? input.labelId.trim() : existing.labelId;
  const nextLabelEn =
    input.labelEn !== undefined ? input.labelEn.trim() : existing.labelEn;
  const nextCriteriaId =
    input.criteriaId !== undefined
      ? input.criteriaId.trim()
      : existing.criteriaId;
  const nextCriteriaEn =
    input.criteriaEn !== undefined
      ? input.criteriaEn.trim()
      : existing.criteriaEn;

  if (nextLabelId.length < 2 || nextCriteriaId.length < 6) {
    throw new AnalysisParameterError(
      "Label minimal 2 karakter dan ketentuan kriteria minimal 6 karakter.",
      400,
      "INVALID_PARAMETER_CONTENT",
    );
  }

  const nextActive = input.isActive ?? existing.isActive;
  if (CORE_ENUM_GROUPS.has(group) && existing.isActive && !nextActive) {
    const activeInGroup = await db
      .select({ id: analysisParameterConfigs.id })
      .from(analysisParameterConfigs)
      .where(
        and(
          eq(analysisParameterConfigs.parameterGroup, group),
          eq(analysisParameterConfigs.isActive, true),
        ),
      );
    if (activeInGroup.length <= 1 && activeInGroup[0]?.id === existing.id) {
      throw new AnalysisParameterError(
        `Minimal harus ada satu status '${group}' yang aktif.`,
        422,
        "LAST_ACTIVE_ANALYSIS_PARAM",
      );
    }
  }

  const [updated] = await db
    .update(analysisParameterConfigs)
    .set({
      code: nextCode,
      labelId: nextLabelId,
      labelEn: nextLabelEn || nextLabelId,
      criteriaId: nextCriteriaId,
      criteriaEn: nextCriteriaEn || nextCriteriaId,
      badgeTone:
        input.badgeTone ?? (existing.badgeTone as AnalysisBadgeTone),
      sortOrder:
        input.sortOrder !== undefined
          ? Math.max(0, Math.floor(input.sortOrder))
          : existing.sortOrder,
      isActive: nextActive,
      updatedBy: ctx.userId ?? null,
      updatedAt: new Date(),
    })
    .where(eq(analysisParameterConfigs.id, paramId))
    .returning();

  await withRlsContext(ctx, async (tx) => {
    await tx.insert(auditLogs).values({
      organizationId: ctx.organizationId,
      userId: ctx.userId,
      action: "analysis_parameter.updated",
      entityType: "analysis_parameter",
      entityId: updated.id,
      metadata: {
        parameterGroup: updated.parameterGroup,
        code: updated.code,
        labelId: updated.labelId,
        isActive: updated.isActive,
      },
    });
  });

  const allItems = await listAnalysisParameters();
  const syncedFiles =
    input.syncFiles === false ? false : await syncAnalysisParametersJsonFile(allItems);
  const hydrated = allItems.find((item) => item.id === updated.id) ?? {
    ...updated,
    parameterGroup: updated.parameterGroup as AnalysisParameterGroup,
    badgeTone: updated.badgeTone as AnalysisBadgeTone,
  };

  return { parameter: hydrated, syncedFiles };
}

export async function deleteAnalysisParameter(
  ctx: RlsContext,
  paramId: string,
  options?: { syncFiles?: boolean },
): Promise<{ deletedId: string; syncedFiles: boolean }> {
  if (ctx.role !== "admin") {
    throw new ForbiddenError(
      "Hanya Admin Bersinergi yang dapat menghapus parameter analisis kasus.",
    );
  }

  const [existing] = await db
    .select()
    .from(analysisParameterConfigs)
    .where(eq(analysisParameterConfigs.id, paramId))
    .limit(1);

  if (!existing) {
    throw new AnalysisParameterError(
      "Parameter analisis kasus tidak ditemukan.",
      404,
      "ANALYSIS_PARAMETER_NOT_FOUND",
    );
  }

  if (existing.isSystemEnum) {
    throw new AnalysisParameterError(
      `Status inti '${existing.code}' tidak boleh dihapus permanen. Ubah label/ketentuannya atau nonaktifkan jika diperlukan.`,
      422,
      "SYSTEM_ENUM_LOCKED",
    );
  }

  await db
    .delete(analysisParameterConfigs)
    .where(eq(analysisParameterConfigs.id, paramId));

  await withRlsContext(ctx, async (tx) => {
    await tx.insert(auditLogs).values({
      organizationId: ctx.organizationId,
      userId: ctx.userId,
      action: "analysis_parameter.deleted",
      entityType: "analysis_parameter",
      entityId: existing.id,
      metadata: {
        parameterGroup: existing.parameterGroup,
        code: existing.code,
        labelId: existing.labelId,
      },
    });
  });

  const allItems = await listAnalysisParameters();
  const syncedFiles =
    options?.syncFiles === false
      ? false
      : await syncAnalysisParametersJsonFile(allItems);

  return { deletedId: paramId, syncedFiles };
}
