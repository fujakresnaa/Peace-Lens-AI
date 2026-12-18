import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/http-error";
import { requireSession } from "@/lib/session";
import {
  createSystemCoreRule,
  listSystemCoreRules,
} from "@/lib/system-rules-service";

const createRuleSchema = z.object({
  code: z.string().min(3).max(16),
  domainId: z.string().min(3).max(120),
  domainEn: z.string().max(120).optional(),
  ruleId: z.string().min(10).max(1200),
  ruleEn: z.string().max(1200).optional(),
  sortOrder: z.number().int().min(0).max(999).optional(),
  isActive: z.boolean().optional(),
});

export async function GET() {
  try {
    await requireSession(["admin", "editor", "reviewer"]);
    const rules = await listSystemCoreRules();
    return NextResponse.json({ rules });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireSession(["admin"]);
    const body = createRuleSchema.parse(await request.json());
    const result = await createSystemCoreRule(
      {
        organizationId: session.organizationId,
        userId: session.userId,
        role: session.role,
      },
      body,
    );
    const rules = await listSystemCoreRules();
    return NextResponse.json(
      { rule: result.rule, syncedFiles: result.syncedFiles, rules },
      { status: 201 },
    );
  } catch (err) {
    return handleApiError(err);
  }
}
