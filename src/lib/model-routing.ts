import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { asc, desc, eq } from "drizzle-orm";
import yaml from "js-yaml";
import { db, withRlsContext, type RlsContext } from "@/db";
import { auditLogs, modelRoutingConfigs, modelUsageLogs } from "@/db/schema";

export class ModelRoutingError extends Error {
  readonly statusCode: number;
  readonly errorCode: string;

  constructor(message: string, statusCode: number, errorCode: string) {
    super(message);
    this.statusCode = statusCode;
    this.errorCode = errorCode;
  }
}

export interface LiteLlmDeployment {
  model_name: string;
  litellm_params: {
    model: string;
    api_key?: string;
    rpm?: number;
    max_parallel_requests?: number;
    [key: string]: unknown;
  };
}

export interface LiteLlmConfigDoc {
  model_list: LiteLlmDeployment[];
  router_settings: {
    fallbacks?: Array<Record<string, string[]>>;
    [key: string]: unknown;
  };
  general_settings?: Record<string, unknown>;
}

const WORKFLOW_ALIAS_SET = new Set([
  "analysis-model",
  "draft-model",
  "check-model",
]);

export function getLiteLlmConfigPath(): string {
  return (
    process.env.LITELLM_CONFIG_PATH ||
    path.join(process.cwd(), "litellm", "config.yaml")
  );
}

const DEFAULT_LITELLM_FALLBACK_DOC: LiteLlmConfigDoc = {
  model_list: [
    {
      model_name: "analysis-model",
      litellm_params: {
        model: "os.environ/GROQ_FALLBACK_MODEL",
        api_key: "os.environ/GROQ_API_KEY",
      },
    },
    {
      model_name: "draft-model",
      litellm_params: {
        model: "os.environ/GROQ_FALLBACK_MODEL",
        api_key: "os.environ/GROQ_API_KEY",
      },
    },
    {
      model_name: "check-model",
      litellm_params: {
        model: "os.environ/GROQ_QWEN_MODEL",
        api_key: "os.environ/GROQ_API_KEY",
      },
    },
    {
      model_name: "fallback-groq-oss",
      litellm_params: {
        model: "os.environ/GROQ_FALLBACK_MODEL",
        api_key: "os.environ/GROQ_API_KEY",
        rpm: 30,
        max_parallel_requests: 4,
      },
    },
    {
      model_name: "fallback-groq-20b",
      litellm_params: {
        model: "os.environ/GROQ_FAST_MODEL",
        api_key: "os.environ/GROQ_API_KEY",
        rpm: 30,
        max_parallel_requests: 4,
      },
    },
    {
      model_name: "fallback-groq-qwen",
      litellm_params: {
        model: "os.environ/GROQ_QWEN_MODEL",
        api_key: "os.environ/GROQ_API_KEY",
        rpm: 30,
        max_parallel_requests: 4,
      },
    },
    {
      model_name: "fallback-openrouter-nvidia",
      litellm_params: {
        model: "os.environ/OPENROUTER_NVIDIA_MODEL",
        api_key: "os.environ/OPENROUTER_API_KEY",
        rpm: 20,
        max_parallel_requests: 4,
      },
    },
    {
      model_name: "fallback-openrouter-lightning",
      litellm_params: {
        model: "os.environ/OPENROUTER_LIGHTNING_MODEL",
        api_key: "os.environ/OPENROUTER_API_KEY",
        rpm: 20,
        max_parallel_requests: 4,
      },
    },
    {
      model_name: "fallback-openrouter-glm",
      litellm_params: {
        model: "os.environ/OPENROUTER_GLM_MODEL",
        api_key: "os.environ/OPENROUTER_API_KEY",
        rpm: 20,
        max_parallel_requests: 4,
      },
    },
    {
      model_name: "fallback-openrouter-gemma",
      litellm_params: {
        model: "os.environ/OPENROUTER_FALLBACK_MODEL",
        api_key: "os.environ/OPENROUTER_API_KEY",
        rpm: 15,
        max_parallel_requests: 3,
      },
    },
    {
      model_name: "fallback-openrouter-gemma-fast",
      litellm_params: {
        model: "os.environ/OPENROUTER_FAST_MODEL",
        api_key: "os.environ/OPENROUTER_API_KEY",
        rpm: 20,
        max_parallel_requests: 4,
      },
    },
    {
      model_name: "primary-gemini-flash",
      litellm_params: {
        model: "os.environ/GEMINI_FLASH_MODEL",
        api_key: "os.environ/GEMINI_API_KEY",
        rpm: 10,
        max_parallel_requests: 4,
      },
    },
    {
      model_name: "primary-gemini-flash-lite",
      litellm_params: {
        model: "os.environ/GEMINI_FLASH_LITE_MODEL",
        api_key: "os.environ/GEMINI_API_KEY",
        rpm: 15,
        max_parallel_requests: 5,
      },
    },
    {
      model_name: "embedding-model",
      litellm_params: {
        model: "os.environ/OPENROUTER_EMBEDDING_MODEL",
        api_key: "os.environ/OPENROUTER_API_KEY",
      },
    },
  ],
  router_settings: {
    routing_strategy: "least-busy",
    fallbacks: [],
  },
};

export async function readLiteLlmConfig(
  configPath = getLiteLlmConfigPath(),
): Promise<LiteLlmConfigDoc> {
  const raw = await readFile(configPath, "utf8");
  const parsed = yaml.load(raw) as LiteLlmConfigDoc;
  if (!parsed || !Array.isArray(parsed.model_list)) {
    throw new ModelRoutingError(
      "Format litellm/config.yaml tidak valid.",
      500,
      "INVALID_LITELLM_CONFIG",
    );
  }
  return parsed;
}

export async function readLiteLlmConfigSafe(
  preferredPath = getLiteLlmConfigPath(),
): Promise<{
  doc: LiteLlmConfigDoc;
  configSource: string;
  configWarning: string | null;
}> {
  const candidates = Array.from(
    new Set([
      preferredPath,
      path.join(process.cwd(), "litellm", "config.yaml"),
      path.join(process.cwd(), "litellm-default", "config.yaml"),
    ]),
  );

  let lastError = "";
  for (const candidatePath of candidates) {
    try {
      const doc = await readLiteLlmConfig(candidatePath);
      const isPrimary = candidatePath === preferredPath;
      return {
        doc,
        configSource: candidatePath,
        configWarning: isPrimary
          ? null
          : `Berkas '${preferredPath}' tidak terbaca (${lastError || "tidak ditemukan"}); menggunakan cadangan '${candidatePath}'.`,
      };
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
    }
  }

  return {
    doc: structuredClone(DEFAULT_LITELLM_FALLBACK_DOC),
    configSource: "builtin-fallback",
    configWarning: `Berkas konfigurasi LiteLLM ('${preferredPath}') tidak dapat dibaca (${lastError || "ENOENT"}). Menampilkan daftar model bawaan; pastikan folder './litellm/config.yaml' tersedia dan terbaca oleh container.`,
  };
}

export function extractAvailableCandidateModels(
  doc: LiteLlmConfigDoc,
): Array<{ name: string; envBinding: string; rpm: number | null }> {
  return doc.model_list
    .filter(
      (item) =>
        !WORKFLOW_ALIAS_SET.has(item.model_name) &&
        item.model_name !== "embedding-model",
    )
    .map((item) => ({
      name: item.model_name,
      envBinding: String(item.litellm_params?.model ?? ""),
      rpm:
        typeof item.litellm_params?.rpm === "number"
          ? item.litellm_params.rpm
          : null,
    }));
}

export function applyRoutingToLiteLlmConfig(
  doc: LiteLlmConfigDoc,
  routes: Array<{
    aliasName: string;
    primaryModel: string;
    fallbackOrder: string[];
  }>,
): LiteLlmConfigDoc {
  const candidateMap = new Map(
    doc.model_list
      .filter((item) => !WORKFLOW_ALIAS_SET.has(item.model_name))
      .map((item) => [item.model_name, item]),
  );

  const nextModelList = doc.model_list.map((entry) => {
    if (!WORKFLOW_ALIAS_SET.has(entry.model_name)) {
      return entry;
    }
    const route = routes.find((r) => r.aliasName === entry.model_name);
    if (!route) return entry;
    const targetCandidate = candidateMap.get(route.primaryModel);
    if (!targetCandidate) return entry;

    return {
      model_name: entry.model_name,
      litellm_params: { ...targetCandidate.litellm_params },
    };
  });

  const nextFallbacks = routes.map((r) => ({
    [r.aliasName]: r.fallbackOrder,
  }));

  return {
    ...doc,
    model_list: nextModelList,
    router_settings: {
      ...(doc.router_settings ?? {}),
      fallbacks: nextFallbacks,
    },
  };
}

export async function checkLiteLlmHealth(): Promise<{
  reachable: boolean;
  statusText: string;
}> {
  const baseUrl = (process.env.LITELLM_BASE_URL || "").replace(/\/+$/, "");
  if (!baseUrl) {
    return {
      reachable: false,
      statusText: "LITELLM_BASE_URL belum dikonfigurasi",
    };
  }

  try {
    const res = await fetch(`${baseUrl}/health/liveliness`, {
      signal: AbortSignal.timeout(3000),
    });
    if (res.ok) {
      return { reachable: true, statusText: "LiteLLM aktif dan siap merutekan" };
    }
    return { reachable: false, statusText: `HTTP ${res.status}` };
  } catch {
    return {
      reachable: false,
      statusText: "LiteLLM belum berjalan atau tidak terjangkau dari server ini",
    };
  }
}

export async function getLiteLlmLiveModels(): Promise<{
  reachable: boolean;
  models: string[];
  message: string;
}> {
  const baseUrl = (process.env.LITELLM_BASE_URL || "").replace(/\/+$/, "");
  const masterKey = process.env.LITELLM_MASTER_KEY || "";
  if (!baseUrl) {
    return {
      reachable: false,
      models: [],
      message: "LITELLM_BASE_URL belum diisi.",
    };
  }

  try {
    const res = await fetch(`${baseUrl}/v1/models`, {
      headers: masterKey ? { Authorization: `Bearer ${masterKey}` } : {},
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) {
      return {
        reachable: false,
        models: [],
        message: `LiteLLM mengembalikan status HTTP ${res.status}.`,
      };
    }
    const payload = (await res.json()) as {
      data?: Array<{ id?: string }>;
    };
    const models = (payload.data ?? [])
      .map((m) => m.id)
      .filter((id): id is string => Boolean(id));
    return {
      reachable: true,
      models,
      message: `${models.length} alias/model terdeteksi aktif di LiteLLM.`,
    };
  } catch {
    return {
      reachable: false,
      models: [],
      message: "Tidak dapat terhubung ke LiteLLM (/v1/models).",
    };
  }
}

export async function getAdminModelOverview(ctx: RlsContext) {
  const { doc, configSource, configWarning } = await readLiteLlmConfigSafe();
  const candidates = extractAvailableCandidateModels(doc);
  const routesRaw = await db
    .select()
    .from(modelRoutingConfigs)
    .orderBy(asc(modelRoutingConfigs.aliasName));

  const routes = routesRaw.map((r) => ({
    ...r,
    fallbackOrder: Array.isArray(r.fallbackOrder) ? r.fallbackOrder : [],
    updatedAt:
      r.updatedAt instanceof Date
        ? r.updatedAt.toISOString()
        : String(r.updatedAt ?? ""),
  }));

  const logs = await withRlsContext(ctx, async (tx) => {
    return tx
      .select()
      .from(modelUsageLogs)
      .orderBy(desc(modelUsageLogs.createdAt))
      .limit(500);
  });

  const summary = {
    totalRequests: logs.length,
    successCount: logs.filter((l) => l.status === "success").length,
    fallbackSuccessCount: logs.filter((l) => l.status === "fallback_success")
      .length,
    rateLimitedCount: logs.filter((l) => l.status === "rate_limited").length,
    errorCount: logs.filter((l) => l.status === "error").length,
    totalTokens: logs.reduce(
      (acc, l) => acc + l.promptTokens + l.completionTokens,
      0,
    ),
    avgLatencyMs:
      logs.length > 0
        ? Math.round(
            logs.reduce((acc, l) => acc + l.latencyMs, 0) / logs.length,
          )
        : 0,
  };

  const perModelUsage = computePerModelUsage(doc, logs);
  const [health, providerQuotas] = await Promise.all([
    checkLiteLlmHealth(),
    fetchProviderQuotas(),
  ]);

  return {
    candidates,
    routes,
    summary,
    perModelUsage,
    providerQuotas,
    recentLogs: logs.slice(0, 20).map((l) => ({
      ...l,
      createdAt:
        l.createdAt instanceof Date
          ? l.createdAt.toISOString()
          : String(l.createdAt ?? ""),
    })),
    litellmHealth: health,
    configSource,
    configWarning,
  };
}

function resolveEnvVarValue(raw: unknown): string {
  const str = String(raw ?? "").trim();
  if (str.startsWith("os.environ/")) {
    const key = str.slice("os.environ/".length);
    return (process.env[key] ?? "").trim();
  }
  return str;
}

function resolveProviderName(modelId: string, apiKeyRef: string): string {
  if (modelId.startsWith("groq/") || apiKeyRef.includes("GROQ")) return "Groq";
  if (modelId.startsWith("openrouter/") || apiKeyRef.includes("OPENROUTER"))
    return "OpenRouter";
  if (modelId.startsWith("gemini/") || apiKeyRef.includes("GEMINI"))
    return "Google Gemini";
  return "Lainnya";
}

function matchesLogModel(
  logModel: string,
  deploymentName: string,
  resolvedModelId: string,
): boolean {
  if (!logModel) return false;
  const cleanLog = logModel.toLowerCase();
  const cleanResolved = resolvedModelId
    .replace(/^(groq|openrouter|gemini)\//, "")
    .toLowerCase();
  return (
    cleanLog === deploymentName.toLowerCase() ||
    cleanLog === resolvedModelId.toLowerCase() ||
    (cleanResolved.length > 0 && cleanLog.includes(cleanResolved))
  );
}

export interface PerModelUsageRow {
  name: string;
  modelId: string;
  provider: string;
  isEmbedding: boolean;
  keyConfigured: boolean;
  configuredRpm: number | null;
  maxParallel: number | null;
  requestsCount: number;
  successCount: number;
  rateLimitedCount: number;
  errorCount: number;
  totalTokens: number;
  avgLatencyMs: number;
  lastUsedAt: string | null;
}

function computePerModelUsage(
  doc: LiteLlmConfigDoc,
  logs: Array<{
    aliasUsed: string;
    actualProviderModel: string;
    promptTokens: number;
    completionTokens: number;
    latencyMs: number;
    status: string;
    createdAt: Date;
  }>,
): PerModelUsageRow[] {
  const seen = new Set<string>();
  const rows: PerModelUsageRow[] = [];

  for (const item of doc.model_list) {
    if (WORKFLOW_ALIAS_SET.has(item.model_name) || seen.has(item.model_name)) {
      continue;
    }
    seen.add(item.model_name);

    const apiKeyRef = String(item.litellm_params?.api_key ?? "");
    const resolvedModelId = resolveEnvVarValue(item.litellm_params?.model);
    const keyConfigured = Boolean(resolveEnvVarValue(apiKeyRef));
    const provider = resolveProviderName(resolvedModelId, apiKeyRef);

    const matchingLogs = logs.filter(
      (l) =>
        matchesLogModel(l.actualProviderModel, item.model_name, resolvedModelId) ||
        l.aliasUsed === item.model_name,
    );

    const totalTokens = matchingLogs.reduce(
      (acc, l) => acc + l.promptTokens + l.completionTokens,
      0,
    );
    const avgLatencyMs =
      matchingLogs.length > 0
        ? Math.round(
            matchingLogs.reduce((acc, l) => acc + l.latencyMs, 0) /
              matchingLogs.length,
          )
        : 0;

    rows.push({
      name: item.model_name,
      modelId: resolvedModelId || String(item.litellm_params?.model ?? ""),
      provider,
      isEmbedding: item.model_name === "embedding-model",
      keyConfigured,
      configuredRpm:
        typeof item.litellm_params?.rpm === "number"
          ? item.litellm_params.rpm
          : null,
      maxParallel:
        typeof item.litellm_params?.max_parallel_requests === "number"
          ? item.litellm_params.max_parallel_requests
          : null,
      requestsCount: matchingLogs.length,
      successCount: matchingLogs.filter(
        (l) => l.status === "success" || l.status === "fallback_success",
      ).length,
      rateLimitedCount: matchingLogs.filter((l) => l.status === "rate_limited")
        .length,
      errorCount: matchingLogs.filter((l) => l.status === "error").length,
      totalTokens,
      avgLatencyMs,
      lastUsedAt: matchingLogs[0]?.createdAt
        ? new Date(matchingLogs[0].createdAt).toISOString()
        : null,
    });
  }

  return rows;
}

export interface ProviderQuotaInfo {
  provider: string;
  keyEnv: string;
  configured: boolean;
  valid: boolean;
  summary: string;
  freeDailyUsed?: number | null;
  freeDailyLimit?: number | null;
  freeDailyRemaining?: number | null;
  creditUsage?: number | null;
  creditRemaining?: number | null;
  isFreeTier?: boolean | null;
  availableModelCount?: number | null;
}

export async function fetchProviderQuotas(): Promise<ProviderQuotaInfo[]> {
  const results: ProviderQuotaInfo[] = [];

  const groqKey = (process.env.GROQ_API_KEY ?? "").trim();
  if (!groqKey) {
    results.push({
      provider: "Groq",
      keyEnv: "GROQ_API_KEY",
      configured: false,
      valid: false,
      summary: "API key belum diisi",
    });
  } else {
    try {
      const res = await fetch("https://api.groq.com/openai/v1/models", {
        headers: { Authorization: `Bearer ${groqKey}` },
        signal: AbortSignal.timeout(3500),
      });
      if (res.ok) {
        const body = (await res.json().catch(() => ({}))) as {
          data?: Array<{ id?: string }>;
        };
        results.push({
          provider: "Groq",
          keyEnv: "GROQ_API_KEY",
          configured: true,
          valid: true,
          availableModelCount: body.data?.length ?? null,
          summary: `${body.data?.length ?? 0} model aktif · kuota RPD/TPM per model`,
        });
      } else {
        results.push({
          provider: "Groq",
          keyEnv: "GROQ_API_KEY",
          configured: true,
          valid: false,
          summary: `HTTP ${res.status}`,
        });
      }
    } catch {
      results.push({
        provider: "Groq",
        keyEnv: "GROQ_API_KEY",
        configured: true,
        valid: false,
        summary: "Tidak terjangkau dari server",
      });
    }
  }

  const orKey = (process.env.OPENROUTER_API_KEY ?? "").trim();
  if (!orKey) {
    results.push({
      provider: "OpenRouter",
      keyEnv: "OPENROUTER_API_KEY",
      configured: false,
      valid: false,
      summary: "API key belum diisi",
    });
  } else {
    try {
      const res = await fetch("https://openrouter.ai/api/v1/key", {
        headers: { Authorization: `Bearer ${orKey}` },
        signal: AbortSignal.timeout(3500),
      });
      if (res.ok) {
        const payload = (await res.json().catch(() => null)) as {
          data?: {
            is_free_tier?: boolean;
            usage?: number;
            limit_remaining?: number | null;
            free_model_daily_requests?: {
              used?: number;
              limit?: number;
              remaining?: number;
            };
          };
        } | null;
        const d = payload?.data;
        const daily = d?.free_model_daily_requests;
        results.push({
          provider: "OpenRouter",
          keyEnv: "OPENROUTER_API_KEY",
          configured: true,
          valid: true,
          isFreeTier: Boolean(d?.is_free_tier),
          freeDailyUsed: daily?.used ?? null,
          freeDailyLimit: daily?.limit ?? null,
          freeDailyRemaining: daily?.remaining ?? null,
          creditUsage: d?.usage ?? null,
          creditRemaining: d?.limit_remaining ?? null,
          summary:
            daily && typeof daily.limit === "number"
              ? `Free tier: ${daily.used ?? 0}/${daily.limit} req hari ini (sisa ${daily.remaining ?? 0})`
              : "Key OpenRouter valid",
        });
      } else {
        results.push({
          provider: "OpenRouter",
          keyEnv: "OPENROUTER_API_KEY",
          configured: true,
          valid: false,
          summary: `HTTP ${res.status}`,
        });
      }
    } catch {
      results.push({
        provider: "OpenRouter",
        keyEnv: "OPENROUTER_API_KEY",
        configured: true,
        valid: false,
        summary: "Tidak terjangkau dari server",
      });
    }
  }

  const geminiKey = (process.env.GEMINI_API_KEY ?? "").trim();
  if (!geminiKey) {
    results.push({
      provider: "Google Gemini",
      keyEnv: "GEMINI_API_KEY",
      configured: false,
      valid: false,
      summary: "Opsional — belum diisi di .env",
    });
  } else {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(geminiKey)}`,
        { signal: AbortSignal.timeout(3500) },
      );
      results.push({
        provider: "Google Gemini",
        keyEnv: "GEMINI_API_KEY",
        configured: true,
        valid: res.ok,
        summary: res.ok ? "API key Gemini valid" : `HTTP ${res.status}`,
      });
    } catch {
      results.push({
        provider: "Google Gemini",
        keyEnv: "GEMINI_API_KEY",
        configured: true,
        valid: false,
        summary: "Tidak terjangkau dari server",
      });
    }
  }

  return results;
}

export interface LiveModelProbeResult {
  name: string;
  modelId: string;
  provider: string;
  status: "ok" | "rate_limited" | "missing_key" | "error";
  httpStatus: number | null;
  latencyMs: number | null;
  limitRequests: string | null;
  remainingRequests: string | null;
  resetRequests: string | null;
  limitTokens: string | null;
  remainingTokens: string | null;
  resetTokens: string | null;
  note: string;
}

async function probeSingleDeployment(item: {
  name: string;
  modelId: string;
  provider: string;
  isEmbedding: boolean;
  keyConfigured: boolean;
}): Promise<LiveModelProbeResult> {
  if (!item.keyConfigured) {
    return {
      name: item.name,
      modelId: item.modelId,
      provider: item.provider,
      status: "missing_key",
      httpStatus: null,
      latencyMs: null,
      limitRequests: null,
      remainingRequests: null,
      resetRequests: null,
      limitTokens: null,
      remainingTokens: null,
      resetTokens: null,
      note: "API key penyedia belum diisi",
    };
  }

  const groqKey = (process.env.GROQ_API_KEY ?? "").trim();
  const orKey = (process.env.OPENROUTER_API_KEY ?? "").trim();
  const bareId = item.modelId.replace(/^(groq|openrouter|gemini)\//, "");
  const startedAt = Date.now();

  try {
    if (item.provider === "Groq") {
      const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${groqKey}`,
        },
        body: JSON.stringify({
          model: bareId,
          messages: [{ role: "user", content: "OK" }],
          max_tokens: 1,
        }),
        signal: AbortSignal.timeout(8000),
      });
      const latencyMs = Date.now() - startedAt;
      const limitRequests = res.headers.get("x-ratelimit-limit-requests");
      const remainingRequests = res.headers.get("x-ratelimit-remaining-requests");
      const resetRequests = res.headers.get("x-ratelimit-reset-requests");
      const limitTokens = res.headers.get("x-ratelimit-limit-tokens");
      const remainingTokens = res.headers.get("x-ratelimit-remaining-tokens");
      const resetTokens = res.headers.get("x-ratelimit-reset-tokens");

      return {
        name: item.name,
        modelId: item.modelId,
        provider: item.provider,
        status: res.ok ? "ok" : res.status === 429 ? "rate_limited" : "error",
        httpStatus: res.status,
        latencyMs,
        limitRequests,
        remainingRequests,
        resetRequests,
        limitTokens,
        remainingTokens,
        resetTokens,
        note: res.ok
          ? `Aktif (${latencyMs} ms)`
          : `HTTP ${res.status}`,
      };
    }

    if (item.provider === "OpenRouter") {
      const endpoint = item.isEmbedding
        ? "https://openrouter.ai/api/v1/embeddings"
        : "https://openrouter.ai/api/v1/chat/completions";
      const body = item.isEmbedding
        ? { model: bareId, input: ["cek"] }
        : {
            model: bareId,
            messages: [{ role: "user", content: "OK" }],
            max_tokens: 4,
            reasoning: { effort: "low" },
          };
      const res = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${orKey}`,
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(10000),
      });
      const latencyMs = Date.now() - startedAt;
      return {
        name: item.name,
        modelId: item.modelId,
        provider: item.provider,
        status: res.ok ? "ok" : res.status === 429 ? "rate_limited" : "error",
        httpStatus: res.status,
        latencyMs,
        limitRequests: null,
        remainingRequests: null,
        resetRequests: null,
        limitTokens: null,
        remainingTokens: null,
        resetTokens: null,
        note: res.ok
          ? `Aktif (${latencyMs} ms)`
          : res.status === 429
            ? "Pool gratis OpenRouter sedang padat (429)"
            : `HTTP ${res.status}`,
      };
    }

    return {
      name: item.name,
      modelId: item.modelId,
      provider: item.provider,
      status: "ok",
      httpStatus: 200,
      latencyMs: Date.now() - startedAt,
      limitRequests: null,
      remainingRequests: null,
      resetRequests: null,
      limitTokens: null,
      remainingTokens: null,
      resetTokens: null,
      note: "Konfigurasi terdeteksi",
    };
  } catch (err) {
    return {
      name: item.name,
      modelId: item.modelId,
      provider: item.provider,
      status: "error",
      httpStatus: null,
      latencyMs: Date.now() - startedAt,
      limitRequests: null,
      remainingRequests: null,
      resetRequests: null,
      limitTokens: null,
      remainingTokens: null,
      resetTokens: null,
      note: err instanceof Error ? err.message : "Timeout",
    };
  }
}

export async function probeAllConfiguredModels(): Promise<{
  litellm: { reachable: boolean; models: string[]; message: string };
  providerQuotas: ProviderQuotaInfo[];
  modelProbes: Record<string, LiveModelProbeResult>;
}> {
  const { doc } = await readLiteLlmConfigSafe();
  const usageRows = computePerModelUsage(doc, []);
  const [litellm, providerQuotas, probeList] = await Promise.all([
    getLiteLlmLiveModels(),
    fetchProviderQuotas(),
    Promise.all(usageRows.map((row) => probeSingleDeployment(row))),
  ]);

  const modelProbes: Record<string, LiveModelProbeResult> = {};
  for (const p of probeList) {
    modelProbes[p.name] = p;
  }

  return {
    litellm,
    providerQuotas,
    modelProbes,
  };
}

export async function updateModelRouteConfig(
  ctx: RlsContext,
  input: {
    aliasName: "analysis-model" | "draft-model" | "check-model";
    primaryModel: string;
    fallbackOrder: string[];
    isEnabled?: boolean;
    maxOutputTokens?: number;
    outputTokenTarget?: number | null;
    configPath?: string;
  },
) {
  const configPath = input.configPath || getLiteLlmConfigPath();
  const { doc } = await readLiteLlmConfigSafe(configPath);
  const candidates = extractAvailableCandidateModels(doc);
  const validNames = new Set(candidates.map((c) => c.name));

  if (!validNames.has(input.primaryModel)) {
    throw new ModelRoutingError(
      `Model utama '${input.primaryModel}' tidak terdaftar di litellm/config.yaml.`,
      400,
      "UNKNOWN_MODEL_CANDIDATE",
    );
  }

  for (const fb of input.fallbackOrder) {
    if (!validNames.has(fb)) {
      throw new ModelRoutingError(
        `Model cadangan '${fb}' tidak terdaftar di litellm/config.yaml.`,
        400,
        "UNKNOWN_MODEL_CANDIDATE",
      );
    }
  }

  const dedupedFallbacks = [...new Set(input.fallbackOrder)].filter(
    (fb) => fb !== input.primaryModel,
  );

  const [existing] = await db
    .select()
    .from(modelRoutingConfigs)
    .where(eq(modelRoutingConfigs.aliasName, input.aliasName))
    .limit(1);

  const defaultMaxByAlias: Record<string, number> = {
    "analysis-model": 2000,
    "draft-model": 3200,
    "check-model": 2800,
  };
  const nextIsEnabled = input.isEnabled ?? existing?.isEnabled ?? true;
  const nextMaxOutputTokens = Math.min(
    16384,
    Math.max(
      128,
      Math.round(
        input.maxOutputTokens ??
          existing?.maxOutputTokens ??
          defaultMaxByAlias[input.aliasName] ??
          2000,
      ),
    ),
  );
  const rawTarget =
    input.outputTokenTarget === undefined
      ? existing?.outputTokenTarget ?? null
      : input.outputTokenTarget;
  const nextOutputTokenTarget =
    rawTarget === null
      ? null
      : Math.min(nextMaxOutputTokens, Math.max(64, Math.round(rawTarget)));

  await db
    .insert(modelRoutingConfigs)
    .values({
      aliasName: input.aliasName,
      primaryModel: input.primaryModel,
      fallbackOrder: dedupedFallbacks,
      isEnabled: nextIsEnabled,
      maxOutputTokens: nextMaxOutputTokens,
      outputTokenTarget: nextOutputTokenTarget,
      updatedBy: ctx.userId,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: modelRoutingConfigs.aliasName,
      set: {
        primaryModel: input.primaryModel,
        fallbackOrder: dedupedFallbacks,
        isEnabled: nextIsEnabled,
        maxOutputTokens: nextMaxOutputTokens,
        outputTokenTarget: nextOutputTokenTarget,
        updatedBy: ctx.userId,
        updatedAt: new Date(),
      },
    });

  const allRoutes = await db
    .select()
    .from(modelRoutingConfigs)
    .orderBy(asc(modelRoutingConfigs.aliasName));

  const updatedDoc = applyRoutingToLiteLlmConfig(doc, allRoutes);
  const headerComment = [
    "# ==============================================================================",
    "# LiteLLM Gateway Configuration - Peace Lens AI",
    "# Diperbarui otomatis dari halaman Admin Model tanpa mengubah kode aplikasi.",
    "# ==============================================================================",
    "",
  ].join("\n");

  let syncedConfigFile = false;
  try {
    await writeFile(
      configPath,
      headerComment + yaml.dump(updatedDoc, { lineWidth: 120, noRefs: true }),
      "utf8",
    );
    syncedConfigFile = true;
  } catch {
    // Jika filesystem read-only, konfigurasi tetap tersimpan di database
  }

  await withRlsContext(ctx, async (tx) => {
    await tx.insert(auditLogs).values({
      organizationId: ctx.organizationId,
      userId: ctx.userId,
      action: "admin.model_routing_updated",
      entityType: "model_routing_config",
      entityId: input.aliasName,
      metadata: {
        primaryModel: input.primaryModel,
        fallbackOrder: dedupedFallbacks,
        isEnabled: nextIsEnabled,
        maxOutputTokens: nextMaxOutputTokens,
        outputTokenTarget: nextOutputTokenTarget,
        syncedConfigFile,
      },
    });
  });

  const [saved] = await db
    .select()
    .from(modelRoutingConfigs)
    .where(eq(modelRoutingConfigs.aliasName, input.aliasName))
    .limit(1);

  return { route: saved, syncedConfigFile };
}
