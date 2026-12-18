export const ANALYSIS_PARAMETER_GROUPS = [
  "risk_level",
  "response_status",
  "narrative_category",
  "manipulation_technique",
  "nve_indicator",
] as const;

export type AnalysisParameterGroup =
  (typeof ANALYSIS_PARAMETER_GROUPS)[number];

export const ANALYSIS_BADGE_TONES = [
  "neutral",
  "accent",
  "positive",
  "warning",
  "danger",
] as const;

export type AnalysisBadgeTone = (typeof ANALYSIS_BADGE_TONES)[number];

export interface AnalysisParameterItem {
  id: string;
  parameterGroup: AnalysisParameterGroup;
  code: string;
  labelId: string;
  labelEn: string;
  criteriaId: string;
  criteriaEn: string;
  badgeTone: AnalysisBadgeTone;
  sortOrder: number;
  isSystemEnum: boolean;
  isActive: boolean;
  createdBy?: string | null;
  createdByName?: string;
  createdAt?: string | Date;
  updatedBy?: string | null;
  updatedByName?: string;
  updatedAt?: string | Date;
}

/**
 * Mencari label, deskripsi ketentuan, dan warna badge dari daftar parameter
 * yang dikonfigurasi koalisi dengan fallback aman bila item tidak ditemukan.
 */
export function resolveAnalysisParameterDisplay(
  parameters: AnalysisParameterItem[] | undefined,
  group: AnalysisParameterGroup,
  code: string,
  locale: "id" | "en",
  fallbackLabel: string,
  fallbackTone: AnalysisBadgeTone = "neutral",
): {
  label: string;
  criteria: string;
  tone: AnalysisBadgeTone;
  matched: boolean;
} {
  const normalized = code.trim().toLowerCase();
  const match = (parameters ?? []).find(
    (item) =>
      item.parameterGroup === group &&
      item.code.trim().toLowerCase() === normalized,
  );
  if (!match) {
    return {
      label: fallbackLabel,
      criteria: "",
      tone: fallbackTone,
      matched: false,
    };
  }
  return {
    label: locale === "en" ? match.labelEn || match.labelId : match.labelId,
    criteria:
      locale === "en" ? match.criteriaEn || match.criteriaId : match.criteriaId,
    tone: match.badgeTone || fallbackTone,
    matched: true,
  };
}
