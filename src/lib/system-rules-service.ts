import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { asc, eq } from "drizzle-orm";
import { db, withRlsContext, type RlsContext } from "@/db";
import { auditLogs, systemCoreRules } from "@/db/schema";
import { resolveUserNamesMap } from "./ai-standards-audit";
import { ForbiddenError } from "./session";

export class SystemCoreRuleError extends Error {
  readonly statusCode: number;
  readonly errorCode: string;

  constructor(message: string, statusCode: number, errorCode: string) {
    super(message);
    this.statusCode = statusCode;
    this.errorCode = errorCode;
  }
}

export interface SystemCoreRuleItem {
  id: string;
  code: string;
  domainId: string;
  domainEn: string;
  ruleId: string;
  ruleEn: string;
  sortOrder: number;
  isActive: boolean;
  createdBy?: string | null;
  createdByName?: string;
  createdAt?: string | Date;
  updatedBy?: string | null;
  updatedByName?: string;
  updatedAt?: string | Date;
}

async function enrichSystemRuleRows(
  rows: Array<typeof systemCoreRules.$inferSelect>,
): Promise<SystemCoreRuleItem[]> {
  const userMap = await resolveUserNamesMap(
    db,
    rows.flatMap((row) => [row.createdBy, row.updatedBy]),
  );
  return rows.map((row) => ({
    ...row,
    createdByName: row.createdBy ? userMap.get(row.createdBy) : undefined,
    updatedByName: row.updatedBy ? userMap.get(row.updatedBy) : undefined,
  }));
}

const RULE_CODE_REGEX = /^[A-Z]{2,5}-\d{2,3}$/;

export async function readCoreRulesFallbackFile(
  baseDir = process.cwd(),
): Promise<SystemCoreRuleItem[]> {
  try {
    const filePath = path.join(
      baseDir,
      "ai",
      "style-guide",
      "system-core-rules.json",
    );
    const raw = await readFile(filePath, "utf8");
    const parsed = JSON.parse(raw) as Array<{
      code: string;
      domainId: string;
      domainEn: string;
      ruleId: string;
      ruleEn: string;
      sortOrder?: number;
      isActive?: boolean;
    }>;
    return parsed.map((item, idx) => ({
      id: `file-${item.code}`,
      code: item.code,
      domainId: item.domainId,
      domainEn: item.domainEn,
      ruleId: item.ruleId,
      ruleEn: item.ruleEn,
      sortOrder: item.sortOrder ?? idx + 1,
      isActive: item.isActive ?? true,
    }));
  } catch {
    return [];
  }
}

async function syncCoreRulesJsonFile(
  rules: SystemCoreRuleItem[],
  baseDir = process.cwd(),
): Promise<boolean> {
  try {
    const filePath = path.join(
      baseDir,
      "ai",
      "style-guide",
      "system-core-rules.json",
    );
    const payload = [...rules]
      .sort((a, b) => a.sortOrder - b.sortOrder || a.code.localeCompare(b.code))
      .map((r) => ({
        code: r.code,
        domainId: r.domainId,
        domainEn: r.domainEn,
        ruleId: r.ruleId,
        ruleEn: r.ruleEn,
        sortOrder: r.sortOrder,
        isActive: r.isActive,
      }));
    await writeFile(filePath, JSON.stringify(payload, null, 2) + "\n", "utf8");
    return true;
  } catch {
    return false;
  }
}

export async function listSystemCoreRules(options?: {
  activeOnly?: boolean;
}): Promise<SystemCoreRuleItem[]> {
  try {
    const rows = options?.activeOnly
      ? await db
          .select()
          .from(systemCoreRules)
          .where(eq(systemCoreRules.isActive, true))
          .orderBy(asc(systemCoreRules.sortOrder), asc(systemCoreRules.code))
      : await db
          .select()
          .from(systemCoreRules)
          .orderBy(asc(systemCoreRules.sortOrder), asc(systemCoreRules.code));

    if (rows.length > 0) {
      return enrichSystemRuleRows(rows);
    }
  } catch {
    // Fallback ke file konfigurasi repo bila database belum siap (mis. unit test terisolasi)
  }

  const fromFile = await readCoreRulesFallbackFile();
  return options?.activeOnly ? fromFile.filter((r) => r.isActive) : fromFile;
}

export function formatCoreRulesForPrompt(rules: SystemCoreRuleItem[]): string {
  const active = rules
    .filter((r) => r.isActive)
    .sort((a, b) => a.sortOrder - b.sortOrder || a.code.localeCompare(b.code));
  if (active.length === 0) return "";
  return [
    "ATURAN SISTEM INTI AI (WAJIB DIPATUHI):",
    ...active.map((r) => `- [${r.code}] ${r.domainId}: ${r.ruleId}`),
  ].join("\n");
}

export async function createSystemCoreRule(
  ctx: RlsContext,
  input: {
    code: string;
    domainId: string;
    domainEn?: string;
    ruleId: string;
    ruleEn?: string;
    sortOrder?: number;
    isActive?: boolean;
    syncFiles?: boolean;
  },
): Promise<{ rule: SystemCoreRuleItem; syncedFiles: boolean }> {
  if (ctx.role !== "admin") {
    throw new ForbiddenError(
      "Hanya Admin Bersinergi yang dapat menambah Aturan Sistem Inti AI.",
    );
  }

  const code = input.code.trim().toUpperCase();
  if (!RULE_CODE_REGEX.test(code)) {
    throw new SystemCoreRuleError(
      "Kode aturan harus berformat huruf besar dan angka, misalnya PRN-06.",
      400,
      "INVALID_RULE_CODE",
    );
  }

  const domainId = input.domainId.trim();
  const domainEn = (input.domainEn || domainId).trim();
  const ruleId = input.ruleId.trim();
  const ruleEn = (input.ruleEn || ruleId).trim();
  if (domainId.length < 3 || ruleId.length < 10) {
    throw new SystemCoreRuleError(
      "Kategori minimal 3 karakter dan isi aturan minimal 10 karakter.",
      400,
      "INVALID_RULE_CONTENT",
    );
  }

  const existing = await db
    .select({ id: systemCoreRules.id })
    .from(systemCoreRules)
    .where(eq(systemCoreRules.code, code))
    .limit(1);
  if (existing.length > 0) {
    throw new SystemCoreRuleError(
      `Kode aturan '${code}' sudah terdaftar.`,
      409,
      "DUPLICATE_RULE_CODE",
    );
  }

  const allExisting = await db
    .select({ sortOrder: systemCoreRules.sortOrder })
    .from(systemCoreRules);
  const nextOrder =
    input.sortOrder ??
    (allExisting.length > 0
      ? Math.max(...allExisting.map((r) => r.sortOrder)) + 1
      : 1);

  const [created] = await db
    .insert(systemCoreRules)
    .values({
      code,
      domainId,
      domainEn,
      ruleId,
      ruleEn,
      sortOrder: Math.max(0, Math.floor(nextOrder)),
      isActive: input.isActive ?? true,
      createdBy: ctx.userId ?? null,
      updatedBy: ctx.userId ?? null,
    })
    .returning();

  await withRlsContext(ctx, async (tx) => {
    await tx.insert(auditLogs).values({
      organizationId: ctx.organizationId,
      userId: ctx.userId,
      action: "system_core_rule.created",
      entityType: "system_core_rule",
      entityId: created.id,
      metadata: {
        code: created.code,
        domainId: created.domainId,
        isActive: created.isActive,
      },
    });
  });

  const [enrichedCreated] = await enrichSystemRuleRows([created]);
  const allRules = await listSystemCoreRules();
  const syncedFiles =
    input.syncFiles === false ? false : await syncCoreRulesJsonFile(allRules);

  return { rule: enrichedCreated, syncedFiles };
}

export async function updateSystemCoreRule(
  ctx: RlsContext,
  ruleUuid: string,
  input: {
    code?: string;
    domainId?: string;
    domainEn?: string;
    ruleId?: string;
    ruleEn?: string;
    sortOrder?: number;
    isActive?: boolean;
    syncFiles?: boolean;
  },
): Promise<{ rule: SystemCoreRuleItem; syncedFiles: boolean }> {
  if (ctx.role !== "admin") {
    throw new ForbiddenError(
      "Hanya Admin Bersinergi yang dapat mengubah Aturan Sistem Inti AI.",
    );
  }

  const [existing] = await db
    .select()
    .from(systemCoreRules)
    .where(eq(systemCoreRules.id, ruleUuid))
    .limit(1);
  if (!existing) {
    throw new SystemCoreRuleError(
      "Aturan sistem inti tidak ditemukan.",
      404,
      "SYSTEM_RULE_NOT_FOUND",
    );
  }

  const nextCode = input.code ? input.code.trim().toUpperCase() : existing.code;
  if (!RULE_CODE_REGEX.test(nextCode)) {
    throw new SystemCoreRuleError(
      "Kode aturan harus berformat huruf besar dan angka, misalnya PRN-01.",
      400,
      "INVALID_RULE_CODE",
    );
  }

  if (nextCode !== existing.code) {
    const clash = await db
      .select({ id: systemCoreRules.id })
      .from(systemCoreRules)
      .where(eq(systemCoreRules.code, nextCode))
      .limit(1);
    if (clash.length > 0) {
      throw new SystemCoreRuleError(
        `Kode aturan '${nextCode}' sudah dipakai aturan lain.`,
        409,
        "DUPLICATE_RULE_CODE",
      );
    }
  }

  const nextDomainId =
    input.domainId !== undefined ? input.domainId.trim() : existing.domainId;
  const nextDomainEn =
    input.domainEn !== undefined ? input.domainEn.trim() : existing.domainEn;
  const nextRuleId =
    input.ruleId !== undefined ? input.ruleId.trim() : existing.ruleId;
  const nextRuleEn =
    input.ruleEn !== undefined ? input.ruleEn.trim() : existing.ruleEn;

  if (nextDomainId.length < 3 || nextRuleId.length < 10) {
    throw new SystemCoreRuleError(
      "Kategori minimal 3 karakter dan isi aturan minimal 10 karakter.",
      400,
      "INVALID_RULE_CONTENT",
    );
  }

  const [updated] = await db
    .update(systemCoreRules)
    .set({
      code: nextCode,
      domainId: nextDomainId,
      domainEn: nextDomainEn || nextDomainId,
      ruleId: nextRuleId,
      ruleEn: nextRuleEn || nextRuleId,
      sortOrder:
        input.sortOrder !== undefined
          ? Math.max(0, Math.floor(input.sortOrder))
          : existing.sortOrder,
      isActive: input.isActive ?? existing.isActive,
      updatedBy: ctx.userId ?? null,
      updatedAt: new Date(),
    })
    .where(eq(systemCoreRules.id, ruleUuid))
    .returning();

  await withRlsContext(ctx, async (tx) => {
    await tx.insert(auditLogs).values({
      organizationId: ctx.organizationId,
      userId: ctx.userId,
      action: "system_core_rule.updated",
      entityType: "system_core_rule",
      entityId: updated.id,
      metadata: {
        code: updated.code,
        domainId: updated.domainId,
        isActive: updated.isActive,
      },
    });
  });

  const [enrichedUpdated] = await enrichSystemRuleRows([updated]);
  const allRules = await listSystemCoreRules();
  const syncedFiles =
    input.syncFiles === false ? false : await syncCoreRulesJsonFile(allRules);

  return { rule: enrichedUpdated, syncedFiles };
}

export async function deleteSystemCoreRule(
  ctx: RlsContext,
  ruleUuid: string,
  options?: { syncFiles?: boolean },
): Promise<{ deletedId: string; syncedFiles: boolean }> {
  if (ctx.role !== "admin") {
    throw new ForbiddenError(
      "Hanya Admin Bersinergi yang dapat menghapus Aturan Sistem Inti AI.",
    );
  }

  const [existing] = await db
    .select()
    .from(systemCoreRules)
    .where(eq(systemCoreRules.id, ruleUuid))
    .limit(1);
  if (!existing) {
    throw new SystemCoreRuleError(
      "Aturan sistem inti tidak ditemukan.",
      404,
      "SYSTEM_RULE_NOT_FOUND",
    );
  }

  const activeRules = await db
    .select({ id: systemCoreRules.id })
    .from(systemCoreRules)
    .where(eq(systemCoreRules.isActive, true));
  if (existing.isActive && activeRules.length <= 1) {
    throw new SystemCoreRuleError(
      "Minimal harus terdapat satu aturan sistem inti AI yang aktif.",
      422,
      "LAST_ACTIVE_SYSTEM_RULE",
    );
  }

  await db.delete(systemCoreRules).where(eq(systemCoreRules.id, ruleUuid));

  await withRlsContext(ctx, async (tx) => {
    await tx.insert(auditLogs).values({
      organizationId: ctx.organizationId,
      userId: ctx.userId,
      action: "system_core_rule.deleted",
      entityType: "system_core_rule",
      entityId: existing.id,
      metadata: { code: existing.code, domainId: existing.domainId },
    });
  });

  const allRules = await listSystemCoreRules();
  const syncedFiles =
    options?.syncFiles === false ? false : await syncCoreRulesJsonFile(allRules);

  return { deletedId: ruleUuid, syncedFiles };
}
