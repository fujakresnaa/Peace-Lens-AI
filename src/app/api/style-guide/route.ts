import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/http-error";
import { requireSession } from "@/lib/session";
import {
  getEffectiveStyleGuide,
  getStyleGuideSettings,
  upsertStyleGuide,
} from "@/lib/style-guide-service";

const styleGuideUpdateSchema = z.object({
  scope: z.enum(["global", "organization"]),
  name: z.string().min(3, "Nama pedoman minimal 3 karakter.").max(160),
  voiceSummary: z.string().min(3, "Karakter suara wajib diisi.").max(3000),
  structureRules: z.string().min(3, "Aturan struktur wajib diisi.").max(3000),
  platformRules: z.record(z.string(), z.string()).default({}),
  forbiddenPhrases: z.array(z.string().min(1).max(120)).max(50).default([]),
  preferredPhrases: z
    .array(
      z.object({
        avoid: z.string().min(1).max(160),
        use: z.string().min(1).max(160),
      }),
    )
    .max(50)
    .default([]),
  sampleExamples: z.string().max(4000).default(""),
  isActive: z.boolean().optional(),
});

export async function GET() {
  try {
    const session = await requireSession(["admin", "editor", "reviewer"]);
    const ctx = {
      organizationId: session.organizationId,
      userId: session.userId,
      role: session.role,
    };
    const [settings, effective] = await Promise.all([
      getStyleGuideSettings(ctx),
      getEffectiveStyleGuide(ctx),
    ]);

    return NextResponse.json({ settings, effective });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PUT(request: Request) {
  try {
    const session = await requireSession(["admin", "reviewer"]);
    const body = styleGuideUpdateSchema.parse(await request.json());

    const ctx = {
      organizationId: session.organizationId,
      userId: session.userId,
      role: session.role,
    };

    const saved = await upsertStyleGuide(ctx, body);
    const [settings, effective] = await Promise.all([
      getStyleGuideSettings(ctx),
      getEffectiveStyleGuide(ctx),
    ]);

    return NextResponse.json({ saved, settings, effective });
  } catch (err) {
    return handleApiError(err);
  }
}
