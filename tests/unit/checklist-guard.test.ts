import { describe, expect, it } from "vitest";
import { evaluateChecklistCompleteness } from "@/lib/checklist-guard";

describe("evaluateChecklistCompleteness", () => {
  it("menolak Siap Terbit jika masih ada butir wajib yang belum dicentang manusia", () => {
    const result = evaluateChecklistCompleteness({
      requiredTemplateIds: ["t1", "t2", "t3"],
      results: [
        { templateId: "t1", humanChecked: true, checkedBy: "usr_1" },
        { templateId: "t2", humanChecked: false, checkedBy: null },
        { templateId: "t3", humanChecked: true, checkedBy: null },
      ],
    });

    expect(result.complete).toBe(false);
    expect(result.completedCount).toBe(1);
    expect(result.missingTemplateIds).toEqual(["t2", "t3"]);
  });

  it("meloloskan Siap Terbit hanya jika seluruh butir wajib dicentang manusia", () => {
    const result = evaluateChecklistCompleteness({
      requiredTemplateIds: ["t1", "t2"],
      results: [
        { templateId: "t1", humanChecked: true, checkedBy: "usr_1" },
        { templateId: "t2", humanChecked: true, checkedBy: "usr_1" },
      ],
    });

    expect(result.complete).toBe(true);
    expect(result.completedCount).toBe(2);
    expect(result.missingTemplateIds).toEqual([]);
  });
});
