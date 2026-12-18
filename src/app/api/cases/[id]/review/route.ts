import { NextResponse } from "next/server";
import { z } from "zod";
import { submitCaseForReview, submitCaseReview } from "@/lib/case-service";
import { handleApiError } from "@/lib/http-error";
import { requireSession } from "@/lib/session";

const reviewRequestSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("submit_for_review"),
    draftVersionId: z.string().uuid(),
  }),
  z.object({
    action: z.literal("decide"),
    draftVersionId: z.string().uuid(),
    decision: z.enum(["approved", "returned", "commented"]),
    comment: z.string().max(2000).default(""),
  }),
]);

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const session = await requireSession(["admin", "editor", "reviewer"]);
    const { id } = await context.params;
    const body = reviewRequestSchema.parse(await request.json());

    const ctx = {
      organizationId: session.organizationId,
      userId: session.userId,
      role: session.role,
    };

    if (body.action === "submit_for_review") {
      const updatedCase = await submitCaseForReview(ctx, {
        caseId: id,
        draftVersionId: body.draftVersionId,
      });
      return NextResponse.json({ caseItem: updatedCase });
    }

    const review = await submitCaseReview(ctx, {
      caseId: id,
      draftVersionId: body.draftVersionId,
      decision: body.decision,
      comment: body.comment,
    });

    return NextResponse.json({ review }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
