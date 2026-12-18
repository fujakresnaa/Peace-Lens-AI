import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/http-error";
import {
  getAdminModelOverview,
  updateModelRouteConfig,
} from "@/lib/model-routing";
import { requireSession } from "@/lib/session";

const updateModelRouteSchema = z.object({
  aliasName: z.enum(["analysis-model", "draft-model", "check-model"]),
  primaryModel: z.string().min(2).max(120),
  fallbackOrder: z.array(z.string().min(2).max(120)).max(5),
  isEnabled: z.boolean().optional(),
  maxOutputTokens: z.number().int().min(128).max(16384).optional(),
  outputTokenTarget: z.number().int().min(64).max(16384).nullable().optional(),
});

export async function GET() {
  try {
    const session = await requireSession(["admin"]);
    const overview = await getAdminModelOverview({
      organizationId: session.organizationId,
      userId: session.userId,
      role: session.role,
    });
    return NextResponse.json(overview);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request: Request) {
  try {
    const session = await requireSession(["admin"]);
    const body = updateModelRouteSchema.parse(await request.json());

    const result = await updateModelRouteConfig(
      {
        organizationId: session.organizationId,
        userId: session.userId,
        role: session.role,
      },
      body,
    );

    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err);
  }
}
