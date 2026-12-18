import { describe, expect, it } from "vitest";
import {
  findForbiddenStylePhrases,
  formatStyleGuideForPrompt,
  readDefaultStyleFallbackFile,
  type EffectiveStyleGuide,
} from "@/lib/style-guide-service";

const sampleGuide: EffectiveStyleGuide = {
  globalGuideId: "sg_1",
  orgGuideId: null,
  name: "Pedoman Gaya Baku Counter-Narrative Cirebon",
  voiceSummary: "Hangat khas Cirebon (Sedulur), berbasis fakta, tidak menggurui.",
  structureRules: "(1) Sapaan hangat, (2) Fakta terverifikasi, (3) Ajakan tabayyun.",
  platformRules: {
    instagram: "Maksimal 3 paragraf pendek dengan 3 tagar lokal.",
    whatsapp: "Pesan singkat ramah grup RT.",
  },
  forbiddenPhrases: ["dasar intoleran", "kaum sumbu pendek", "jangan bodoh"],
  preferredPhrases: [
    {
      avoid: "Kalian harus sadar dan berhenti menyebar hoaks",
      use: "Sedulur, yuk kita cek dulu kebenaran kabarnya bareng-bareng",
    },
  ],
  sampleExamples: "Sedulur Cirebon, mari kita tabayyun bersama.",
  hasOrgOverride: false,
};

describe("Pedoman Gaya Bahasa Bersama", () => {
  it("memformat karakter suara, aturan platform spesifik, frasa terlarang, dan padanan ke dalam prompt", () => {
    const prompt = formatStyleGuideForPrompt(sampleGuide, "instagram");

    expect(prompt).toContain(sampleGuide.name);
    expect(prompt).toContain("ATURAN KHUSUS PLATFORM (INSTAGRAM)");
    expect(prompt).toContain("Maksimal 3 paragraf pendek");
    expect(prompt).not.toContain("WHATSAPP");
    expect(prompt).toContain("dasar intoleran");
    expect(prompt).toContain('Hindari "Kalian harus sadar');
  });

  it("mendeteksi frasa terlarang secara case-insensitive", () => {
    const hits = findForbiddenStylePhrases(
      "Mereka memang Dasar Intoleran dan Kaum Sumbu Pendek yang tidak mau mendengar.",
      sampleGuide,
    );
    expect(hits).toEqual(["dasar intoleran", "kaum sumbu pendek"]);

    const cleanHits = findForbiddenStylePhrases(
      "Sedulur Cirebon, mari cek sumber resmi desa sebelum meneruskan kabar.",
      sampleGuide,
    );
    expect(cleanHits).toEqual([]);
  });

  it("memuat frasa terlarang default dari ai/style-guide/default-style.json tanpa hardcode", async () => {
    const fileGuide = await readDefaultStyleFallbackFile();
    expect(fileGuide).not.toBeNull();
    expect(fileGuide!.forbiddenPhrases.length).toBeGreaterThanOrEqual(10);
    expect(fileGuide!.forbiddenPhrases).toContain("dasar intoleran");
  });
});
