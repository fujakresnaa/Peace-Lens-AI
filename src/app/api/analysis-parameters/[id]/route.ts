import { NextResponse } from "next/server";
import { z } from "zod";
import {
  ANALYSIS_BADGE_TONES,
  deleteAnalysisParameter,
  listAnalysisParameters,
  updateAnalysisParameter,
} from "@/lib/analysis-params-service";
import { handleApiError } from "@/lib/http-error";
import { requireSession } from "@/lib/session";

const updateParameterSchema = z.object({
  code: z.string().min(2).max(24).optional(),
  labelId: z.string().min(2).max(160).optional(),
  labelEn: z.string().max(160).optional(),
  criteriaId: z.string().min(6).max(1000).optional(),
  criteriaEn: z.string().max(1000).optional(),
  badgeTone: z.enum(ANALYSIS_BADGE_TONES).optional(),
  sortOrder: z.number().int().min(0).max(999).optional(),
  isActive: z.boolean().optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const session = await requireSession(["admin"]);
    const { id } = await context.params;
    const body = updateParameterSchema.parse(await request.json());
    const result = await updateAnalysisParameter(
      {
        organizationId: session.organizationId,
        userId: session.userId,
        role: session.role,
      },
      id,
      body,
    );
    const parameters = await listAnalysisParameters();
    return NextResponse.json({
      parameter: result.parameter,
      syncedFiles: result.syncedFiles,
      parameters,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const session = await requireSession(["admin"]);
    const { id } = await context.params;
    const result = await deleteAnalysisParameter(
      {
        organizationId: session.organizationId,
        userId: session.userId,
        role: session.role,
      },
      id,
    );
    const parameters = await listAnalysisParameters();
    return NextResponse.json({
      deletedId: result.deletedId,
      syncedFiles: result.syncedFiles,
      parameters,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
