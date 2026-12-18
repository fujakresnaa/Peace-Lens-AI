import { NextResponse } from "next/server";
import { z } from "zod";
import {
  deleteChecklistTemplate,
  listChecklistTemplates,
  updateChecklistTemplate,
} from "@/lib/checklist-service";
import { handleApiError } from "@/lib/http-error";
import { requireSession } from "@/lib/session";

const updateChecklistSchema = z.object({
  code: z.string().min(3).max(16).optional(),
  category: z.enum(["akurasi", "etika", "gedsi", "privasi"]).optional(),
  title: z.string().min(4).max(180).optional(),
  description: z.string().min(10).max(800).optional(),
  sortOrder: z.number().int().min(0).max(999).optional(),
  isRequired: z.boolean().optional(),
  isActive: z.boolean().optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const session = await requireSession(["admin"]);
    const { id } = await context.params;
    const body = updateChecklistSchema.parse(await request.json());
    const ctx = {
      organizationId: session.organizationId,
      userId: session.userId,
      role: session.role,
    };
    const result = await updateChecklistTemplate(ctx, id, body);
    const templates = await listChecklistTemplates(ctx);
    return NextResponse.json({
      template: result.template,
      syncedFiles: result.syncedFiles,
      templates,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const session = await requireSession(["admin"]);
    const { id } = await context.params;
    const ctx = {
      organizationId: session.organizationId,
      userId: session.userId,
      role: session.role,
    };
    const result = await deleteChecklistTemplate(ctx, id);
    const templates = await listChecklistTemplates(ctx);
    return NextResponse.json({
      deletedId: result.deletedId,
      syncedFiles: result.syncedFiles,
      templates,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
