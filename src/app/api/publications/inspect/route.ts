import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/http-error";
import { inspectPublicationLink } from "@/lib/link-metadata";
import { requireSession } from "@/lib/session";

const inspectSchema = z.object({
  url: z.string().url("Masukkan tautan URL yang valid.").max(500),
});

export async function POST(request: Request) {
  try {
    await requireSession(["admin", "editor", "reviewer"]);
    const body = inspectSchema.parse(await request.json());
    const metadata = await inspectPublicationLink(body.url, { timeoutMs: 5500 });
    return NextResponse.json({ metadata });
  } catch (err) {
    return handleApiError(err);
  }
}
