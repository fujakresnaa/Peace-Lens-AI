import { NextResponse } from "next/server";
import { z } from "zod";
import {
  ANALYSIS_BADGE_TONES,
  ANALYSIS_PARAMETER_GROUPS,
  createAnalysisParameter,
  listAnalysisParameters,
} from "@/lib/analysis-params-service";
import { handleApiError } from "@/lib/http-error";
import { requireSession } from "@/lib/session";

const createParameterSchema = z.object({
  parameterGroup: z.enum(ANALYSIS_PARAMETER_GROUPS),
  code: z.string().min(2).max(24),
  labelId: z.string().min(2).max(160),
  labelEn: z.string().max(160).optional(),
  criteriaId: z.string().min(6).max(1000),
  criteriaEn: z.string().max(1000).optional(),
  badgeTone: z.enum(ANALYSIS_BADGE_TONES).optional(),
  sortOrder: z.number().int().min(0).max(999).optional(),
  isActive: z.boolean().optional(),
});

export async function GET() {
  try {
    await requireSession(["admin", "editor", "reviewer"]);
    const parameters = await listAnalysisParameters();
    return NextResponse.json({ parameters });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireSession(["admin"]);
    const body = createParameterSchema.parse(await request.json());
    const result = await createAnalysisParameter(
      {
        organizationId: session.organizationId,
        userId: session.userId,
        role: session.role,
      },
      body,
    );
    const parameters = await listAnalysisParameters();
    return NextResponse.json(
      {
        parameter: result.parameter,
        syncedFiles: result.syncedFiles,
        parameters,
      },
      { status: 201 },
    );
  } catch (err) {
    return handleApiError(err);
  }
}
