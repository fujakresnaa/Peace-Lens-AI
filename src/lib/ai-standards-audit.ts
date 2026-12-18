import { desc, eq, inArray } from "drizzle-orm";
import { db, withRlsContext, type RlsContext } from "@/db";
import { auditLogs, organizations, users } from "@/db/schema";

export const AI_STANDARD_AUDIT_ENTITY_TYPES = [
  "style_guide",
  "checklist_template",
  "system_core_rule",
  "analysis_parameter",
] as const;

export type AiStandardAuditEntityType =
  (typeof AI_STANDARD_AUDIT_ENTITY_TYPES)[number];

export interface AiStandardAuditLogRow {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  actorId: string | null;
  actorName: string;
  actorRole: string | null;
  organizationName: string;
  metadata: Record<string, unknown>;
  createdAt: string;
}

type SelectableDb = Pick<typeof db, "select">;

/**
 * Menyelesaikan ID user menjadi peta nama tampil agar tabel standar AI dapat
 * menampilkan pembuat dan pembaru secara konsisten tanpa duplikasi query.
 */
export async function resolveUserNamesMap(
  executor: SelectableDb,
  ids: Array<string | null | undefined>,
): Promise<Map<string, string>> {
  const uniqueIds = Array.from(
    new Set(ids.filter((id): id is string => Boolean(id && id.trim()))),
  );
  const map = new Map<string, string>();
  if (uniqueIds.length === 0) return map;

  try {
    const rows = await executor
      .select({ id: users.id, name: users.name })
      .from(users)
      .where(inArray(users.id, uniqueIds));
    for (const row of rows) {
      map.set(row.id, row.name);
    }
  } catch {
    // Abaikan bila dijalankan di test unit terisolasi tanpa koneksi DB
  }
  return map;
}

export async function listAiStandardsAuditLogs(
  ctx: RlsContext,
  limit = 120,
): Promise<AiStandardAuditLogRow[]> {
  return withRlsContext(ctx, async (tx) => {
    const rows = await tx
      .select({
        id: auditLogs.id,
        action: auditLogs.action,
        entityType: auditLogs.entityType,
        entityId: auditLogs.entityId,
        actorId: auditLogs.userId,
        actorName: users.name,
        actorRole: users.role,
        organizationName: organizations.name,
        metadata: auditLogs.metadata,
        createdAt: auditLogs.createdAt,
      })
      .from(auditLogs)
      .leftJoin(users, eq(auditLogs.userId, users.id))
      .leftJoin(organizations, eq(auditLogs.organizationId, organizations.id))
      .where(inArray(auditLogs.entityType, [...AI_STANDARD_AUDIT_ENTITY_TYPES]))
      .orderBy(desc(auditLogs.createdAt))
      .limit(Math.min(300, Math.max(10, limit)));

    return rows.map((row) => ({
      id: row.id,
      action: row.action,
      entityType: row.entityType,
      entityId: row.entityId,
      actorId: row.actorId,
      actorName: row.actorName || "Admin Sistem",
      actorRole: row.actorRole ?? null,
      organizationName: row.organizationName || "Koalisi",
      metadata:
        row.metadata && typeof row.metadata === "object"
          ? row.metadata
          : {},
      createdAt:
        row.createdAt instanceof Date
          ? row.createdAt.toISOString()
          : String(row.createdAt ?? ""),
    }));
  });
}
