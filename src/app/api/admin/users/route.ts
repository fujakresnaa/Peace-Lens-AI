import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/http-error";
import { requireSession } from "@/lib/session";
import { createManagedUser, listManagedUsers } from "@/lib/user-service";

const createUserSchema = z.object({
  organizationId: z.string().uuid(),
  name: z.string().min(2).max(120),
  email: z.string().email(),
  password: z.string().min(8).max(128),
  role: z.enum(["admin", "editor", "reviewer"]),
});

export async function GET() {
  try {
    const session = await requireSession(["admin"]);
    const data = await listManagedUsers({
      organizationId: session.organizationId,
      userId: session.userId,
      role: session.role,
    });
    return NextResponse.json(data);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireSession(["admin"]);
    const body = createUserSchema.parse(await request.json());
    const result = await createManagedUser(
      {
        organizationId: session.organizationId,
        userId: session.userId,
        role: session.role,
      },
      body,
    );
    return NextResponse.json(
      { ok: true, id: result.id, email: result.email },
      { status: 201 },
    );
  } catch (err) {
    return handleApiError(err);
  }
}
