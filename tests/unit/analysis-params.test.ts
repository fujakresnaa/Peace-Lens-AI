import { describe, expect, it } from "vitest";
import {
  formatAnalysisParametersForPrompt,
  readAnalysisParametersFallbackFile,
} from "@/lib/analysis-params-service";
import { resolveAnalysisParameterDisplay } from "@/lib/analysis-params-shared";

describe("Parameter Analisa Kasus yang dapat dikonfigurasi", () => {
  it("memuat ketentuan default dari ai/style-guide/analysis-parameters.json beserta seluruh kelompok", async () => {
    const items = await readAnalysisParametersFallbackFile();
    expect(items.length).toBeGreaterThanOrEqual(15);

    const riskCodes = items
      .filter((i) => i.parameterGroup === "risk_level")
      .map((i) => i.code);
    expect(riskCodes).toEqual(["rendah", "sedang", "tinggi", "ekstrem"]);

    const responseCodes = items
      .filter((i) => i.parameterGroup === "response_status")
      .map((i) => i.code);
    expect(responseCodes).toEqual(["perlu", "pantau", "abaikan"]);

    expect(
      items.some((i) => i.parameterGroup === "narrative_category"),
    ).toBe(true);
    expect(
      items.some((i) => i.parameterGroup === "manipulation_technique"),
    ).toBe(true);
    expect(items.some((i) => i.parameterGroup === "nve_indicator")).toBe(true);
  });

  it("memformat hanya parameter aktif ke dalam blok prompt AI Analisa Kasus", async () => {
    const items = await readAnalysisParametersFallbackFile();
    const modified = items.map((item) =>
      item.code === "abaikan" ? { ...item, isActive: false } : item,
    );

    const block = formatAnalysisParametersForPrompt(modified);
    expect(block).toContain("KETENTUAN PARAMETER ANALISIS KASUS");
    expect(block).toContain("[rendah]");
    expect(block).toContain("[perlu]");
    expect(block).not.toContain("[abaikan]");
  });

  it("menyelesaikan label, kriteria, dan nada badge terkonfigurasi sesuai bahasa UI dengan fallback aman", async () => {
    const items = await readAnalysisParametersFallbackFile();

    const customItems = items.map((item) =>
      item.parameterGroup === "response_status" && item.code === "perlu"
        ? {
            ...item,
            labelId: "Prioritas Counter-Narrative",
            labelEn: "Priority Counter-Narrative",
            badgeTone: "danger" as const,
          }
        : item,
    );

    const idDisplay = resolveAnalysisParameterDisplay(
      customItems,
      "response_status",
      "perlu",
      "id",
      "Fallback",
      "accent",
    );
    expect(idDisplay.matched).toBe(true);
    expect(idDisplay.label).toBe("Prioritas Counter-Narrative");
    expect(idDisplay.tone).toBe("danger");

    const enDisplay = resolveAnalysisParameterDisplay(
      customItems,
      "response_status",
      "perlu",
      "en",
      "Fallback",
      "accent",
    );
    expect(enDisplay.label).toBe("Priority Counter-Narrative");

    const missing = resolveAnalysisParameterDisplay(
      customItems,
      "risk_level",
      "tidak_ada",
      "id",
      "Fallback Label",
      "warning",
    );
    expect(missing.matched).toBe(false);
    expect(missing.label).toBe("Fallback Label");
    expect(missing.tone).toBe("warning");
  });
});
