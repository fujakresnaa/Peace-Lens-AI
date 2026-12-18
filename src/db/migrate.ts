import "dotenv/config";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { Pool, type PoolClient } from "pg";

async function connectWithRetry(pool: Pool): Promise<PoolClient> {
  const maxAttempts = Math.max(1, Number(process.env.DB_CONNECT_RETRIES || "10"));
  const delayMs = 2000;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      return await pool.connect();
    } catch (err) {
      if (attempt === maxAttempts) throw err;
      const msg = err instanceof Error ? err.message : String(err);
      console.log(
        `[migrate] Menunggu PostgreSQL siap (${attempt}/${maxAttempts}): ${msg}`,
      );
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw new Error("Gagal terhubung ke PostgreSQL");
}

async function runMigrations() {
  const url = process.env.DATABASE_MIGRATION_URL || process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_MIGRATION_URL atau DATABASE_URL harus diisi");
  }

  const pool = new Pool({ connectionString: url });
  const client = await connectWithRetry(pool);

  try {
    // Pastikan ekstensi pgvector & pgcrypto aktif saat memakai role owner/superuser
    await client.query(`
      CREATE EXTENSION IF NOT EXISTS pgcrypto;
      CREATE EXTENSION IF NOT EXISTS vector;
    `).catch(() => {
      // Abaikan bila ekstensi sudah dipasang oleh admin DB eksternal non-superuser
    });

    await client.query(`
      CREATE TABLE IF NOT EXISTS _peacelens_migrations (
        filename TEXT PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
    `);

    const files = [
      "0000_initial_schema.sql",
      "0001_enable_rls.sql",
      "0002_mel_summary_fn.sql",
      "0003_native_rag_and_style_guide.sql",
      "0004_audit_soft_delete_and_prompt_config.sql",
      "0005_system_core_rules_and_pub_meta.sql",
      "0006_reviewer_assignment.sql",
      "0007_ai_standards_audit_and_analysis_params.sql",
    ];
    for (const filename of files) {
      const existing = await client.query(
        "SELECT 1 FROM _peacelens_migrations WHERE filename = $1",
        [filename],
      );
      if (existing.rowCount && existing.rowCount > 0) {
        console.log(`[migrate] Lewati ${filename} (sudah diterapkan)`);
        continue;
      }

      const fullPath = path.join(process.cwd(), "drizzle", filename);
      const sqlContent = await readFile(fullPath, "utf8");

      await client.query("BEGIN");
      try {
        await client.query(sqlContent);
        await client.query(
          "INSERT INTO _peacelens_migrations (filename) VALUES ($1)",
          [filename],
        );
        await client.query("COMMIT");
        console.log(`[migrate] Berhasil menerapkan ${filename}`);
      } catch (err) {
        await client.query("ROLLBACK");
        throw err;
      }
    }

    await ensureAppRoleGrants(client);
  } finally {
    client.release();
    await pool.end();
  }
}

async function ensureAppRoleGrants(client: PoolClient) {
  const appUser = (process.env.APP_DB_USER || "peacelens_app").trim();
  if (!appUser) return;

  const roleRes = await client.query<{ rolname: string }>(
    "SELECT rolname FROM pg_roles WHERE rolname = $1 LIMIT 1",
    [appUser],
  );
  const roleName = roleRes.rows[0]?.rolname;
  if (!roleName) return;

  const quotedRole = `"${roleName.replace(/"/g, '""')}"`;
  await client.query(`
    GRANT USAGE ON SCHEMA public TO ${quotedRole};
    GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO ${quotedRole};
    GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO ${quotedRole};
    ALTER DEFAULT PRIVILEGES IN SCHEMA public
      GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO ${quotedRole};
    ALTER DEFAULT PRIVILEGES IN SCHEMA public
      GRANT USAGE, SELECT ON SEQUENCES TO ${quotedRole};
  `);
}

runMigrations().catch((err) => {
  console.error("[migrate] Gagal:", err);
  process.exit(1);
});
