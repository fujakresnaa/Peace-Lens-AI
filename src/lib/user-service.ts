import { randomUUID } from "node:crypto";
import { and, asc, eq, ne } from "drizzle-orm";
import { hashPassword, verifyPassword } from "better-auth/crypto";
import { db, withRlsContext, type RlsContext } from "@/db";
import { accounts, auditLogs, organizations, users } from "@/db/schema";
import { AppWorkflowError } from "./case-service";
import { ForbiddenError, type AppRole } from "./session";

export interface ManagedUserRow {
  id: string;
  name: string;
  email: string;
  role: AppRole;
  isActive: boolean;
  organizationId: string;
  organizationName: string;
  createdAt: Date | string;
  updatedAt: Date | string;
}

async function upsertCredentialPassword(
  executor: Pick<typeof db, "select" | "insert" | "update">,
  userId: string,
  plainPassword: string,
) {
  const hashedPassword = await hashPassword(plainPassword);
  const existingCred = await executor
    .select({ id: accounts.id })
    .from(accounts)
    .where(
      and(eq(accounts.userId, userId), eq(accounts.providerId, "credential")),
    )
    .limit(1);

  if (existingCred.length > 0) {
    await executor
      .update(accounts)
      .set({ password: hashedPassword, updatedAt: new Date() })
      .where(eq(accounts.id, existingCred[0].id));
  } else {
    await executor.insert(accounts).values({
      id: `acc_${randomUUID()}`,
      accountId: userId,
      providerId: "credential",
      userId,
      password: hashedPassword,
    });
  }
}

async function ensureEmailAvailable(email: string, excludeUserId?: string) {
  const normalized = email.toLowerCase().trim();
  const rows = excludeUserId
    ? await db
        .select({ id: users.id })
        .from(users)
        .where(and(eq(users.email, normalized), ne(users.id, excludeUserId)))
        .limit(1)
    : await db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.email, normalized))
        .limit(1);

  if (rows.length > 0) {
    throw new AppWorkflowError(
      "Email sudah terdaftar pada akun lain.",
      409,
      "EMAIL_ALREADY_EXISTS",
    );
  }
  return normalized;
}

export async function listManagedUsers(ctx: RlsContext): Promise<{
  organizations: Array<{ id: string; name: string; slug: string }>;
  users: ManagedUserRow[];
}> {
  if (ctx.role !== "admin") {
    throw new ForbiddenError(
      "Hanya Admin Bersinergi yang dapat mengakses manajemen pengguna.",
    );
  }

  const orgList = await db
    .select({
      id: organizations.id,
      name: organizations.name,
      slug: organizations.slug,
    })
    .from(organizations)
    .orderBy(asc(organizations.name));

  const userList = await db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      role: users.role,
      isActive: users.isActive,
      organizationId: users.organizationId,
      organizationName: organizations.name,
      createdAt: users.createdAt,
      updatedAt: users.updatedAt,
    })
    .from(users)
    .innerJoin(organizations, eq(users.organizationId, organizations.id))
    .orderBy(asc(organizations.name), asc(users.name));

  return { organizations: orgList, users: userList };
}

export async function createManagedUser(
  ctx: RlsContext,
  input: {
    organizationId: string;
    name: string;
    email: string;
    password: string;
    role: AppRole;
  },
): Promise<{ id: string; email: string }> {
  if (ctx.role !== "admin") {
    throw new ForbiddenError(
      "Hanya Admin Bersinergi yang dapat menambahkan pengguna baru.",
    );
  }

  const [org] = await db
    .select({ id: organizations.id })
    .from(organizations)
    .where(eq(organizations.id, input.organizationId))
    .limit(1);
  if (!org) {
    throw new AppWorkflowError(
      "Organisasi LSM tujuan tidak ditemukan.",
      400,
      "ORGANIZATION_NOT_FOUND",
    );
  }

  const normalizedEmail = await ensureEmailAvailable(input.email);
  const userId = `usr_${randomUUID()}`;
  const hashedPassword = await hashPassword(input.password);

  await withRlsContext(ctx, async (tx) => {
    await tx.insert(users).values({
      id: userId,
      organizationId: input.organizationId,
      name: input.name.trim(),
      email: normalizedEmail,
      emailVerified: true,
      role: input.role,
      isActive: true,
    });

    await tx.insert(accounts).values({
      id: `acc_${randomUUID()}`,
      accountId: userId,
      providerId: "credential",
      userId,
      password: hashedPassword,
    });

    await tx.insert(auditLogs).values({
      organizationId: ctx.organizationId,
      userId: ctx.userId,
      action: "admin.user_created",
      entityType: "user",
      entityId: userId,
      metadata: {
        targetOrganizationId: input.organizationId,
        role: input.role,
        email: normalizedEmail,
      },
    });
  });

  return { id: userId, email: normalizedEmail };
}

export async function updateManagedUser(
  ctx: RlsContext,
  targetUserId: string,
  input: {
    organizationId?: string;
    name?: string;
    email?: string;
    role?: AppRole;
    isActive?: boolean;
    password?: string;
  },
): Promise<{ user: ManagedUserRow; passwordUpdated: boolean }> {
  if (ctx.role !== "admin") {
    throw new ForbiddenError(
      "Hanya Admin Bersinergi yang dapat mengubah data pengguna.",
    );
  }

  const [existing] = await db
    .select()
    .from(users)
    .where(eq(users.id, targetUserId))
    .limit(1);
  if (!existing) {
    throw new AppWorkflowError(
      "Akun pengguna tidak ditemukan.",
      404,
      "USER_NOT_FOUND",
    );
  }

  const nextOrgId = input.organizationId ?? existing.organizationId;
  if (input.organizationId) {
    const [org] = await db
      .select({ id: organizations.id })
      .from(organizations)
      .where(eq(organizations.id, input.organizationId))
      .limit(1);
    if (!org) {
      throw new AppWorkflowError(
        "Organisasi LSM tujuan tidak ditemukan.",
        400,
        "ORGANIZATION_NOT_FOUND",
      );
    }
  }

  const nextName =
    input.name !== undefined ? input.name.trim() : existing.name;
  if (nextName.length < 2) {
    throw new AppWorkflowError(
      "Nama lengkap minimal 2 karakter.",
      400,
      "INVALID_USER_NAME",
    );
  }

  const nextEmail =
    input.email !== undefined
      ? await ensureEmailAvailable(input.email, targetUserId)
      : existing.email;

  const nextRole = input.role ?? existing.role;
  const nextActive = input.isActive ?? existing.isActive;

  if (targetUserId === ctx.userId && !nextActive) {
    throw new AppWorkflowError(
      "Anda tidak dapat menonaktifkan akun Anda sendiri yang sedang masuk.",
      422,
      "CANNOT_DEACTIVATE_SELF",
    );
  }

  if (existing.role === "admin" && existing.isActive) {
    if (nextRole !== "admin" || !nextActive) {
      const otherAdmins = await db
        .select({ id: users.id })
        .from(users)
        .where(
          and(
            eq(users.role, "admin"),
            eq(users.isActive, true),
            ne(users.id, targetUserId),
          ),
        );
      if (otherAdmins.length === 0) {
        throw new AppWorkflowError(
          "Minimal harus tersisa satu akun Admin aktif di sistem.",
          422,
          "LAST_ACTIVE_ADMIN",
        );
      }
    }
  }

  const nextPassword = input.password?.trim() ?? "";
  if (nextPassword && nextPassword.length < 8) {
    throw new AppWorkflowError(
      "Kata sandi baru minimal 8 karakter.",
      400,
      "INVALID_PASSWORD_LENGTH",
    );
  }

  await withRlsContext(ctx, async (tx) => {
    await tx
      .update(users)
      .set({
        organizationId: nextOrgId,
        name: nextName,
        email: nextEmail,
        role: nextRole,
        isActive: nextActive,
        updatedAt: new Date(),
      })
      .where(eq(users.id, targetUserId));

    if (nextPassword) {
      await upsertCredentialPassword(tx, targetUserId, nextPassword);
    }

    await tx.insert(auditLogs).values({
      organizationId: ctx.organizationId,
      userId: ctx.userId,
      action: "admin.user_updated",
      entityType: "user",
      entityId: targetUserId,
      metadata: {
        targetOrganizationId: nextOrgId,
        role: nextRole,
        isActive: nextActive,
        passwordReset: Boolean(nextPassword),
      },
    });
  });

  const [updatedRow] = await db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      role: users.role,
      isActive: users.isActive,
      organizationId: users.organizationId,
      organizationName: organizations.name,
      createdAt: users.createdAt,
      updatedAt: users.updatedAt,
    })
    .from(users)
    .innerJoin(organizations, eq(users.organizationId, organizations.id))
    .where(eq(users.id, targetUserId))
    .limit(1);

  return {
    user: updatedRow,
    passwordUpdated: Boolean(nextPassword),
  };
}

export async function getOwnProfile(ctx: RlsContext): Promise<ManagedUserRow | null> {
  if (!ctx.userId) return null;
  const [row] = await db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      role: users.role,
      isActive: users.isActive,
      organizationId: users.organizationId,
      organizationName: organizations.name,
      createdAt: users.createdAt,
      updatedAt: users.updatedAt,
    })
    .from(users)
    .innerJoin(organizations, eq(users.organizationId, organizations.id))
    .where(eq(users.id, ctx.userId))
    .limit(1);

  return row ?? null;
}

export async function updateOwnProfile(
  ctx: RlsContext,
  input: {
    name?: string;
    email?: string;
    currentPassword?: string;
    newPassword?: string;
  },
): Promise<{ user: ManagedUserRow; passwordUpdated: boolean }> {
  if (!ctx.userId) {
    throw new AppWorkflowError("Sesi pengguna tidak valid.", 401, "INVALID_USER");
  }
  const userId = ctx.userId;

  const [existing] = await db
    .select()
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  if (!existing) {
    throw new AppWorkflowError("Profil tidak ditemukan.", 404, "USER_NOT_FOUND");
  }

  const nextName =
    input.name !== undefined ? input.name.trim() : existing.name;
  if (nextName.length < 2) {
    throw new AppWorkflowError(
      "Nama lengkap minimal 2 karakter.",
      400,
      "INVALID_USER_NAME",
    );
  }

  const nextEmail =
    input.email !== undefined
      ? await ensureEmailAvailable(input.email, userId)
      : existing.email;

  const newPass = input.newPassword?.trim() ?? "";
  const currPass = input.currentPassword ?? "";
  if (newPass) {
    if (newPass.length < 8) {
      throw new AppWorkflowError(
        "Kata sandi baru minimal 8 karakter.",
        400,
        "INVALID_PASSWORD_LENGTH",
      );
    }
    const [cred] = await db
      .select({ password: accounts.password })
      .from(accounts)
      .where(
        and(eq(accounts.userId, userId), eq(accounts.providerId, "credential")),
      )
      .limit(1);

    if (cred?.password) {
      if (!currPass) {
        throw new AppWorkflowError(
          "Masukkan kata sandi saat ini untuk mengganti kata sandi.",
          400,
          "CURRENT_PASSWORD_REQUIRED",
        );
      }
      const valid = await verifyPassword({
        hash: cred.password,
        password: currPass,
      });
      if (!valid) {
        throw new AppWorkflowError(
          "Kata sandi saat ini tidak sesuai.",
          403,
          "INVALID_CURRENT_PASSWORD",
        );
      }
    }
  }

  await withRlsContext(ctx, async (tx) => {
    await tx
      .update(users)
      .set({
        name: nextName,
        email: nextEmail,
        updatedAt: new Date(),
      })
      .where(eq(users.id, userId));

    if (newPass) {
      await upsertCredentialPassword(tx, userId, newPass);
    }

    await tx.insert(auditLogs).values({
      organizationId: ctx.organizationId,
      userId,
      action: newPass ? "user.password_changed" : "user.profile_updated",
      entityType: "user",
      entityId: userId,
      metadata: {
        emailChanged: nextEmail !== existing.email,
        passwordChanged: Boolean(newPass),
      },
    });
  });

  const updated = await getOwnProfile(ctx);
  if (!updated) {
    throw new AppWorkflowError("Profil tidak ditemukan.", 404, "USER_NOT_FOUND");
  }

  return {
    user: updated,
    passwordUpdated: Boolean(newPass),
  };
}
