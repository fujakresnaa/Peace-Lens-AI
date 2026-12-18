import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  applyRoutingToLiteLlmConfig,
  extractAvailableCandidateModels,
  readLiteLlmConfig,
  readLiteLlmConfigSafe,
} from "@/lib/model-routing";

describe("LiteLLM config dynamic routing", () => {
  it("membaca katalog kandidat model dan memperbarui urutan fallback tanpa hardcode di aplikasi", async () => {
    const configPath = path.join(process.cwd(), "litellm", "config.yaml");
    const doc = await readLiteLlmConfig(configPath);
    const candidates = extractAvailableCandidateModels(doc);

    expect(candidates.map((c) => c.name)).toEqual(
      expect.arrayContaining([
        "primary-gemini-flash",
        "primary-gemini-flash-lite",
        "fallback-groq-oss",
        "fallback-openrouter-gemma",
      ]),
    );

    const updated = applyRoutingToLiteLlmConfig(doc, [
      {
        aliasName: "analysis-model",
        primaryModel: "fallback-groq-oss",
        fallbackOrder: ["primary-gemini-flash-lite", "fallback-openrouter-gemma"],
      },
      {
        aliasName: "draft-model",
        primaryModel: "primary-gemini-flash",
        fallbackOrder: ["fallback-openrouter-gemma", "fallback-groq-oss"],
      },
      {
        aliasName: "check-model",
        primaryModel: "fallback-openrouter-gemma",
        fallbackOrder: ["fallback-groq-oss"],
      },
    ]);

    const analysisEntry = updated.model_list.find(
      (m) => m.model_name === "analysis-model",
    );
    expect(analysisEntry?.litellm_params.model).toBe("os.environ/GROQ_FALLBACK_MODEL");
    expect(updated.router_settings.fallbacks).toEqual([
      { "analysis-model": ["primary-gemini-flash-lite", "fallback-openrouter-gemma"] },
      { "draft-model": ["fallback-openrouter-gemma", "fallback-groq-oss"] },
      { "check-model": ["fallback-groq-oss"] },
    ]);
  });

  it("melakukan fallback aman tanpa melempar error ketika path konfigurasi LiteLLM tidak ditemukan", async () => {
    const res = await readLiteLlmConfigSafe("/path/tidak-ada/config.yaml");
    expect(res.doc.model_list.length).toBeGreaterThan(0);
    expect(res.configWarning).toBeTruthy();
    expect(extractAvailableCandidateModels(res.doc).length).toBeGreaterThan(0);
  });
});
