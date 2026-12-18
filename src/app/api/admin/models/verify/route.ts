import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/http-error";
import { probeAllConfiguredModels } from "@/lib/model-routing";
import { requireSession } from "@/lib/session";

export const maxDuration = 30;

export async function POST() {
  try {
    await requireSession(["admin"]);
    const probe = await probeAllConfiguredModels();
    return NextResponse.json({
      reachable: probe.litellm.reachable,
      models: probe.litellm.models,
      message: probe.litellm.message,
      providerQuotas: probe.providerQuotas,
      modelProbes: probe.modelProbes,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
