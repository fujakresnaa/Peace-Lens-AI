import { describe, expect, it } from "vitest";
import {
  DEFAULT_LOCALE,
  LOCALE_OPTIONS,
  UI_COPY,
  getLocaleIntlTag,
  normalizeLocale,
} from "@/lib/i18n";

describe("global i18n configuration", () => {
  it("hanya menyediakan pilihan bahasa Indonesia dan English", () => {
    expect(LOCALE_OPTIONS.map((o) => o.code)).toEqual(["id", "en"]);
    expect(normalizeLocale("id")).toBe("id");
    expect(normalizeLocale("en")).toBe("en");
    expect(normalizeLocale("cerbon")).toBe(DEFAULT_LOCALE);
    expect(normalizeLocale(undefined)).toBe(DEFAULT_LOCALE);
    expect(getLocaleIntlTag("id")).toBe("id-ID");
    expect(getLocaleIntlTag("en")).toBe("en-US");
  });

  it("memiliki struktur kamus lengkap untuk semua modul pada id dan en", () => {
    const idTopKeys = Object.keys(UI_COPY.id).sort();
    const enTopKeys = Object.keys(UI_COPY.en).sort();
    expect(idTopKeys).toEqual(enTopKeys);

    expect(Object.keys(UI_COPY.id.adminModels.tableModelQuotaCols).sort()).toEqual(
      Object.keys(UI_COPY.en.adminModels.tableModelQuotaCols).sort(),
    );
    expect(Object.keys(UI_COPY.id.workspace.tabDraft).sort()).toEqual(
      Object.keys(UI_COPY.en.workspace.tabDraft).sort(),
    );
    expect(
      Object.keys(UI_COPY.id.workspace.tabCheck.checklistByCode).sort(),
    ).toEqual(
      Object.keys(UI_COPY.en.workspace.tabCheck.checklistByCode).sort(),
    );
    expect(UI_COPY.id.styleGuide.systemCoreRules.length).toBe(5);
    expect(UI_COPY.en.styleGuide.systemCoreRules.length).toBe(5);
  });
});
