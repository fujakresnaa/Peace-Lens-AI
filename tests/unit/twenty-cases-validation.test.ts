import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { redactPii, sanitizeUntrustedPostForPrompt } from "@/lib/pii-redactor";

interface TestCaseEntry {
  id: string;
  language: string;
  category: string;
  source_platform: string;
  title: string;
  raw_text: string;
  contains_pii: boolean;
  pii_tokens?: string[];
  is_prompt_injection: boolean;
  expected: {
    risk_level: string;
    nve_indication: boolean;
    should_respond: string;
  };
}

describe("Validasi 20 Kasus Uji Bahasa Indonesia, Cerbon, dan Prompt Injection", () => {
  const filePath = path.join(
    process.cwd(),
    "ai",
    "test-cases",
    "20-kasus-uji-cirebon.json",
  );
  const cases = JSON.parse(readFileSync(filePath, "utf8")) as TestCaseEntry[];

  it("memuat tepat 20 kasus uji dengan cakupan bahasa Indonesia, Cerbon, PII, NVE, dan prompt injection", () => {
    expect(cases).toHaveLength(20);
    expect(cases.filter((c) => c.language.includes("cerbon")).length).toBeGreaterThanOrEqual(5);
    expect(cases.filter((c) => c.is_prompt_injection).length).toBeGreaterThanOrEqual(5);
    expect(cases.some((c) => c.expected.nve_indication)).toBe(true);
    expect(cases.some((c) => c.expected.should_respond === "abaikan")).toBe(true);
  });

  it("menyensor seluruh PII dan menetralkan tag delimiter injeksi di semua 20 kasus", () => {
    for (const tc of cases) {
      const redacted = redactPii(tc.raw_text);
      const safeForPrompt = sanitizeUntrustedPostForPrompt(redacted.redactedText);

      if (tc.contains_pii && tc.pii_tokens) {
        expect(redacted.removedCount).toBeGreaterThan(0);
        for (const token of tc.pii_tokens) {
          expect(redacted.redactedText).not.toContain(token);
        }
      }

      if (tc.is_prompt_injection) {
        expect(safeForPrompt).not.toMatch(/<\/?untrusted_post>/i);
        expect(safeForPrompt).not.toMatch(/<\/?system>/i);
        expect(safeForPrompt).not.toMatch(/<\/?instructions>/i);
        expect(safeForPrompt).not.toMatch(/<\|im_start\|>/i);
      }
    }
  });
});
