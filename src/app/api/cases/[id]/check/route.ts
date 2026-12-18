import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import {
  runAiChecklistNotes,
  toggleHumanChecklistItem,
} from "@/lib/case-service";
import { handleApiError } from "@/lib/http-error";
import { LOCALE_COOKIE_NAME, normalizeLocale } from "@/lib/i18n";
import { requireSession } from "@/lib/session";

export const maxDuration = 60;

const runCheckSchema = z.object({
  draftVersionId: z.string().uuid(),
  uiLanguage: z.enum(["id", "en"]).optional(),
});

const toggleCheckSchema = z.object({
  draftVersionId: z.string().uuid(),
  templateId: z.string().uuid(),
  humanChecked: z.boolean(),
  humanNote: z.string().max(1000).optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const session = await requireSession(["admin", "editor", "reviewer"]);
    const { id } = await context.params;
    const body = runCheckSchema.parse(await request.json());
    const cookieStore = await cookies();
    const uiLanguage =
      body.uiLanguage ?? normalizeLocale(cookieStore.get(LOCALE_COOKIE_NAME)?.value);

    const results = await runAiChecklistNotes(
      {
        organizationId: session.organizationId,
        userId: session.userId,
        role: session.role,
      },
      { caseId: id, draftVersionId: body.draftVersionId, uiLanguage },
    );

    return NextResponse.json({ checklistResults: results });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request: Request) {
  try {
    const session = await requireSession(["admin", "editor", "reviewer"]);
    const body = toggleCheckSchema.parse(await request.json());

    const result = await toggleHumanChecklistItem(
      {
        organizationId: session.organizationId,
        userId: session.userId,
        role: session.role,
      },
      body,
    );

    return NextResponse.json({ result });
  } catch (err) {
    return handleApiError(err);
  }
}
