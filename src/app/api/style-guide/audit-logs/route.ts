import { NextResponse } from "next/server";
import { listAiStandardsAuditLogs } from "@/lib/ai-standards-audit";
import { handleApiError } from "@/lib/http-error";
import { requireSession } from "@/lib/session";

export async function GET(request: Request) {
  try {
    const session = await requireSession(["admin", "editor", "reviewer"]);
    const url = new URL(request.url);
    const rawLimit = Number(url.searchParams.get("limit") || "120");
    const limit = Number.isFinite(rawLimit) ? rawLimit : 120;
    const logs = await listAiStandardsAuditLogs(
      {
        organizationId: session.organizationId,
        userId: session.userId,
        role: session.role,
      },
      limit,
    );
    return NextResponse.json({ logs });
  } catch (err) {
    return handleApiError(err);
  }
}
