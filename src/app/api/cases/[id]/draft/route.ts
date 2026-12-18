import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { generateCaseDrafts } from "@/lib/case-service";
import { handleApiError } from "@/lib/http-error";
import { LOCALE_COOKIE_NAME, normalizeLocale } from "@/lib/i18n";
import { DRAFT_FORMATS, TARGET_PLATFORMS } from "@/lib/schemas";
import { requireSession } from "@/lib/session";

export const maxDuration = 60;

const generateDraftSchema = z.object({
  targetAudience: z.string().min(2).max(200),
  platform: z.enum(TARGET_PLATFORMS),
  format: z.enum(DRAFT_FORMATS),
  tone: z.string().min(2).max(120),
  uiLanguage: z.enum(["id", "en"]).optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const session = await requireSession(["admin", "editor", "reviewer"]);
    const { id } = await context.params;
    const body = generateDraftSchema.parse(await request.json());
    const cookieStore = await cookies();
    const uiLanguage =
      body.uiLanguage ?? normalizeLocale(cookieStore.get(LOCALE_COOKIE_NAME)?.value);

    const result = await generateCaseDrafts(
      {
        organizationId: session.organizationId,
        userId: session.userId,
        role: session.role,
      },
      {
        caseId: id,
        targetAudience: body.targetAudience,
        platform: body.platform,
        format: body.format,
        tone: body.tone,
        uiLanguage,
      },
    );

    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
