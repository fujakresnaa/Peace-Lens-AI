import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/http-error";
import { requireSession } from "@/lib/session";
import { listManagedUsers, updateManagedUser } from "@/lib/user-service";

const updateUserSchema = z.object({
  organizationId: z.string().uuid().optional(),
  name: z.string().min(2).max(120).optional(),
  email: z.string().email().optional(),
  role: z.enum(["admin", "editor", "reviewer"]).optional(),
  isActive: z.boolean().optional(),
  password: z.string().max(128).optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const session = await requireSession(["admin"]);
    const { id } = await context.params;
    const body = updateUserSchema.parse(await request.json());
    const ctx = {
      organizationId: session.organizationId,
      userId: session.userId,
      role: session.role,
    };

    const result = await updateManagedUser(ctx, id, body);
    const refreshed = await listManagedUsers(ctx);

    return NextResponse.json({
      user: result.user,
      passwordUpdated: result.passwordUpdated,
      users: refreshed.users,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
