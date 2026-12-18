import { NextResponse } from "next/server";
import { z } from "zod";
import {
  softDeleteContextDocument,
  updateContextDocumentStatus,
} from "@/lib/context-service";
import { handleApiError } from "@/lib/http-error";
import { requireSession } from "@/lib/session";

const patchContextSchema = z.object({
  status: z.enum(["draft", "validated"]),
  title: z.string().min(3).max(180).optional(),
  source: z.string().min(2).max(180).optional(),
  validatorName: z.string().max(120).optional(),
});

const deleteContextSchema = z
  .object({
    reason: z.string().max(400).optional(),
  })
  .optional();

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    // Hanya admin (Bersinergi) atau reviewer (narasumber/koordinator) yang memvalidasi dokumen RAG
    const session = await requireSession(["admin", "reviewer"]);
    const { id } = await context.params;
    const body = patchContextSchema.parse(await request.json());

    const result = await updateContextDocumentStatus(
      {
        organizationId: session.organizationId,
        userId: session.userId,
        role: session.role,
      },
      {
        documentId: id,
        status: body.status,
        title: body.title,
        source: body.source,
        validatorName: body.validatorName ?? session.name,
      },
    );

    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const session = await requireSession(["admin", "editor", "reviewer"]);
    const { id } = await context.params;
    const rawBody = await request.json().catch(() => undefined);
    const body = deleteContextSchema.parse(rawBody);

    const deleted = await softDeleteContextDocument(
      {
        organizationId: session.organizationId,
        userId: session.userId,
        role: session.role,
      },
      { documentId: id, reason: body?.reason },
    );

    return NextResponse.json({ deleted });
  } catch (err) {
    return handleApiError(err);
  }
}
