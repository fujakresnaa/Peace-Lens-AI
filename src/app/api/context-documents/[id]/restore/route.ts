import { NextResponse } from "next/server";
import { restoreContextDocument } from "@/lib/context-service";
import { handleApiError } from "@/lib/http-error";
import { requireSession } from "@/lib/session";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const session = await requireSession(["admin", "reviewer"]);
    const { id } = await context.params;
    const restored = await restoreContextDocument(
      {
        organizationId: session.organizationId,
        userId: session.userId,
        role: session.role,
      },
      { documentId: id },
    );

    return NextResponse.json({ restored });
  } catch (err) {
    return handleApiError(err);
  }
}
