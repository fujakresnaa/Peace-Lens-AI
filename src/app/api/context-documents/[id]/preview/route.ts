import { NextResponse } from "next/server";
import { buildContextDocumentPreview } from "@/lib/context-service";
import { handleApiError } from "@/lib/http-error";
import { requireSession } from "@/lib/session";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const session = await requireSession(["admin", "editor", "reviewer"]);
    const { id } = await context.params;
    const preview = await buildContextDocumentPreview(
      {
        organizationId: session.organizationId,
        userId: session.userId,
        role: session.role,
      },
      id,
    );

    return NextResponse.json(preview);
  } catch (err) {
    return handleApiError(err);
  }
}
