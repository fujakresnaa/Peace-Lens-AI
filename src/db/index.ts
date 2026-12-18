import { sql } from "drizzle-orm";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

declare global {
  var __peacelensPool: Pool | undefined;
  var __peacelensDb: NodePgDatabase<typeof schema> | undefined;
}

function getConnectionString(): string {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_URL belum dikonfigurasi");
  }
  return url;
}

export function getPool(): Pool {
  if (!globalThis.__peacelensPool) {
    globalThis.__peacelensPool = new Pool({
      connectionString: getConnectionString(),
      max: 15,
    });
  }
  return globalThis.__peacelensPool;
}

export function getDb(): NodePgDatabase<typeof schema> {
  if (!globalThis.__peacelensDb) {
    globalThis.__peacelensDb = drizzle(getPool(), { schema });
  }
  return globalThis.__peacelensDb;
}

// Proxy lazy agar impor modul saat `next build` tidak langsung melempar error
// ketika DATABASE_URL belum di-inject pada tahap build image Docker.
export const db: NodePgDatabase<typeof schema> = new Proxy(
  {} as NodePgDatabase<typeof schema>,
  {
    get(_target, prop, receiver) {
      const instance = getDb();
      const value = Reflect.get(instance, prop, receiver);
      return typeof value === "function" ? value.bind(instance) : value;
    },
  },
);

export interface RlsContext {
  organizationId: string;
  userId?: string;
  role?: string;
}

/**
 * Menjalankan operasi database dalam satu transaksi PostgreSQL dengan SET LOCAL
 * untuk app.current_org_id, app.current_user_id, dan app.current_user_role.
 * Aplikasi terhubung sebagai role non-owner sehingga RLS selalu aktif.
 */
export async function withRlsContext<T>(
  ctx: RlsContext,
  callback: (tx: Parameters<Parameters<typeof db.transaction>[0]>[0]) => Promise<T>,
): Promise<T> {
  if (!ctx.organizationId) {
    throw new Error("organizationId wajib diset untuk transaksi RLS");
  }

  return getDb().transaction(async (tx) => {
    await tx.execute(
      sql`SELECT
        set_config('app.current_org_id', ${ctx.organizationId}, true),
        set_config('app.current_user_id', ${ctx.userId ?? ""}, true),
        set_config('app.current_user_role', ${ctx.role ?? ""}, true)`,
    );
    return callback(tx);
  });
}
