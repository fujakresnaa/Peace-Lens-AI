import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { organizations, users } from "@/db/schema";
import { auth } from "./auth";

export type AppRole = "admin" | "editor" | "reviewer";

export interface AppSession {
  userId: string;
  name: string;
  email: string;
  role: AppRole;
  organizationId: string;
  organizationName: string;
  organizationSlug: string;
}

export class UnauthorizedError extends Error {
  readonly statusCode = 401;
  constructor(message = "Silakan masuk terlebih dahulu.") {
    super(message);
  }
}

export class ForbiddenError extends Error {
  readonly statusCode = 403;
  constructor(message = "Anda tidak memiliki izin untuk aksi ini.") {
    super(message);
  }
}

export async function getCurrentSession(): Promise<AppSession | null> {
  const reqHeaders = await headers();
  const sessionResult = await auth.api.getSession({ headers: reqHeaders });
  if (!sessionResult?.user?.id) {
    return null;
  }

  const rows = await db
    .select({
      userId: users.id,
      name: users.name,
      email: users.email,
      role: users.role,
      isActive: users.isActive,
      organizationId: organizations.id,
      organizationName: organizations.name,
      organizationSlug: organizations.slug,
    })
    .from(users)
    .innerJoin(organizations, eq(users.organizationId, organizations.id))
    .where(eq(users.id, sessionResult.user.id))
    .limit(1);

  const account = rows[0];
  if (!account || !account.isActive) {
    return null;
  }

  return {
    userId: account.userId,
    name: account.name,
    email: account.email,
    role: account.role,
    organizationId: account.organizationId,
    organizationName: account.organizationName,
    organizationSlug: account.organizationSlug,
  };
}

export async function requireSession(
  allowedRoles?: AppRole[],
): Promise<AppSession> {
  const session = await getCurrentSession();
  if (!session) {
    throw new UnauthorizedError();
  }
  if (allowedRoles && !allowedRoles.includes(session.role)) {
    throw new ForbiddenError(
      `Peran '${session.role}' tidak diizinkan mengakses tindakan ini.`,
    );
  }
  return session;
}

/**
 * Guard sesi khusus Server Component halaman App Router agar pengunjung yang belum login
 * langsung di-redirect ke /login tanpa melempar error 401 di RSC render paralel.
 */
export async function requirePageSession(
  allowedRoles?: AppRole[],
): Promise<AppSession> {
  const session = await getCurrentSession();
  if (!session) {
    redirect("/login");
  }
  if (allowedRoles && !allowedRoles.includes(session.role)) {
    redirect("/");
  }
  return session;
}
