import { describe, expect, it } from "vitest";
import {
  analysisOutputSchema,
  checkOutputSchema,
  draftOutputSchema,
  parseJsonWithFence,
} from "@/lib/schemas";

describe("Workflow output schema validation", () => {
  it("memvalidasi JSON output workflow analisis (termasuk markdown fence)", () => {
    const raw = `\`\`\`json
    {
      "narrative_type": "Disinformasi bermuatan agama",
      "target_groups": ["Komunitas lintas iman Cirebon"],
      "manipulation_techniques": ["Generalisasi", "Framing ancaman"],
      "risk_level": "tinggi",
      "nve_indication": false,
      "nve_notes": "Belum mengarah ke ajakan kekerasan fisik",
      "should_respond": "perlu",
      "recommendation_reason": "Perlu klarifikasi tenang berbasis data warga setempat."
    }
    \`\`\``;

    const parsed = parseJsonWithFence(raw, analysisOutputSchema);
    expect(parsed.risk_level).toBe("tinggi");
    expect(parsed.should_respond).toBe("perlu");
  });

  it("mewajibkan minimal 2 opsi draf pada workflow draf", () => {
    expect(() =>
      parseJsonWithFence(
        JSON.stringify({
          options: [
            {
              option_label: "Opsi 1",
              content: "Hanya satu opsi pendek sekali untuk test.",
            },
          ],
        }),
        draftOutputSchema,
      ),
    ).toThrow();
  });

  it("memvalidasi catatan checklist per butir", () => {
    const parsed = parseJsonWithFence(
      JSON.stringify({
        items: [
          {
            code: "AKR-01",
            ai_status_hint: "perlu_verifikasi",
            ai_note: "Pastikan sumber angka warga diverifikasi ulang.",
          },
        ],
      }),
      checkOutputSchema,
    );
    expect(parsed.items[0].code).toBe("AKR-01");
  });
});
