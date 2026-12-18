import { NextResponse } from "next/server";
import { readContextDocumentFile } from "@/lib/context-service";
import { handleApiError } from "@/lib/http-error";
import { requireSession } from "@/lib/session";

const SAFE_MIME_BY_EXT: Record<string, string> = {
  ".pdf": "application/pdf",
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/plain; charset=utf-8",
  ".csv": "text/csv; charset=utf-8",
  ".docx":
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
};

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const session = await requireSession(["admin", "editor", "reviewer"]);
    const { id } = await context.params;
    const url = new URL(request.url);
    const wantsInline = url.searchParams.get("inline") === "1";

    const fileData = await readContextDocumentFile(
      {
        organizationId: session.organizationId,
        userId: session.userId,
        role: session.role,
      },
      id,
    );

    const safeTitle = fileData.document.title
      .replace(/[^a-zA-Z0-9._-]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60);

    const ext = fileData.ext.toLowerCase();
    const safeMime =
      SAFE_MIME_BY_EXT[ext] ??
      fileData.document.mimeType ??
      "application/octet-stream";

    // Hanya ekstensi aman yang boleh ditampilkan inline di browser
    const allowInline =
      wantsInline && (ext === ".pdf" || ext === ".txt" || ext === ".md" || ext === ".csv");
    const dispositionType = allowInline ? "inline" : "attachment";
    const responseMime =
      allowInline && (ext === ".md" || ext === ".csv")
        ? "text/plain; charset=utf-8"
        : safeMime;

    return new NextResponse(new Uint8Array(fileData.buffer), {
      status: 200,
      headers: {
        "Content-Type": responseMime,
        "Content-Disposition": `${dispositionType}; filename="${safeTitle || "dokumen"}${fileData.ext}"`,
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
