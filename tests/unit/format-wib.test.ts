import { describe, expect, it } from "vitest";
import { formatInteger, formatWibDate } from "@/lib/utils";

describe("formatWibDate", () => {
  it("memformat tanggal dan jam secara deterministik ke zona WIB (UTC+7)", () => {
    // 2026-12-18T17:30:00.000Z === 19 Des 2026 pukul 00:30 WIB (pergantian hari)
    const crossDayIso = "2026-12-18T17:30:00.000Z";
    expect(formatWibDate(crossDayIso, "id")).toBe("19 Des 2026");
    expect(formatWibDate(crossDayIso, "id", { includeTime: true })).toBe(
      "19 Des 2026, 00.30",
    );
    expect(formatWibDate(crossDayIso, "en")).toBe("19 Dec 2026");
    expect(formatWibDate(crossDayIso, "en", { includeTime: true })).toBe(
      "19 Dec 2026, 00:30",
    );
  });

  it("menangani nilai tanggal tidak valid secara aman", () => {
    expect(formatWibDate("invalid-date", "id")).toBe("-");
  });
});

describe("formatInteger", () => {
  it("memformat pemisah ribuan konsisten untuk id dan en", () => {
    expect(formatInteger(12500, "id")).toBe("12.500");
    expect(formatInteger(12500, "en")).toBe("12,500");
    expect(formatInteger(42, "id")).toBe("42");
  });
});
