import { NextResponse } from "next/server";
import { z } from "zod";
import { getCaseWorkspace, softDeleteCase } from "@/lib/case-service";
import { handleApiError } from "@/lib/http-error";
import { requireSession } from "@/lib/session";

const deleteSchema = z
  .object({
    reason: z.string().max(400).optional(),
  })
  .optional();

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const session = await requireSession(["admin", "editor", "reviewer"]);
    const { id } = await context.params;
    const workspace = await getCaseWorkspace(
      {
        organizationId: session.organizationId,
        userId: session.userId,
        role: session.role,
      },
      id,
    );

    if (!workspace) {
      return NextResponse.json(
        { error: "Kasus tidak ditemukan di LSM Anda." },
        { status: 404 },
      );
    }

    return NextResponse.json(workspace);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const session = await requireSession(["admin", "editor", "reviewer"]);
    const { id } = await context.params;
    const rawBody = await request.json().catch(() => undefined);
    const body = deleteSchema.parse(rawBody);

    const deleted = await softDeleteCase(
      {
        organizationId: session.organizationId,
        userId: session.userId,
        role: session.role,
      },
      { caseId: id, reason: body?.reason },
    );

    return NextResponse.json({ deleted });
  } catch (err) {
    return handleApiError(err);
  }
}
