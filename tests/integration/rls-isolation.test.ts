import "dotenv/config";
import { eq } from "drizzle-orm";
import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db, withRlsContext } from "@/db";
import { cases, organizations, users } from "@/db/schema";
import { createRedactedCase, listCasesForOrg } from "@/lib/case-service";

const hasDb = Boolean(process.env.DATABASE_URL);

describe.skipIf(!hasDb)("PostgreSQL Row Level Security (RLS) per LSM", () => {
  let orgPelitaId: string;
  let orgSuaraId: string;
  let userPelitaId: string;
  let userSuaraId: string;
  let createdCaseId: string;

  beforeAll(async () => {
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

    if (!pelita || !suara) {
      throw new Error("Jalankan db:migrate dan db:seed sebelum integration test.");
    }

    orgPelitaId = pelita.id;
    orgSuaraId = suara.id;

    const [uPelita] = await db
      .select()
      .from(users)
      .where(eq(users.organizationId, orgPelitaId))
      .limit(1);
    const [uSuara] = await db
      .select()
      .from(users)
      .where(eq(users.organizationId, orgSuaraId))
      .limit(1);

    userPelitaId = uPelita.id;
    userSuaraId = uSuara.id;

    const created = await createRedactedCase(
      { organizationId: orgPelitaId, userId: userPelitaId, role: "editor" },
      {
        title: "Uji Isolasi RLS Pelita",
        sourcePlatform: "instagram",
        rawText: "Konten uji isolasi antar LSM Cirebon.",
      },
    );
    createdCaseId = created.id;
  });

  afterAll(async () => {
    if (createdCaseId) {
      await withRlsContext(
        { organizationId: orgPelitaId, userId: userPelitaId, role: "editor" },
        async (tx) => {
          await tx.delete(cases).where(eq(cases.id, createdCaseId));
        },
      );
    }
  });

  it("memastikan role runtime aplikasi bukan superuser dan tidak bypass RLS", async () => {
    const pool = new Pool({ connectionString: process.env.DATABASE_URL });
    try {
      const res = await pool.query(
        "SELECT rolname, rolsuper, rolbypassrls FROM pg_roles WHERE rolname = current_user",
      );
      expect(res.rows[0].rolsuper).toBe(false);
      expect(res.rows[0].rolbypassrls).toBe(false);
    } finally {
      await pool.end();
    }
  });

  it("mengembalikan nol baris jika SET LOCAL app.current_org_id tidak diset", async () => {
    const rows = await db
      .select()
      .from(cases)
      .where(eq(cases.id, createdCaseId));
    expect(rows).toHaveLength(0);
  });

  it("mencegah LSM lain membaca maupun menulis kasus milik LSM lain", async () => {
    const listForPelita = await listCasesForOrg({
      organizationId: orgPelitaId,
      userId: userPelitaId,
      role: "editor",
    });
    expect(listForPelita.some((c) => c.id === createdCaseId)).toBe(true);

    const listForSuara = await listCasesForOrg({
      organizationId: orgSuaraId,
      userId: userSuaraId,
      role: "editor",
    });
    expect(listForSuara.some((c) => c.id === createdCaseId)).toBe(false);

    // Uji RLS WITH CHECK saat LSM Suara mencoba menyisipkan baris atas nama Pelita
    await expect(
      withRlsContext(
        { organizationId: orgSuaraId, userId: userSuaraId, role: "editor" },
        async (tx) => {
          await tx.insert(cases).values({
            organizationId: orgPelitaId,
            createdBy: userSuaraId,
            title: "Percobaan lintas tenant",
            sourcePlatform: "x",
            redactedText: "Tidak boleh berhasil.",
          });
        },
      ),
    ).rejects.toThrow();
  });
});
