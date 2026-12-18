export class AiGatewayError extends Error {
  readonly statusCode: number;
  readonly errorCode: string;

  constructor(message: string, statusCode: number, errorCode: string) {
    super(message);
    this.name = "AiGatewayError";
    this.statusCode = statusCode;
    this.errorCode = errorCode;
  }
}

export interface LiteLlmConfigOverrides {
  baseUrl?: string;
  masterKey?: string;
  timeoutMs?: number;
}

export interface ChatCompletionMeta {
  modelAlias: string;
  actualProviderModel: string;
  fallbackUsed: boolean;
  promptTokens: number;
  completionTokens: number;
  elapsedMs: number;
}

interface OpenAiChatResponse {
  id?: string;
  model?: string;
  choices?: Array<{
    message?: {
      content?: string | null;
    };
  }>;
  usage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
    total_tokens?: number;
  };
  error?: {
    message?: string;
    code?: string | number;
    type?: string;
  };
}

interface OpenAiEmbeddingResponse {
  data?: Array<{
    embedding?: number[];
  }>;
  model?: string;
  error?: {
    message?: string;
  };
}

function getLiteLlmConfig(overrides?: LiteLlmConfigOverrides) {
  return {
    baseUrl: (
      overrides?.baseUrl ||
      process.env.LITELLM_BASE_URL ||
      "http://localhost:4000"
    ).replace(/\/+$/, ""),
    masterKey: overrides?.masterKey ?? process.env.LITELLM_MASTER_KEY ?? "",
    timeoutMs:
      overrides?.timeoutMs ??
      Number(process.env.AI_REQUEST_TIMEOUT_MS || "45000"),
  };
}

export async function callLiteLlmChat(params: {
  modelAlias: string;
  systemPrompt: string;
  userPrompt: string;
  temperature: number;
  maxTokens: number;
  userIdentifier: string;
  overrides?: LiteLlmConfigOverrides;
}): Promise<{ content: string; meta: ChatCompletionMeta }> {
  const cfg = getLiteLlmConfig(params.overrides);
  const startedAt = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), cfg.timeoutMs);

  try {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    if (cfg.masterKey) {
      headers.Authorization = `Bearer ${cfg.masterKey}`;
    }

    const res = await fetch(`${cfg.baseUrl}/v1/chat/completions`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        model: params.modelAlias,
        messages: [
          { role: "system", content: params.systemPrompt },
          { role: "user", content: params.userPrompt },
        ],
        temperature: params.temperature,
        max_tokens: params.maxTokens,
        reasoning_effort: "low",
        user: params.userIdentifier,
      }),
      signal: controller.signal,
    });

    const elapsedMs = Date.now() - startedAt;

    if (res.status === 429) {
      throw new AiGatewayError(
        "Kuota AI sementara padat (429). Input Anda tetap aman tersimpan; tunggu sebentar lalu coba lagi atau atur ulang urutan cadangan di Admin Model.",
        429,
        "RATE_LIMITED_429",
      );
    }

    const payload = (await res.json().catch(() => ({}))) as OpenAiChatResponse;

    if (!res.ok) {
      const errMsg = payload.error?.message || `HTTP ${res.status}`;
      const isRateLimit =
        res.status === 429 || /429|rate.?limit|quota/i.test(errMsg);
      throw new AiGatewayError(
        isRateLimit
          ? "Kuota penyedia AI sedang penuh. Input Anda tetap aman tersimpan; silakan ulangi beberapa saat lagi."
          : `Gateway AI (LiteLLM) gagal memproses '${params.modelAlias}': ${errMsg}`,
        isRateLimit ? 429 : 502,
        isRateLimit ? "RATE_LIMITED_429" : "LITELLM_HTTP_ERROR",
      );
    }

    const content = payload.choices?.[0]?.message?.content;
    if (!content || typeof content !== "string") {
      throw new AiGatewayError(
        `Model '${params.modelAlias}' mengembalikan respons kosong.`,
        502,
        "EMPTY_MODEL_RESPONSE",
      );
    }

    const headerModel = res.headers.get("x-litellm-model-id") || "";
    const actualProviderModel = headerModel || payload.model || params.modelAlias;
    const fallbackUsed =
      res.headers.get("x-litellm-attempted-fallbacks") === "true" ||
      Number(res.headers.get("x-litellm-fallback-index") || "0") > 0;

    return {
      content,
      meta: {
        modelAlias: params.modelAlias,
        actualProviderModel,
        fallbackUsed,
        promptTokens: payload.usage?.prompt_tokens ?? 0,
        completionTokens: payload.usage?.completion_tokens ?? 0,
        elapsedMs,
      },
    };
  } catch (err) {
    if (err instanceof AiGatewayError) throw err;
    if (err instanceof Error && err.name === "AbortError") {
      console.error(
        `[LiteLLM] Timeout alias=${params.modelAlias} timeoutMs=${cfg.timeoutMs}`,
      );
      throw new AiGatewayError(
        `Permintaan ke '${params.modelAlias}' melewati batas waktu (${Math.round(cfg.timeoutMs / 1000)} detik). Penyedia model sedang padat—input Anda tetap aman tersimpan, silakan coba lagi atau tukar model utama di Admin Model.`,
        504,
        "AI_TIMEOUT",
      );
    }
    throw new AiGatewayError(
      `Tidak dapat terhubung ke LiteLLM (${err instanceof Error ? err.message : "jaringan bermasalah"}). Input Anda tetap tersimpan.`,
      503,
      "LITELLM_UNREACHABLE",
    );
  } finally {
    clearTimeout(timer);
  }
}

export async function callLiteLlmEmbedding(params: {
  texts: string[];
  embeddingAlias?: string;
  overrides?: LiteLlmConfigOverrides;
}): Promise<number[][] | null> {
  if (params.texts.length === 0) return [];
  const cfg = getLiteLlmConfig(params.overrides);

  try {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    if (cfg.masterKey) {
      headers.Authorization = `Bearer ${cfg.masterKey}`;
    }

    const res = await fetch(`${cfg.baseUrl}/v1/embeddings`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        model: params.embeddingAlias || "embedding-model",
        input: params.texts,
      }),
      signal: AbortSignal.timeout(Math.min(cfg.timeoutMs, 12000)),
    });

    if (!res.ok) return null;
    const payload = (await res.json().catch(() => ({}))) as OpenAiEmbeddingResponse;
    const embeddings = (payload.data ?? [])
      .map((item) => item.embedding)
      .filter((vec): vec is number[] => Array.isArray(vec) && vec.length > 0);

    return embeddings.length === params.texts.length ? embeddings : null;
  } catch {
    return null;
  }
}
