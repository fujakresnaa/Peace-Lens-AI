import { NextResponse } from "next/server";
import { z } from "zod";
import { recordManualPublication } from "@/lib/case-service";
import { handleApiError } from "@/lib/http-error";
import { inspectPublicationLink } from "@/lib/link-metadata";
import { TARGET_PLATFORMS } from "@/lib/schemas";
import { requireSession } from "@/lib/session";

const publicationSchema = z.object({
  draftVersionId: z.string().uuid(),
  platform: z.enum(TARGET_PLATFORMS),
  publishedUrl: z
    .string()
    .url("Tautan terbit harus berupa URL valid (mis. https://instagram.com/...)")
    .max(500),
  publishedAt: z.string().datetime().optional(),
  reachCount: z.coerce.number().int().min(0).max(100_000_000).default(0),
  engagementCount: z.coerce.number().int().min(0).max(100_000_000).default(0),
  likesCount: z.coerce.number().int().min(0).max(100_000_000).optional(),
  commentsCount: z.coerce.number().int().min(0).max(100_000_000).optional(),
  previewTitle: z.string().max(260).optional(),
  thumbnailUrl: z.string().url().max(1000).nullable().optional(),
  metadataStatus: z
    .enum(["fetched", "partial", "restricted", "error", "manual"])
    .optional(),
  metadataNote: z.string().max(400).optional(),
  notes: z.string().max(1000).optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const session = await requireSession(["admin", "editor", "reviewer"]);
    const { id } = await context.params;
    const body = publicationSchema.parse(await request.json());

    let likesCount = body.likesCount ?? 0;
    let commentsCount = body.commentsCount ?? 0;
    let reachCount = body.reachCount;
    let previewTitle = body.previewTitle ?? "";
    let thumbnailUrl = body.thumbnailUrl ?? null;
    let metadataStatus = body.metadataStatus;
    let metadataNote = body.metadataNote ?? "";
    let metadataFetchedAt: Date | null = metadataStatus ? new Date() : null;

    // Jika client belum men-inspect URL, otomatis ambil thumbnail + likes + comments saat simpan
    if (!metadataStatus) {
      const inspected = await inspectPublicationLink(body.publishedUrl, {
        timeoutMs: 3500,
      });
      thumbnailUrl = inspected.thumbnailUrl;
      previewTitle = inspected.title ?? "";
      if (likesCount === 0 && inspected.likesCount !== null) {
        likesCount = inspected.likesCount;
      }
      if (commentsCount === 0 && inspected.commentsCount !== null) {
        commentsCount = inspected.commentsCount;
      }
      if (reachCount === 0 && inspected.viewsCount !== null) {
        reachCount = inspected.viewsCount;
      }
      metadataStatus = inspected.status;
      metadataNote = inspected.note;
      metadataFetchedAt = new Date();
    }

    const publication = await recordManualPublication(
      {
        organizationId: session.organizationId,
        userId: session.userId,
        role: session.role,
      },
      {
        caseId: id,
        draftVersionId: body.draftVersionId,
        platform: body.platform,
        publishedUrl: body.publishedUrl,
        publishedAt: body.publishedAt ? new Date(body.publishedAt) : new Date(),
        reachCount,
        engagementCount: body.engagementCount,
        likesCount,
        commentsCount,
        previewTitle,
        thumbnailUrl,
        metadataStatus,
        metadataNote,
        metadataFetchedAt,
        notes: body.notes,
      },
    );

    return NextResponse.json({ publication }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
