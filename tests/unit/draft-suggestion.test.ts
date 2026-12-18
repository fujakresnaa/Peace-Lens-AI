import { describe, expect, it } from "vitest";
import { buildDraftSuggestion } from "@/lib/draft-suggestion";

describe("Saran Pengisian Form Draf Berbasis Analisis", () => {
  it("menyarankan audiens, platform, format carousel, dan nada inklusif sesuai kelompok sasaran & teknik manipulasi", () => {
    const suggestion = buildDraftSuggestion({
      sourcePlatform: "instagram",
      analysis: {
        narrativeType: "Intoleransi agama",
        targetGroups: ["Umat Kristiani", "Penganut Natal"],
        manipulationTechniques: [
          "Generalisasi",
          "Framing negatif",
          "Emosi ketakutan",
        ],
        riskLevel: "sedang",
        nveIndication: false,
        shouldRespond: "pantau",
      },
      styleGuideVoice: "Gunakan sapaan santun Sedulur bagi warga Cirebon.",
      locale: "id",
    });

    expect(suggestion.platform).toBe("instagram");
    expect(suggestion.format).toBe("carousel");
    expect(suggestion.targetAudience).toContain("Umat Kristiani");
    expect(suggestion.targetAudience).toContain("Penganut Natal");
    expect(suggestion.targetAudience).toContain("Instagram");
    expect(suggestion.tone).toContain("tabayyun");
    expect(suggestion.provenance).toContain("Intoleransi agama");
  });

  it("menyesuaikan platform & format otomatis untuk TikTok dan risiko tinggi / NVE", () => {
    const suggestion = buildDraftSuggestion({
      sourcePlatform: "tiktok",
      analysis: {
        narrativeType: "Ajakan persekusi warga",
        targetGroups: ["Komunitas minoritas Cirebon"],
        manipulationTechniques: ["Provokasi"],
        riskLevel: "tinggi",
        nveIndication: true,
        shouldRespond: "perlu",
      },
      locale: "en",
    });

    expect(suggestion.platform).toBe("tiktok");
    expect(suggestion.format).toBe("short_video_script");
    expect(suggestion.targetAudience).toContain("TikTok");
    expect(suggestion.targetAudience).toContain("Komunitas minoritas Cirebon");
    expect(suggestion.tone.toLowerCase()).toContain("de-escalating");
  });
});
