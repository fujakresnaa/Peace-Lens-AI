import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/http-error";
import { requireSession } from "@/lib/session";
import {
  deleteSystemCoreRule,
  listSystemCoreRules,
  updateSystemCoreRule,
} from "@/lib/system-rules-service";

const updateRuleSchema = z.object({
  code: z.string().min(3).max(16).optional(),
  domainId: z.string().min(3).max(120).optional(),
  domainEn: z.string().max(120).optional(),
  ruleId: z.string().min(10).max(1200).optional(),
  ruleEn: z.string().max(1200).optional(),
  sortOrder: z.number().int().min(0).max(999).optional(),
  isActive: z.boolean().optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const session = await requireSession(["admin"]);
    const { id } = await context.params;
    const body = updateRuleSchema.parse(await request.json());
    const result = await updateSystemCoreRule(
      {
        organizationId: session.organizationId,
        userId: session.userId,
        role: session.role,
      },
      id,
      body,
    );
    const rules = await listSystemCoreRules();
    return NextResponse.json({
      rule: result.rule,
      syncedFiles: result.syncedFiles,
      rules,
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
    const result = await deleteSystemCoreRule(
      {
        organizationId: session.organizationId,
        userId: session.userId,
        role: session.role,
      },
      id,
    );
    const rules = await listSystemCoreRules();
    return NextResponse.json({
      deletedId: result.deletedId,
      syncedFiles: result.syncedFiles,
      rules,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
