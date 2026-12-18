import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { AnalysisParameterError } from "./analysis-params-service";
import { AppWorkflowError } from "./case-service";
import { ChecklistTemplateError } from "./checklist-service";
import { ContextDocumentError } from "./context-service";
import { AiGatewayError } from "./litellm-client";
import { ModelRoutingError } from "./model-routing";
import { ForbiddenError, UnauthorizedError } from "./session";
import { SystemCoreRuleError } from "./system-rules-service";

export function handleApiError(err: unknown) {
  if (err instanceof UnauthorizedError || err instanceof ForbiddenError) {
    return NextResponse.json(
      { error: err.message },
      { status: err.statusCode },
    );
  }
  if (
    err instanceof AiGatewayError ||
    err instanceof AnalysisParameterError ||
    err instanceof AppWorkflowError ||
    err instanceof ChecklistTemplateError ||
    err instanceof ContextDocumentError ||
    err instanceof ModelRoutingError ||
    err instanceof SystemCoreRuleError
  ) {
    return NextResponse.json(
      { error: err.message, code: err.errorCode },
      { status: err.statusCode },
    );
  }
  if (err instanceof ZodError) {
    return NextResponse.json(
      {
        error: "Data masukan atau keluaran tidak sesuai skema yang diharapkan.",
        details: err.flatten(),
      },
      { status: 400 },
    );
  }

  const causeMessage =
    err instanceof Error && err.cause instanceof Error ? err.cause.message : "";
  const message =
    err instanceof Error ? err.message : "Terjadi kesalahan pada server.";
  if (
    message.includes("CHECKLIST_INCOMPLETE") ||
    causeMessage.includes("CHECKLIST_INCOMPLETE")
  ) {
    return NextResponse.json(
      {
        error: causeMessage || message,
        code: "CHECKLIST_INCOMPLETE",
      },
      { status: 422 },
    );
  }

  console.error("[API Error]", err);
  return NextResponse.json(
    { error: "Terjadi kendala server. Data Anda tetap aman tersimpan." },
    { status: 500 },
  );
}
