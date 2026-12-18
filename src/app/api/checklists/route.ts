import { NextResponse } from "next/server";
import { z } from "zod";
import {
  createChecklistTemplate,
  listChecklistTemplates,
} from "@/lib/checklist-service";
import { handleApiError } from "@/lib/http-error";
import { requireSession } from "@/lib/session";

const createChecklistSchema = z.object({
  code: z.string().min(3).max(16),
  category: z.enum(["akurasi", "etika", "gedsi", "privasi"]),
  title: z.string().min(4).max(180),
  description: z.string().min(10).max(800),
  sortOrder: z.number().int().min(0).max(999).optional(),
  isRequired: z.boolean().optional(),
  isActive: z.boolean().optional(),
});

export async function GET() {
  try {
    const session = await requireSession(["admin", "editor", "reviewer"]);
    const templates = await listChecklistTemplates({
      organizationId: session.organizationId,
      userId: session.userId,
      role: session.role,
    });
    return NextResponse.json({ templates });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireSession(["admin"]);
    const body = createChecklistSchema.parse(await request.json());
    const result = await createChecklistTemplate(
      {
        organizationId: session.organizationId,
        userId: session.userId,
        role: session.role,
      },
      body,
    );
    const templates = await listChecklistTemplates({
      organizationId: session.organizationId,
      userId: session.userId,
      role: session.role,
    });
    return NextResponse.json(
      { template: result.template, syncedFiles: result.syncedFiles, templates },
      { status: 201 },
    );
  } catch (err) {
    return handleApiError(err);
  }
}
