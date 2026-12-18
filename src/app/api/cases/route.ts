import { NextResponse } from "next/server";
import { z } from "zod";
import { createRedactedCase, listCasesForOrg } from "@/lib/case-service";
import { handleApiError } from "@/lib/http-error";
import { requireSession } from "@/lib/session";

const createCaseSchema = z.object({
  title: z.string().min(3).max(160),
  sourcePlatform: z
    .enum(["instagram", "tiktok", "facebook", "x", "whatsapp", "lainnya"])
    .default("lainnya"),
  rawText: z.string().min(10).max(8000),
});

export async function GET(request: Request) {
  try {
    const session = await requireSession(["admin", "editor", "reviewer"]);
    const url = new URL(request.url);
    const onlyDeleted = url.searchParams.get("onlyDeleted") === "1";
    const includeDeleted = url.searchParams.get("includeDeleted") === "1";
    const items = await listCasesForOrg(
      {
        organizationId: session.organizationId,
        userId: session.userId,
        role: session.role,
      },
      { onlyDeleted, includeDeleted },
    );
    return NextResponse.json({ cases: items });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireSession(["admin", "editor", "reviewer"]);
    const body = createCaseSchema.parse(await request.json());

    const created = await createRedactedCase(
      {
        organizationId: session.organizationId,
        userId: session.userId,
        role: session.role,
      },
      body,
    );

    return NextResponse.json({ caseItem: created }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
