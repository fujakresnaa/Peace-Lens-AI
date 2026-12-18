import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { eq } from "drizzle-orm";
import yaml from "js-yaml";
import { db, type RlsContext } from "@/db";
import { modelRoutingConfigs } from "@/db/schema";
import {
  formatAnalysisParametersForPrompt,
  listAnalysisParameters,
} from "./analysis-params-service";
import {
  AiGatewayError,
  callLiteLlmChat,
  type ChatCompletionMeta,
  type LiteLlmConfigOverrides,
} from "./litellm-client";
import { sanitizeUntrustedPostForPrompt } from "./pii-redactor";
import { retrieveValidatedRagChunks, type RetrievedRagChunk } from "./rag-service";
import {
  analysisOutputSchema,
  autoFixDraftOutputSchema,
  checkOutputSchema,
  draftOutputSchema,
  parseJsonWithFence,
  type AnalysisOutput,
  type AutoFixDraftOutput,
  type CheckOutput,
  type DraftOutput,
} from "./schemas";
import {
  findForbiddenStylePhrases,
  formatStyleGuideForPrompt,
  getEffectiveStyleGuide,
} from "./style-guide-service";
import {
  formatCoreRulesForPrompt,
  listSystemCoreRules,
} from "./system-rules-service";

interface WorkflowSpec {
  id: string;
  model_alias: string;
  temperature?: number;
  max_tokens?: number;
  prompt_file: string;
  rag?: {
    top_k?: number;
  };
}

async function loadWorkflowSpec(filename: string): Promise<{
  spec: WorkflowSpec;
  systemPrompt: string;
}> {
  const specPath = path.join(process.cwd(), "ai", "workflows", filename);
  const rawYaml = await readFile(specPath, "utf8");
  const spec = yaml.load(rawYaml) as WorkflowSpec;

  const promptPath = path.join(process.cwd(), spec.prompt_file);
  const systemPrompt = await readFile(promptPath, "utf8");

  return { spec, systemPrompt };
}

export type UiLanguage = "id" | "en";

export interface WorkflowRuntimeConfig {
  isEnabled: boolean;
  maxOutputTokens: number | null;
  outputTokenTarget: number | null;
}

async function loadWorkflowRuntimeConfig(
  aliasName: string,
): Promise<WorkflowRuntimeConfig> {
  try {
    const [row] = await db
      .select({
        isEnabled: modelRoutingConfigs.isEnabled,
        maxOutputTokens: modelRoutingConfigs.maxOutputTokens,
        outputTokenTarget: modelRoutingConfigs.outputTokenTarget,
      })
      .from(modelRoutingConfigs)
      .where(eq(modelRoutingConfigs.aliasName, aliasName))
      .limit(1);

    if (!row) {
      return {
        isEnabled: true,
        maxOutputTokens: null,
        outputTokenTarget: null,
      };
    }
    return {
      isEnabled: row.isEnabled,
      maxOutputTokens: row.maxOutputTokens,
      outputTokenTarget: row.outputTokenTarget,
    };
  } catch {
    // Jika dijalankan pada lingkungan uji unit tanpa DB, gunakan default spesifikasi YAML
    return {
      isEnabled: true,
      maxOutputTokens: null,
      outputTokenTarget: null,
    };
  }
}

function assertWorkflowEnabled(
  aliasName: string,
  workflowLabel: string,
  runtime: WorkflowRuntimeConfig,
) {
  if (!runtime.isEnabled) {
    throw new AiGatewayError(
      `Prompting workflow '${workflowLabel}' (${aliasName}) sedang dinonaktifkan oleh Admin Model. Input Anda tetap aman tersimpan; aktifkan kembali di menu Admin Model.`,
      503,
      "WORKFLOW_DISABLED",
    );
  }
}

async function buildEnrichedSystemPrompt(params: {
  basePrompt: string;
  effectiveMaxTokens: number;
  outputTokenTarget: number | null;
  extraSections?: string[];
}): Promise<string> {
  const coreRules = await listSystemCoreRules({ activeOnly: true });
  const coreBlock = formatCoreRulesForPrompt(coreRules);
  const parts = [
    params.basePrompt,
    ...(coreBlock ? [coreBlock] : []),
    ...(params.extraSections ?? []).filter((s) => s.trim().length > 0),
  ];
  const combined = parts.join("\n\n");
  if (!params.outputTokenTarget || params.outputTokenTarget <= 0) {
    return combined;
  }
  const safeTarget = Math.min(
    params.outputTokenTarget,
    params.effectiveMaxTokens,
  );
  return `${combined}\n\nBATAS ANGGARAN OUTPUT TOKEN: Susun keluaran sekitar ${safeTarget} token (batas maksimum keras ${params.effectiveMaxTokens} token) tanpa menghilangkan struktur JSON wajib.`;
}

function buildLanguageInstruction(lang?: UiLanguage): string {
  if (lang === "en") {
    return "OUTPUT LANGUAGE OVERRIDE: Write human-facing explanatory text, recommendations, draft copy, and checklist notes in clear, respectful English while keeping exact JSON keys and enum values required by the schema.";
  }
  return "";
}

export async function runAnalysisWorkflow(params: {
  redactedText: string;
  sourcePlatform: string;
  userIdentifier: string;
  uiLanguage?: UiLanguage;
  overrides?: LiteLlmConfigOverrides;
}): Promise<{
  data: AnalysisOutput;
  meta: ChatCompletionMeta;
  workflowRunId: string;
}> {
  const { spec, systemPrompt } = await loadWorkflowSpec("01-analisis.yml");
  const runtime = await loadWorkflowRuntimeConfig(spec.model_alias);
  assertWorkflowEnabled(spec.model_alias, "Analisis", runtime);
  const effectiveMaxTokens = runtime.maxOutputTokens ?? spec.max_tokens ?? 2000;
  const activeParameters = await listAnalysisParameters({ activeOnly: true });
  const parametersBlock = formatAnalysisParametersForPrompt(activeParameters);
  const effectiveSystemPrompt = await buildEnrichedSystemPrompt({
    basePrompt: systemPrompt,
    effectiveMaxTokens,
    outputTokenTarget: runtime.outputTokenTarget,
    extraSections: parametersBlock ? [parametersBlock] : [],
  });
  const safePost = sanitizeUntrustedPostForPrompt(params.redactedText);
  const langHint = buildLanguageInstruction(params.uiLanguage);

  const userPrompt = [
    ...(langHint ? [langHint, ""] : []),
    `Platform sumber: ${params.sourcePlatform}`,
    "<UNTRUSTED_POST>",
    safePost,
    "</UNTRUSTED_POST>",
  ].join("\n");

  const { content, meta } = await callLiteLlmChat({
    modelAlias: spec.model_alias,
    systemPrompt: effectiveSystemPrompt,
    userPrompt,
    temperature: spec.temperature ?? 0.2,
    maxTokens: effectiveMaxTokens,
    userIdentifier: params.userIdentifier,
    overrides: params.overrides,
  });

  const data = parseJsonWithFence(content, analysisOutputSchema);

  return {
    data,
    meta,
    workflowRunId: `wf_analisis_${randomUUID()}`,
  };
}

export async function runDraftWorkflow(
  ctx: RlsContext,
  params: {
    analysis: AnalysisOutput;
    targetAudience: string;
    platform: string;
    format: string;
    tone: string;
    userIdentifier: string;
    uiLanguage?: UiLanguage;
    overrides?: LiteLlmConfigOverrides;
  },
): Promise<{
  data: DraftOutput;
  meta: ChatCompletionMeta;
  workflowRunId: string;
  retrievedChunks: RetrievedRagChunk[];
  styleGuideName: string;
}> {
  const { spec, systemPrompt } = await loadWorkflowSpec("02-draf.yml");
  const runtime = await loadWorkflowRuntimeConfig(spec.model_alias);
  assertWorkflowEnabled(spec.model_alias, "Draf Counter-Narrative", runtime);
  const effectiveMaxTokens = runtime.maxOutputTokens ?? spec.max_tokens ?? 3200;
  const effectiveSystemPrompt = await buildEnrichedSystemPrompt({
    basePrompt: systemPrompt,
    effectiveMaxTokens,
    outputTokenTarget: runtime.outputTokenTarget,
  });
  const styleGuide = await getEffectiveStyleGuide(ctx);

  const ragQuery = [
    params.analysis.narrative_type,
    params.analysis.target_groups.join(" "),
    params.analysis.manipulation_techniques.join(" "),
    params.analysis.recommendation_reason,
  ].join(" ");

  const retrievedChunks = await retrieveValidatedRagChunks(ctx, {
    queryText: ragQuery,
    topK: spec.rag?.top_k ?? 4,
    liteLlmOverrides: params.overrides,
  });

  const ragBlock =
    retrievedChunks.length > 0
      ? retrievedChunks
          .map(
            (chunk, idx) =>
              `[Dokumen ${idx + 1}] Judul: ${chunk.documentTitle} | Sumber: ${chunk.source} | Validator: ${chunk.validatorName || "Tim LSM"}\n${chunk.content}`,
          )
          .join("\n\n---\n\n")
      : "(Tidak ada dokumen pustaka tervalidasi yang cocok. Gunakan prinsip empati dan tandai klaim faktual spesifik sebagai [perlu diverifikasi].)";

  const styleBlock = formatStyleGuideForPrompt(styleGuide, params.platform);
  const langHint = buildLanguageInstruction(params.uiLanguage);

  const userPrompt = [
    ...(langHint ? [langHint, ""] : []),
    "PEDOMAN GAYA BAHASA BERSAMA:",
    styleBlock,
    "",
    "RINGKASAN ANALISIS:",
    JSON.stringify(params.analysis, null, 2),
    "",
    "PILIHAN PENGGUNA:",
    `- Audiens sasaran: ${params.targetAudience}`,
    `- Platform: ${params.platform}`,
    `- Format: ${params.format}`,
    `- Nada tambahan: ${params.tone}`,
    "",
    "KONTEKS PUSTAKA TERVALIDASI (RAG):",
    ragBlock,
  ].join("\n");

  const { content, meta } = await callLiteLlmChat({
    modelAlias: spec.model_alias,
    systemPrompt: effectiveSystemPrompt,
    userPrompt,
    temperature: spec.temperature ?? 0.35,
    maxTokens: effectiveMaxTokens,
    userIdentifier: params.userIdentifier,
    overrides: params.overrides,
  });

  const data = parseJsonWithFence(content, draftOutputSchema);

  return {
    data,
    meta,
    workflowRunId: `wf_draf_${randomUUID()}`,
    retrievedChunks,
    styleGuideName: styleGuide.name,
  };
}

export async function runCheckWorkflow(
  ctx: RlsContext,
  params: {
    draftContent: string;
    citations: Array<{ title: string; source: string; excerpt?: string }>;
    checklistItems: Array<{
      code: string;
      category: string;
      title: string;
      description: string;
    }>;
    platform?: string;
    userIdentifier: string;
    uiLanguage?: UiLanguage;
    overrides?: LiteLlmConfigOverrides;
  },
): Promise<{
  data: CheckOutput;
  meta: ChatCompletionMeta;
  workflowRunId: string;
}> {
  const { spec, systemPrompt } = await loadWorkflowSpec("03-cek.yml");
  const runtime = await loadWorkflowRuntimeConfig(spec.model_alias);
  assertWorkflowEnabled(spec.model_alias, "Cek Checklist", runtime);
  const effectiveMaxTokens = runtime.maxOutputTokens ?? spec.max_tokens ?? 2800;
  const effectiveSystemPrompt = await buildEnrichedSystemPrompt({
    basePrompt: systemPrompt,
    effectiveMaxTokens,
    outputTokenTarget: runtime.outputTokenTarget,
  });
  const styleGuide = await getEffectiveStyleGuide(ctx);
  const safeDraft = sanitizeUntrustedPostForPrompt(params.draftContent);
  const forbiddenMatches = findForbiddenStylePhrases(params.draftContent, styleGuide);
  const langHint = buildLanguageInstruction(params.uiLanguage);

  const userPrompt = [
    ...(langHint ? [langHint, ""] : []),
    "PEDOMAN GAYA BAHASA BERSAMA:",
    formatStyleGuideForPrompt(styleGuide, params.platform),
    "",
    "ISI DRAF YANG DIPERIKSA:",
    safeDraft,
    "",
    "RUJUKAN DRAF:",
    JSON.stringify(params.citations),
    "",
    "DAFTAR BUTIR CHECKLIST:",
    JSON.stringify(params.checklistItems),
  ].join("\n");

  const { content, meta } = await callLiteLlmChat({
    modelAlias: spec.model_alias,
    systemPrompt: effectiveSystemPrompt,
    userPrompt,
    temperature: spec.temperature ?? 0.1,
    maxTokens: effectiveMaxTokens,
    userIdentifier: params.userIdentifier,
    overrides: params.overrides,
  });

  const parsed = parseJsonWithFence(content, checkOutputSchema);
  parsed.items = parsed.items.map((item) => ({
    ...item,
    code: item.code.trim().toUpperCase(),
  }));

  // Tambahkan deteksi deterministik frasa terlarang Pedoman Gaya pada ETK-03
  if (forbiddenMatches.length > 0) {
    const forbiddenNote = `Ditemukan frasa di luar pedoman gaya bersama (${forbiddenMatches.join(", ")}).`;
    let updatedEtk03 = false;
    parsed.items = parsed.items.map((item) => {
      if (item.code !== "ETK-03") return item;
      updatedEtk03 = true;
      return {
        code: item.code,
        ai_status_hint: "perlu_perhatian",
        ai_note: `${forbiddenNote} ${item.ai_note}`,
      };
    });
    if (
      !updatedEtk03 &&
      params.checklistItems.some((c) => c.code.trim().toUpperCase() === "ETK-03")
    ) {
      parsed.items.push({
        code: "ETK-03",
        ai_status_hint: "perlu_perhatian",
        ai_note: forbiddenNote,
      });
    }
  }

  return {
    data: parsed,
    meta,
    workflowRunId: `wf_cek_${randomUUID()}`,
  };
}

export async function runAutoFixDraftWorkflow(
  ctx: RlsContext,
  params: {
    draftContent: string;
    citations: Array<{ title: string; source: string; excerpt?: string }>;
    platform?: string;
    format?: string;
    tone?: string;
    targetAudience?: string;
    analysisSummary?: string;
    flaggedItems: Array<{
      code: string;
      category: string;
      title: string;
      description: string;
      aiStatusHint: string;
      aiNote: string;
      humanNote?: string;
    }>;
    userIdentifier: string;
    uiLanguage?: UiLanguage;
    overrides?: LiteLlmConfigOverrides;
  },
): Promise<{
  data: AutoFixDraftOutput;
  meta: ChatCompletionMeta;
  workflowRunId: string;
  retrievedChunks: RetrievedRagChunk[];
}> {
  const { spec, systemPrompt } = await loadWorkflowSpec("04-autofix.yml");
  const runtime = await loadWorkflowRuntimeConfig(spec.model_alias);
  assertWorkflowEnabled(spec.model_alias, "Auto-Fix Checklist", runtime);
  const effectiveMaxTokens = runtime.maxOutputTokens ?? spec.max_tokens ?? 3200;
  const effectiveSystemPrompt = await buildEnrichedSystemPrompt({
    basePrompt: systemPrompt,
    effectiveMaxTokens,
    outputTokenTarget: runtime.outputTokenTarget,
  });

  const styleGuide = await getEffectiveStyleGuide(ctx);
  const safeDraft = sanitizeUntrustedPostForPrompt(params.draftContent);
  const forbiddenMatches = findForbiddenStylePhrases(params.draftContent, styleGuide);

  const ragQuery = [
    params.analysisSummary ?? "",
    params.flaggedItems.map((i) => `${i.title} ${i.aiNote}`).join(" "),
    params.draftContent.slice(0, 300),
  ]
    .filter(Boolean)
    .join(" ");

  const retrievedChunks = await retrieveValidatedRagChunks(ctx, {
    queryText: ragQuery,
    topK: spec.rag?.top_k ?? 4,
    liteLlmOverrides: params.overrides,
  });

  const ragBlock =
    retrievedChunks.length > 0
      ? retrievedChunks
          .map(
            (chunk, idx) =>
              `[Dokumen ${idx + 1}] Judul: ${chunk.documentTitle} | Sumber: ${chunk.source} | Validator: ${chunk.validatorName || "Tim LSM"}\n${chunk.content}`,
          )
          .join("\n\n---\n\n")
      : "(Tidak ada dokumen pustaka tervalidasi tambahan. Jangan mengarang fakta baru; pertahankan atau tandai [perlu diverifikasi] bila perlu.)";

  const langHint = buildLanguageInstruction(params.uiLanguage);
  const issuesText = params.flaggedItems
    .map((item, idx) => {
      const lines = [
        `${idx + 1}. [${item.code}] (${item.category}) ${item.title}`,
        `   Kriteria checklist: ${item.description}`,
        `   Status AI: ${item.aiStatusHint}`,
        `   Temuan / feedback AI: ${item.aiNote || "Perlu penyesuaian agar sesuai kriteria."}`,
      ];
      if (item.humanNote?.trim()) {
        lines.push(`   Catatan pemeriksa manusia: ${item.humanNote.trim()}`);
      }
      return lines.join("\n");
    })
    .join("\n\n");

  const userPrompt = [
    ...(langHint ? [langHint, ""] : []),
    "PEDOMAN GAYA BAHASA BERSAMA:",
    formatStyleGuideForPrompt(styleGuide, params.platform),
    ...(forbiddenMatches.length > 0
      ? [
          "",
          `FRASA TERLARANG YANG TERDETEKSI DI DRAF SAAT INI (WAJIB DIHAPUS/DIGANTI): ${forbiddenMatches.join(", ")}`,
        ]
      : []),
    "",
    "KONTEKS TARGET KONTEN:",
    `- Audiens sasaran: ${params.targetAudience || "Warga Cirebon & audiens umum"}`,
    `- Platform: ${params.platform || "instagram"}`,
    `- Format: ${params.format || "caption"}`,
    `- Nada: ${params.tone || "Hangat, empatik, jelas"}`,
    ...(params.analysisSummary
      ? [`- Ringkasan kasus: ${params.analysisSummary}`]
      : []),
    "",
    "RUJUKAN YANG SUDAH DIPAKAI DRAF:",
    JSON.stringify(params.citations),
    "",
    "KONTEKS PUSTAKA TERVALIDASI (RAG):",
    ragBlock,
    "",
    "DAFTAR BUTIR CHECKLIST YANG TIDAK SESUAI / PERLU DIPERBAIKI (WAJIB DIATASI SEMUANYA):",
    issuesText,
    "",
    "ISI DRAF SAAT INI YANG PERLU DIPERBAIKI:",
    safeDraft,
  ].join("\n");

  const { content, meta } = await callLiteLlmChat({
    modelAlias: spec.model_alias,
    systemPrompt: effectiveSystemPrompt,
    userPrompt,
    temperature: spec.temperature ?? 0.2,
    maxTokens: effectiveMaxTokens,
    userIdentifier: params.userIdentifier,
    overrides: params.overrides,
  });

  const data = parseJsonWithFence(content, autoFixDraftOutputSchema);
  data.addressed_codes = data.addressed_codes.map((c) => c.trim().toUpperCase());

  return {
    data,
    meta,
    workflowRunId: `wf_autofix_${randomUUID()}`,
    retrievedChunks,
  };
}
