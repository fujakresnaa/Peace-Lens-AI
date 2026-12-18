import { NextResponse } from "next/server";
import { z } from "zod";
import { markCaseReadyToPublish } from "@/lib/case-service";
import { handleApiError } from "@/lib/http-error";
import { requireSession } from "@/lib/session";

const readySchema = z.object({
  draftVersionId: z.string().uuid(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const session = await requireSession(["admin", "editor", "reviewer"]);
    const { id } = await context.params;
    const body = readySchema.parse(await request.json());

    const updated = await markCaseReadyToPublish(
      {
        organizationId: session.organizationId,
        userId: session.userId,
        role: session.role,
      },
      { caseId: id, draftVersionId: body.draftVersionId },
    );

    return NextResponse.json({ caseItem: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
