import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { runCaseAnalysis, saveAnalysisCorrection } from "@/lib/case-service";
import { handleApiError } from "@/lib/http-error";
import { LOCALE_COOKIE_NAME, normalizeLocale } from "@/lib/i18n";
import { analysisOutputSchema } from "@/lib/schemas";
import { requireSession } from "@/lib/session";

export const maxDuration = 60;

const analyzeBodySchema = z.object({
  uiLanguage: z.enum(["id", "en"]).optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const session = await requireSession(["admin", "editor", "reviewer"]);
    const { id } = await context.params;
    const rawBody = await request.json().catch(() => ({}));
    const parsedBody = analyzeBodySchema.safeParse(rawBody);
    const cookieStore = await cookies();
    const uiLanguage =
      parsedBody.success && parsedBody.data.uiLanguage
        ? parsedBody.data.uiLanguage
        : normalizeLocale(cookieStore.get(LOCALE_COOKIE_NAME)?.value);

    const analysis = await runCaseAnalysis(
      {
        organizationId: session.organizationId,
        userId: session.userId,
        role: session.role,
      },
      { caseId: id, uiLanguage },
    );

    return NextResponse.json({ analysis });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const session = await requireSession(["admin", "editor", "reviewer"]);
    const { id } = await context.params;
    const correction = analysisOutputSchema.parse(await request.json());

    const analysis = await saveAnalysisCorrection(
      {
        organizationId: session.organizationId,
        userId: session.userId,
        role: session.role,
      },
      { caseId: id, correction },
    );

    return NextResponse.json({ analysis });
  } catch (err) {
    return handleApiError(err);
  }
}
