import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { autoFixDraftFromChecklist } from "@/lib/case-service";
import { handleApiError } from "@/lib/http-error";
import { LOCALE_COOKIE_NAME, normalizeLocale } from "@/lib/i18n";
import { requireSession } from "@/lib/session";

export const maxDuration = 60;

const autoFixSchema = z.object({
  draftVersionId: z.string().uuid(),
  templateIds: z.array(z.string().uuid()).max(30).optional(),
  recheckAfterFix: z.boolean().optional().default(true),
  uiLanguage: z.enum(["id", "en"]).optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const session = await requireSession(["admin", "editor", "reviewer"]);
    const { id } = await context.params;
    const body = autoFixSchema.parse(await request.json());
    const cookieStore = await cookies();
    const uiLanguage =
      body.uiLanguage ?? normalizeLocale(cookieStore.get(LOCALE_COOKIE_NAME)?.value);

    const fixed = await autoFixDraftFromChecklist(
      {
        organizationId: session.organizationId,
        userId: session.userId,
        role: session.role,
      },
      {
        caseId: id,
        draftVersionId: body.draftVersionId,
        templateIds: body.templateIds,
        recheckAfterFix: body.recheckAfterFix,
        uiLanguage,
      },
    );

    return NextResponse.json(fixed, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
