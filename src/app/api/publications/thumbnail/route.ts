import { NextResponse } from "next/server";
import { assertSafePublicUrl } from "@/lib/link-metadata";
import { requireSession } from "@/lib/session";

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export async function GET(request: Request) {
  try {
    await requireSession(["admin", "editor", "reviewer"]);
    const url = new URL(request.url);
    const target = url.searchParams.get("url");
    if (!target) {
      return new NextResponse("Missing url", { status: 400 });
    }

    const safeTarget = await assertSafePublicUrl(target);
    const imgRes = await fetch(safeTarget.toString(), {
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; PeaceLensBot/1.0)",
        Accept: "image/avif,image/webp,image/png,image/jpeg,*/*;q=0.8",
      },
      redirect: "follow",
      signal: AbortSignal.timeout(6000),
    });

    if (!imgRes.ok) {
      return new NextResponse("Image unavailable", { status: 404 });
    }

    const contentType = (imgRes.headers.get("content-type") || "").toLowerCase();
    // Blokir SVG untuk menghindari potensi script aktif dari pihak eksternal
    if (!contentType.startsWith("image/") || contentType.includes("svg")) {
      return new NextResponse("Unsupported media type", { status: 415 });
    }

    const arrayBuf = await imgRes.arrayBuffer();
    if (arrayBuf.byteLength === 0 || arrayBuf.byteLength > MAX_IMAGE_BYTES) {
      return new NextResponse("Invalid image size", { status: 413 });
    }

    return new NextResponse(new Uint8Array(arrayBuf), {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "private, max-age=3600",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new NextResponse("Failed to load thumbnail", { status: 404 });
  }
}
