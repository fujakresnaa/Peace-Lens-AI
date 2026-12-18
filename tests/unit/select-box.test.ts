import { describe, expect, it } from "vitest";
import {
  filterSelectOptions,
  shouldShowSelectSearch,
  type SelectOption,
} from "@/lib/select-options";

const SAMPLE_OPTIONS: SelectOption[] = [
  {
    value: "org-1",
    label: "LSM Pelita Cirebon",
    description: "Kota Cirebon",
    keywords: "pelita koordinator",
  },
  {
    value: "org-2",
    label: "LSM Suara Warga",
    description: "Kabupaten Cirebon",
    keywords: "suara rakyat",
  },
  {
    value: "org-3",
    label: "Yayasan Damai Pantura",
    description: "Indramayu & Cirebon",
    keywords: "pantura toleransi",
  },
  { value: "opt-4", label: "Opsi 4" },
  { value: "opt-5", label: "Opsi 5" },
  { value: "opt-6", label: "Opsi 6" },
];

describe("Helper SelectBox Terstandarisasi", () => {
  it("mengaktifkan pencarian otomatis hanya saat jumlah opsi mencapai ambang batas", () => {
    expect(shouldShowSelectSearch("auto", 3, 6)).toBe(false);
    expect(shouldShowSelectSearch("auto", 5, 6)).toBe(false);
    expect(shouldShowSelectSearch("auto", 6, 6)).toBe(true);
    expect(shouldShowSelectSearch("auto", 12, 6)).toBe(true);
    expect(shouldShowSelectSearch(true, 2, 6)).toBe(true);
    expect(shouldShowSelectSearch(false, 20, 6)).toBe(false);
  });

  it("menyaring opsi multi-kata dari label, deskripsi, keywords, dan value", () => {
    expect(filterSelectOptions(SAMPLE_OPTIONS, "")).toHaveLength(6);
    expect(filterSelectOptions(SAMPLE_OPTIONS, "pelita cirebon")).toEqual([
      SAMPLE_OPTIONS[0],
    ]);
    expect(filterSelectOptions(SAMPLE_OPTIONS, "pantura toleransi")).toEqual([
      SAMPLE_OPTIONS[2],
    ]);
    expect(filterSelectOptions(SAMPLE_OPTIONS, "kabupaten suara")).toEqual([
      SAMPLE_OPTIONS[1],
    ]);
    expect(filterSelectOptions(SAMPLE_OPTIONS, "tidak ditemukan")).toEqual([]);
  });
});
