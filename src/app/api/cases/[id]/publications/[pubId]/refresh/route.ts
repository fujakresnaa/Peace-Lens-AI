import { NextResponse } from "next/server";
import { refreshPublicationMetadata } from "@/lib/case-service";
import { handleApiError } from "@/lib/http-error";
import { requireSession } from "@/lib/session";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string; pubId: string }> },
) {
  try {
    const session = await requireSession(["admin", "editor", "reviewer"]);
    const { id, pubId } = await context.params;
    const publication = await refreshPublicationMetadata(
      {
        organizationId: session.organizationId,
        userId: session.userId,
        role: session.role,
      },
      { caseId: id, publicationId: pubId },
    );

    return NextResponse.json({ publication });
  } catch (err) {
    return handleApiError(err);
  }
}
