import { NextResponse } from "next/server";
import { z } from "zod";
import {
  saveHumanDraftVersion,
  selectActiveDraftVersion,
} from "@/lib/case-service";
import { handleApiError } from "@/lib/http-error";
import { requireSession } from "@/lib/session";

const saveVersionSchema = z.object({
  draftId: z.string().uuid(),
  optionLabel: z.string().min(2).max(120),
  content: z.string().min(10).max(8000),
});

const selectVersionSchema = z.object({
  draftVersionId: z.string().uuid(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const session = await requireSession(["admin", "editor", "reviewer"]);
    const { id } = await context.params;
    const body = saveVersionSchema.parse(await request.json());

    const version = await saveHumanDraftVersion(
      {
        organizationId: session.organizationId,
        userId: session.userId,
        role: session.role,
      },
      {
        caseId: id,
        draftId: body.draftId,
        optionLabel: body.optionLabel,
        content: body.content,
      },
    );

    return NextResponse.json({ version }, { status: 201 });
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
    const body = selectVersionSchema.parse(await request.json());

    const updatedCase = await selectActiveDraftVersion(
      {
        organizationId: session.organizationId,
        userId: session.userId,
        role: session.role,
      },
      { caseId: id, draftVersionId: body.draftVersionId },
    );

    return NextResponse.json({ caseItem: updatedCase });
  } catch (err) {
    return handleApiError(err);
  }
}
