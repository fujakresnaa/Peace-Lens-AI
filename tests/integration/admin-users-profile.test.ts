import "dotenv/config";
import { eq } from "drizzle-orm";
import { verifyPassword } from "better-auth/crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "@/db";
import { accounts, organizations, users } from "@/db/schema";
import { ForbiddenError } from "@/lib/session";
import {
  createManagedUser,
  getOwnProfile,
  listManagedUsers,
  updateManagedUser,
  updateOwnProfile,
} from "@/lib/user-service";

const hasDb = Boolean(process.env.DATABASE_URL);

describe.skipIf(!hasDb)("Profil Mandiri & Manajemen Pengguna Khusus Admin", () => {
  let orgBersinergiId: string;
  let orgPelitaId: string;
  let adminUserId: string;
  let createdTestUserId = "";

  beforeAll(async () => {
    const [bersinergi] = await db
      .select()
      .from(organizations)
      .where(eq(organizations.slug, "bersinergi"))
      .limit(1);
    const [pelita] = await db
      .select()
      .from(organizations)
      .where(eq(organizations.slug, "lsm-pelita-cirebon"))
      .limit(1);
    const [admin] = await db
      .select()
      .from(users)
      .where(eq(users.role, "admin"))
      .limit(1);

    expect(bersinergi).toBeDefined();
    expect(pelita).toBeDefined();
    expect(admin).toBeDefined();

    orgBersinergiId = bersinergi.id;
    orgPelitaId = pelita.id;
    adminUserId = admin.id;
  });

  afterAll(async () => {
    if (createdTestUserId) {
      await db
        .delete(accounts)
        .where(eq(accounts.userId, createdTestUserId));
      await db.delete(users).where(eq(users.id, createdTestUserId));
    }
  });

  it("menolak akses daftar & ubah pengguna untuk peran editor dan reviewer", async () => {
    const editorCtx = {
      organizationId: orgPelitaId,
      userId: "usr_editor_fake",
      role: "editor" as const,
    };
    const reviewerCtx = {
      organizationId: orgPelitaId,
      userId: "usr_reviewer_fake",
      role: "reviewer" as const,
    };

    await expect(listManagedUsers(editorCtx)).rejects.toBeInstanceOf(
      ForbiddenError,
    );
    await expect(listManagedUsers(reviewerCtx)).rejects.toBeInstanceOf(
      ForbiddenError,
    );
    await expect(
      updateManagedUser(editorCtx, adminUserId, { name: "Ilegal" }),
    ).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("mengizinkan Admin mengubah data pengguna lain serta tiap user memperbarui profil & kata sandi sendiri", async () => {
    const adminCtx = {
      organizationId: orgBersinergiId,
      userId: adminUserId,
      role: "admin" as const,
    };

    const tempEmail = `uji-profil-${Date.now()}@pelitacirebon.or.id`;
    const created = await createManagedUser(adminCtx, {
      organizationId: orgPelitaId,
      name: "Relawan Uji Cirebon",
      email: tempEmail,
      password: "PasswordAwal2026!",
      role: "editor",
    });
    createdTestUserId = created.id;

    // 1. Admin memperbarui nama, peran, dan status lewat Manage Users
    const adminEdited = await updateManagedUser(adminCtx, createdTestUserId, {
      name: "Koordinator Uji Diedit Admin",
      role: "reviewer",
      password: "ResetOlehAdmin2026!",
    });
    expect(adminEdited.user.name).toBe("Koordinator Uji Diedit Admin");
    expect(adminEdited.user.role).toBe("reviewer");
    expect(adminEdited.passwordUpdated).toBe(true);

    // 2. Pengguna bersangkutan melihat & memperbarui profilnya sendiri
    const selfCtx = {
      organizationId: orgPelitaId,
      userId: createdTestUserId,
      role: "reviewer" as const,
    };
    const fetchedOwn = await getOwnProfile(selfCtx);
    expect(fetchedOwn?.name).toBe("Koordinator Uji Diedit Admin");

    const updatedOwn = await updateOwnProfile(selfCtx, {
      name: "Koordinator Profil Mandiri",
    });
    expect(updatedOwn.user.name).toBe("Koordinator Profil Mandiri");

    // 3. Tolak ganti sandi jika currentPassword salah, lalu izinkan jika benar
    await expect(
      updateOwnProfile(selfCtx, {
        currentPassword: "SalahPassword999",
        newPassword: "PasswordBaru2026!",
      }),
    ).rejects.toMatchObject({ statusCode: 403 });

    const passChanged = await updateOwnProfile(selfCtx, {
      currentPassword: "ResetOlehAdmin2026!",
      newPassword: "PasswordMandiri2026!",
    });
    expect(passChanged.passwordUpdated).toBe(true);

    const [cred] = await db
      .select({ password: accounts.password })
      .from(accounts)
      .where(eq(accounts.userId, createdTestUserId))
      .limit(1);
    expect(cred?.password).toBeTruthy();
    const ok = await verifyPassword({
      hash: cred!.password!,
      password: "PasswordMandiri2026!",
    });
    expect(ok).toBe(true);

    // 4. Admin tidak dapat menonaktifkan dirinya sendiri
    await expect(
      updateManagedUser(adminCtx, adminUserId, { isActive: false }),
    ).rejects.toMatchObject({ statusCode: 422 });
  });
});
