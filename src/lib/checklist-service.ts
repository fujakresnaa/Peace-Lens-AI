import { writeFile } from "node:fs/promises";
import path from "node:path";
import { and, asc, eq } from "drizzle-orm";
import { withRlsContext, type RlsContext } from "@/db";
import { auditLogs, checklistResults, checklistTemplates } from "@/db/schema";
import { resolveUserNamesMap } from "./ai-standards-audit";
import { ForbiddenError } from "./session";

export class ChecklistTemplateError extends Error {
  readonly statusCode: number;
  readonly errorCode: string;

  constructor(message: string, statusCode: number, errorCode: string) {
    super(message);
    this.statusCode = statusCode;
    this.errorCode = errorCode;
  }
}

export type ChecklistCategory = "akurasi" | "etika" | "gedsi" | "privasi";

export interface ChecklistTemplateItem {
  id: string;
  code: string;
  category: ChecklistCategory;
  title: string;
  description: string;
  sortOrder: number;
  isRequired: boolean;
  isActive: boolean;
  createdBy?: string | null;
  createdByName?: string;
  createdAt?: string | Date;
  updatedBy?: string | null;
  updatedByName?: string;
  updatedAt?: string | Date;
}

const CODE_REGEX = /^[A-Z]{2,5}-\d{2,3}$/;

async function syncChecklistExportFiles(
  items: ChecklistTemplateItem[],
  baseDir = process.cwd(),
): Promise<boolean> {
  try {
    const jsonPath = path.join(baseDir, "ai", "checklists", "default-checklist.json");
    const txtPath = path.join(baseDir, "ai", "checklists", "checklist-peacelens.txt");

    const activeSorted = items
      .filter((t) => t.isActive)
      .sort((a, b) => a.sortOrder - b.sortOrder || a.code.localeCompare(b.code));

    const jsonPayload = activeSorted.map((t) => ({
      code: t.code,
      category: t.category,
      title: t.title,
      description: t.description,
      sortOrder: t.sortOrder,
      isRequired: t.isRequired,
    }));

    const catHeadings: Array<{ key: ChecklistCategory; heading: string }> = [
      { key: "akurasi", heading: "1. AKURASI" },
      { key: "etika", heading: "2. ETIKA & GAYA BAHASA BERSAMA" },
      {
        key: "gedsi",
        heading: "3. GEDSI (Kesetaraan Gender, Disabilitas, dan Inklusi Sosial)",
      },
      { key: "privasi", heading: "4. PRIVASI" },
    ];

    const txtLines: string[] = [
      "CHECKLIST KELAYAKAN COUNTER-NARRATIVE — PEACE LENS AI (CIREBON)",
      "=================================================================",
      "Prinsip Wajib:",
      "- AI hanya memberikan catatan awal per butir (termasuk kesesuaian dengan Standar & Aturan AI).",
      "- Centang lulus/tidak hanya boleh dilakukan oleh manusia (Editor/Reviewer).",
      '- Draf tidak dapat ditandai "Siap Terbit", diekspor sebagai final, atau dicatat publikasinya sebelum seluruh butir wajib di bawah dicentang manusia.',
      "",
    ];

    for (const group of catHeadings) {
      const groupItems = activeSorted.filter((i) => i.category === group.key);
      if (groupItems.length === 0) continue;
      txtLines.push(group.heading);
      txtLines.push("-".repeat(group.heading.length));
      for (const item of groupItems) {
        txtLines.push(
          `[${item.code}] ${item.title}${item.isRequired ? "" : " (Opsional)"}`,
        );
        txtLines.push(`  ${item.description}`);
        txtLines.push("");
      }
    }

    await writeFile(jsonPath, JSON.stringify(jsonPayload, null, 2) + "\n", "utf8");
    await writeFile(txtPath, txtLines.join("\n").trimEnd() + "\n", "utf8");
    return true;
  } catch {
    return false;
  }
}

async function enrichChecklistRows(
  executor: Parameters<typeof resolveUserNamesMap>[0],
  rows: Array<typeof checklistTemplates.$inferSelect>,
): Promise<ChecklistTemplateItem[]> {
  const userMap = await resolveUserNamesMap(
    executor,
    rows.flatMap((row) => [row.createdBy, row.updatedBy]),
  );
  return rows.map((row) => ({
    ...row,
    createdByName: row.createdBy ? userMap.get(row.createdBy) : undefined,
    updatedByName: row.updatedBy ? userMap.get(row.updatedBy) : undefined,
  }));
}

export async function listChecklistTemplates(
  ctx: RlsContext,
  options?: { activeOnly?: boolean },
): Promise<ChecklistTemplateItem[]> {
  return withRlsContext(ctx, async (tx) => {
    const query = tx
      .select()
      .from(checklistTemplates)
      .orderBy(asc(checklistTemplates.sortOrder), asc(checklistTemplates.code));

    const rows = options?.activeOnly
      ? await tx
          .select()
          .from(checklistTemplates)
          .where(eq(checklistTemplates.isActive, true))
          .orderBy(asc(checklistTemplates.sortOrder), asc(checklistTemplates.code))
      : await query;

    return enrichChecklistRows(tx, rows);
  });
}

export async function createChecklistTemplate(
  ctx: RlsContext,
  input: {
    code: string;
    category: ChecklistCategory;
    title: string;
    description: string;
    sortOrder?: number;
    isRequired?: boolean;
    isActive?: boolean;
    syncFiles?: boolean;
  },
): Promise<{ template: ChecklistTemplateItem; syncedFiles: boolean }> {
  if (ctx.role !== "admin") {
    throw new ForbiddenError(
      "Hanya Admin Bersinergi yang dapat menambah butir checklist koalisi.",
    );
  }

  const normalizedCode = input.code.trim().toUpperCase();
  if (!CODE_REGEX.test(normalizedCode)) {
    throw new ChecklistTemplateError(
      "Kode checklist harus berformat huruf besar dan angka, misalnya AKR-04 atau ETK-04.",
      400,
      "INVALID_CHECKLIST_CODE",
    );
  }

  const title = input.title.trim();
  const description = input.description.trim();
  if (title.length < 4 || description.length < 10) {
    throw new ChecklistTemplateError(
      "Judul minimal 4 karakter dan deskripsi minimal 10 karakter.",
      400,
      "INVALID_CHECKLIST_TEXT",
    );
  }

  const { created, allItems } = await withRlsContext(ctx, async (tx) => {
    const existingByCode = await tx
      .select({ id: checklistTemplates.id })
      .from(checklistTemplates)
      .where(eq(checklistTemplates.code, normalizedCode))
      .limit(1);

    if (existingByCode.length > 0) {
      throw new ChecklistTemplateError(
        `Kode checklist '${normalizedCode}' sudah terdaftar. Gunakan kode lain.`,
        409,
        "DUPLICATE_CHECKLIST_CODE",
      );
    }

    const currentRows = await tx
      .select({ sortOrder: checklistTemplates.sortOrder })
      .from(checklistTemplates)
      .orderBy(asc(checklistTemplates.sortOrder));
    const nextOrder =
      input.sortOrder ??
      (currentRows.length > 0
        ? Math.max(...currentRows.map((r) => r.sortOrder)) + 1
        : 1);

    const [inserted] = await tx
      .insert(checklistTemplates)
      .values({
        code: normalizedCode,
        category: input.category,
        title,
        description,
        sortOrder: Math.max(0, Math.floor(nextOrder)),
        isRequired: input.isRequired ?? true,
        isActive: input.isActive ?? true,
        createdBy: ctx.userId ?? null,
        updatedBy: ctx.userId ?? null,
      })
      .returning();

    await tx.insert(auditLogs).values({
      organizationId: ctx.organizationId,
      userId: ctx.userId,
      action: "checklist_template.created",
      entityType: "checklist_template",
      entityId: inserted.id,
      metadata: {
        code: inserted.code,
        title: inserted.title,
        category: inserted.category,
        isRequired: inserted.isRequired,
      },
    });

    const [enrichedInserted] = await enrichChecklistRows(tx, [inserted]);
    const refreshed = await tx
      .select()
      .from(checklistTemplates)
      .orderBy(asc(checklistTemplates.sortOrder), asc(checklistTemplates.code));

    return { created: enrichedInserted, allItems: refreshed };
  });

  const syncedFiles =
    input.syncFiles === false ? false : await syncChecklistExportFiles(allItems);

  return { template: created, syncedFiles };
}

export async function updateChecklistTemplate(
  ctx: RlsContext,
  templateId: string,
  input: {
    code?: string;
    category?: ChecklistCategory;
    title?: string;
    description?: string;
    sortOrder?: number;
    isRequired?: boolean;
    isActive?: boolean;
    syncFiles?: boolean;
  },
): Promise<{ template: ChecklistTemplateItem; syncedFiles: boolean }> {
  if (ctx.role !== "admin") {
    throw new ForbiddenError(
      "Hanya Admin Bersinergi yang dapat mengubah butir checklist koalisi.",
    );
  }

  const { updated, allItems } = await withRlsContext(ctx, async (tx) => {
    const [existing] = await tx
      .select()
      .from(checklistTemplates)
      .where(eq(checklistTemplates.id, templateId))
      .limit(1);

    if (!existing) {
      throw new ChecklistTemplateError(
        "Butir checklist tidak ditemukan.",
        404,
        "CHECKLIST_TEMPLATE_NOT_FOUND",
      );
    }

    const nextCode = input.code
      ? input.code.trim().toUpperCase()
      : existing.code;
    if (!CODE_REGEX.test(nextCode)) {
      throw new ChecklistTemplateError(
        "Kode checklist harus berformat huruf besar dan angka, misalnya AKR-01.",
        400,
        "INVALID_CHECKLIST_CODE",
      );
    }

    if (nextCode !== existing.code) {
      const clash = await tx
        .select({ id: checklistTemplates.id })
        .from(checklistTemplates)
        .where(eq(checklistTemplates.code, nextCode))
        .limit(1);
      if (clash.length > 0) {
        throw new ChecklistTemplateError(
          `Kode checklist '${nextCode}' sudah dipakai butir lain.`,
          409,
          "DUPLICATE_CHECKLIST_CODE",
        );
      }
    }

    const nextTitle =
      input.title !== undefined ? input.title.trim() : existing.title;
    const nextDescription =
      input.description !== undefined
        ? input.description.trim()
        : existing.description;
    if (nextTitle.length < 4 || nextDescription.length < 10) {
      throw new ChecklistTemplateError(
        "Judul minimal 4 karakter dan deskripsi minimal 10 karakter.",
        400,
        "INVALID_CHECKLIST_TEXT",
      );
    }

    const nextRequired = input.isRequired ?? existing.isRequired;
    const nextActive = input.isActive ?? existing.isActive;

    // Wajib sisakan minimal 1 butir checklist aktif & wajib agar trigger DB tetap valid
    if (existing.isActive && existing.isRequired && (!nextActive || !nextRequired)) {
      const activeRequired = await tx
        .select({ id: checklistTemplates.id })
        .from(checklistTemplates)
        .where(
          and(
            eq(checklistTemplates.isActive, true),
            eq(checklistTemplates.isRequired, true),
          ),
        );
      if (activeRequired.length <= 1 && activeRequired[0]?.id === existing.id) {
        throw new ChecklistTemplateError(
          "Minimal harus ada satu butir checklist aktif yang bersifat wajib sebelum terbit.",
          422,
          "LAST_REQUIRED_CHECKLIST",
        );
      }
    }

    const [saved] = await tx
      .update(checklistTemplates)
      .set({
        code: nextCode,
        category: input.category ?? existing.category,
        title: nextTitle,
        description: nextDescription,
        sortOrder:
          input.sortOrder !== undefined
            ? Math.max(0, Math.floor(input.sortOrder))
            : existing.sortOrder,
        isRequired: nextRequired,
        isActive: nextActive,
        updatedBy: ctx.userId ?? null,
        updatedAt: new Date(),
      })
      .where(eq(checklistTemplates.id, templateId))
      .returning();

    await tx.insert(auditLogs).values({
      organizationId: ctx.organizationId,
      userId: ctx.userId,
      action: "checklist_template.updated",
      entityType: "checklist_template",
      entityId: saved.id,
      metadata: {
        code: saved.code,
        title: saved.title,
        category: saved.category,
        isRequired: saved.isRequired,
        isActive: saved.isActive,
      },
    });

    const [enrichedSaved] = await enrichChecklistRows(tx, [saved]);
    const refreshed = await tx
      .select()
      .from(checklistTemplates)
      .orderBy(asc(checklistTemplates.sortOrder), asc(checklistTemplates.code));

    return { updated: enrichedSaved, allItems: refreshed };
  });

  const syncedFiles =
    input.syncFiles === false ? false : await syncChecklistExportFiles(allItems);

  return { template: updated, syncedFiles };
}

export async function deleteChecklistTemplate(
  ctx: RlsContext,
  templateId: string,
  options?: { syncFiles?: boolean },
): Promise<{ deletedId: string; syncedFiles: boolean }> {
  if (ctx.role !== "admin") {
    throw new ForbiddenError(
      "Hanya Admin Bersinergi yang dapat menghapus butir checklist koalisi.",
    );
  }

  const allItems = await withRlsContext(ctx, async (tx) => {
    const [existing] = await tx
      .select()
      .from(checklistTemplates)
      .where(eq(checklistTemplates.id, templateId))
      .limit(1);

    if (!existing) {
      throw new ChecklistTemplateError(
        "Butir checklist tidak ditemukan.",
        404,
        "CHECKLIST_TEMPLATE_NOT_FOUND",
      );
    }

    if (existing.isActive && existing.isRequired) {
      const activeRequired = await tx
        .select({ id: checklistTemplates.id })
        .from(checklistTemplates)
        .where(
          and(
            eq(checklistTemplates.isActive, true),
            eq(checklistTemplates.isRequired, true),
          ),
        );
      if (activeRequired.length <= 1 && activeRequired[0]?.id === existing.id) {
        throw new ChecklistTemplateError(
          "Tidak bisa menghapus satu-satunya butir checklist aktif wajib.",
          422,
          "LAST_REQUIRED_CHECKLIST",
        );
      }
    }

    const usedRows = await tx
      .select({ id: checklistResults.id })
      .from(checklistResults)
      .where(eq(checklistResults.templateId, templateId))
      .limit(1);

    if (usedRows.length > 0) {
      throw new ChecklistTemplateError(
        `Butir '${existing.code}' sudah dipakai pada riwayat pemeriksaan kasus. Nonaktifkan saja status aktifnya agar jejak audit kasus terdahulu tetap utuh.`,
        409,
        "CHECKLIST_TEMPLATE_IN_USE",
      );
    }

    await tx
      .delete(checklistTemplates)
      .where(eq(checklistTemplates.id, templateId));

    await tx.insert(auditLogs).values({
      organizationId: ctx.organizationId,
      userId: ctx.userId,
      action: "checklist_template.deleted",
      entityType: "checklist_template",
      entityId: existing.id,
      metadata: {
        code: existing.code,
        title: existing.title,
        category: existing.category,
      },
    });

    return tx
      .select()
      .from(checklistTemplates)
      .orderBy(asc(checklistTemplates.sortOrder), asc(checklistTemplates.code));
  });

  const syncedFiles =
    options?.syncFiles === false
      ? false
      : await syncChecklistExportFiles(allItems);

  return { deletedId: templateId, syncedFiles };
}
