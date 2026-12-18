import { randomUUID } from "node:crypto";
import { asc, eq } from "drizzle-orm";
import { hashPassword } from "better-auth/crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { accounts, auditLogs, organizations, users } from "@/db/schema";
import { handleApiError } from "@/lib/http-error";
import { requireSession } from "@/lib/session";

const createUserSchema = z.object({
  organizationId: z.string().uuid(),
  name: z.string().min(2).max(120),
  email: z.string().email(),
  password: z.string().min(8).max(128),
  role: z.enum(["admin", "editor", "reviewer"]),
});

export async function GET() {
  try {
    await requireSession(["admin"]);

    const orgList = await db
      .select()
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
      })
      .from(users)
      .innerJoin(organizations, eq(users.organizationId, organizations.id))
      .orderBy(asc(organizations.name), asc(users.name));

    return NextResponse.json({ organizations: orgList, users: userList });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireSession(["admin"]);
    const body = createUserSchema.parse(await request.json());

    const existing = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, body.email.toLowerCase()))
      .limit(1);

    if (existing.length > 0) {
      return NextResponse.json(
        { error: "Email sudah terdaftar." },
        { status: 409 },
      );
    }

    const userId = `usr_${randomUUID()}`;
    const hashedPassword = await hashPassword(body.password);

    await db.transaction(async (tx) => {
      await tx.insert(users).values({
        id: userId,
        organizationId: body.organizationId,
        name: body.name.trim(),
        email: body.email.toLowerCase().trim(),
        emailVerified: true,
        role: body.role,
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
        organizationId: session.organizationId,
        userId: session.userId,
        action: "admin.user_created",
        entityType: "user",
        entityId: userId,
        metadata: { targetOrganizationId: body.organizationId, role: body.role },
      });
    });

    return NextResponse.json(
      { ok: true, id: userId, email: body.email.toLowerCase().trim() },
      { status: 201 },
    );
  } catch (err) {
    return handleApiError(err);
  }
}
