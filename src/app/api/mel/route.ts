import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/http-error";
import { getMelDashboardData } from "@/lib/mel-service";
import { requireSession } from "@/lib/session";

export async function GET() {
  try {
    const session = await requireSession(["admin", "editor", "reviewer"]);
    const data = await getMelDashboardData({
      organizationId: session.organizationId,
      userId: session.userId,
      role: session.role,
    });
    return NextResponse.json(data);
  } catch (err) {
    return handleApiError(err);
  }
}
