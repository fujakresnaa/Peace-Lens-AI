import { NextResponse } from "next/server";
import { restoreSoftDeletedCase } from "@/lib/case-service";
import { handleApiError } from "@/lib/http-error";
import { requireSession } from "@/lib/session";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const session = await requireSession(["admin", "editor"]);
    const { id } = await context.params;
    const restored = await restoreSoftDeletedCase(
      {
        organizationId: session.organizationId,
        userId: session.userId,
        role: session.role,
      },
      { caseId: id },
    );

    return NextResponse.json({ restored });
  } catch (err) {
    return handleApiError(err);
  }
}
