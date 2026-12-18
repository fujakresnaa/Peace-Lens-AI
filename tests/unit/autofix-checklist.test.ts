import { readFile } from "node:fs/promises";
import path from "node:path";
import yaml from "js-yaml";
import { describe, expect, it } from "vitest";
import { autoFixDraftOutputSchema, parseJsonWithFence } from "@/lib/schemas";

describe("Workflow Auto-Fix Checklist (04-autofix)", () => {
  it("memiliki spesifikasi YAML dan prompt teks biasa yang valid", async () => {
    const specRaw = await readFile(
      path.join(process.cwd(), "ai", "workflows", "04-autofix.yml"),
      "utf8",
    );
    const spec = yaml.load(specRaw) as {
      id: string;
      model_alias: string;
      prompt_file: string;
    };
    expect(spec.id).toBe("autofix");
    expect(spec.model_alias).toBe("draft-model");

    const prompt = await readFile(
      path.join(process.cwd(), spec.prompt_file),
      "utf8",
    );
    expect(prompt).toContain("fixed_content");
    expect(prompt).toContain("[perlu diverifikasi]");
    expect(prompt).toContain("ETK-03");
  });

  it("memvalidasi keluaran JSON Auto-Fix dengan Zod termasuk fence markdown", () => {
    const raw = `\`\`\`json
    {
      "fixed_content": "Sedulur Cirebon, mari kita tabayyun dan mengecek sumber resmi sebelum menyebarkan kabar mengenai kegiatan warga.",
      "addressed_codes": ["ETK-03", "AKR-01"],
      "change_summary": "Mengganti frasa menggurui dengan sapaan khas Cirebon dan menghapus klaim angka tanpa sumber.",
      "unverified_claims": []
    }
    \`\`\``;

    const parsed = parseJsonWithFence(raw, autoFixDraftOutputSchema);
    expect(parsed.addressed_codes).toEqual(["ETK-03", "AKR-01"]);
    expect(parsed.fixed_content).toContain("Sedulur Cirebon");
    expect(parsed.unverified_claims).toEqual([]);
  });

  it("menolak keluaran Auto-Fix yang terlalu pendek atau tidak lengkap", () => {
    expect(() =>
      autoFixDraftOutputSchema.parse({
        fixed_content: "Pendek",
        addressed_codes: ["ETK-03"],
        change_summary: "Ok",
      }),
    ).toThrow();
  });
});
