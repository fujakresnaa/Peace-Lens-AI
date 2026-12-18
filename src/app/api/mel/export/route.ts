import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/http-error";
import { exportMelCsv } from "@/lib/mel-service";
import { requireSession } from "@/lib/session";

export async function GET(request: Request) {
  try {
    const session = await requireSession(["admin", "editor", "reviewer"]);
    const url = new URL(request.url);
    const rawType = url.searchParams.get("type");
    const type =
      rawType === "cases" || rawType === "surveys" ? rawType : "summary";

    const result = await exportMelCsv(
      {
        organizationId: session.organizationId,
        userId: session.userId,
        role: session.role,
      },
      type,
    );

    return new NextResponse(result.csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${result.filename}"`,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
