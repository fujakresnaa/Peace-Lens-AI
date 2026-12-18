import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/http-error";
import { submitSatisfactionSurvey } from "@/lib/mel-service";
import { requireSession } from "@/lib/session";

const surveySchema = z.object({
  caseId: z.string().uuid().optional().or(z.literal("")),
  rating: z.coerce.number().int().min(1).max(5),
  easeScore: z.coerce.number().int().min(1).max(5),
  feedback: z.string().max(1500).optional(),
});

export async function POST(request: Request) {
  try {
    const session = await requireSession(["admin", "editor", "reviewer"]);
    const body = surveySchema.parse(await request.json());

    const survey = await submitSatisfactionSurvey(
      {
        organizationId: session.organizationId,
        userId: session.userId,
        role: session.role,
      },
      {
        caseId: body.caseId || null,
        rating: body.rating,
        easeScore: body.easeScore,
        feedback: body.feedback,
      },
    );

    return NextResponse.json({ survey }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
