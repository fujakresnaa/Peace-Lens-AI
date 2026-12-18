import type { Locale } from "./i18n";

export type TargetPlatform =
  | "instagram"
  | "tiktok"
  | "facebook"
  | "x"
  | "whatsapp";
export type DraftFormat =
  | "caption"
  | "carousel"
  | "short_video_script"
  | "comment_reply";

export interface AnalysisForSuggestion {
  narrativeType: string;
  targetGroups: string[];
  manipulationTechniques: string[];
  riskLevel: "rendah" | "sedang" | "tinggi" | "ekstrem";
  nveIndication: boolean;
  shouldRespond: "perlu" | "pantau" | "abaikan";
}

export interface DraftSuggestionResult {
  platform: TargetPlatform;
  format: DraftFormat;
  targetAudience: string;
  tone: string;
  provenance: string;
}

const VALID_PLATFORMS = new Set<TargetPlatform>([
  "instagram",
  "tiktok",
  "facebook",
  "x",
  "whatsapp",
]);

const PLATFORM_LABELS: Record<TargetPlatform, string> = {
  instagram: "Instagram",
  tiktok: "TikTok",
  facebook: "Facebook",
  x: "X (Twitter)",
  whatsapp: "WhatsApp",
};

export function normalizeTargetPlatform(sourcePlatform?: string | null): TargetPlatform {
  const lower = (sourcePlatform || "").toLowerCase().trim() as TargetPlatform;
  return VALID_PLATFORMS.has(lower) ? lower : "instagram";
}

export function buildDraftSuggestion(params: {
  sourcePlatform?: string | null;
  analysis: AnalysisForSuggestion | null;
  styleGuideVoice?: string | null;
  locale?: Locale;
}): DraftSuggestionResult {
  const lang = params.locale ?? "id";
  const platform = normalizeTargetPlatform(params.sourcePlatform);
  const platformName = PLATFORM_LABELS[platform];

  if (!params.analysis) {
    return {
      platform,
      format:
        platform === "tiktok"
          ? "short_video_script"
          : platform === "x"
            ? "comment_reply"
            : "caption",
      targetAudience:
        lang === "en"
          ? `Cirebon residents & ${platformName} users (waiting for analysis)`
          : `Warga Cirebon & pengguna ${platformName} (menunggu hasil analisis)`,
      tone:
        lang === "en"
          ? "Calm, empathetic, grounded in verified facts"
          : "Tenang, empatik, dan berbasis fakta terverifikasi",
      provenance:
        lang === "en"
          ? `Initial suggestion from source platform (${platformName}). Run Analysis for tailored audience and tone.`
          : `Dasar awal dari platform sumber (${platformName}). Jalankan Analisis agar audiens, format, dan nada disesuaikan otomatis.`,
    };
  }

  const {
    narrativeType,
    targetGroups,
    manipulationTechniques,
    riskLevel,
    nveIndication,
    shouldRespond,
  } = params.analysis;

  // 1. Tentukan format paling efektif berdasarkan platform sumber & kompleksitas narasi
  let format: DraftFormat = "caption";
  if (platform === "tiktok") {
    format = "short_video_script";
  } else if (platform === "x") {
    format = "comment_reply";
  } else if (platform === "whatsapp") {
    format = "caption";
  } else if (shouldRespond === "pantau" && riskLevel === "rendah") {
    format = "comment_reply";
  } else if (
    manipulationTechniques.length >= 2 ||
    riskLevel === "tinggi" ||
    riskLevel === "ekstrem"
  ) {
    format = "carousel";
  }

  // 2. Susun audiens sasaran dari kelompok sasaran analisis + platform + konteks lokal Cirebon
  const cleanedGroups = targetGroups.map((g) => g.trim()).filter(Boolean);
  const groupsSummary = cleanedGroups.slice(0, 3).join(", ");
  const cleanNarrative = narrativeType.trim();

  let targetAudience: string;
  if (cleanedGroups.length > 0) {
    targetAudience =
      lang === "en"
        ? `Cirebon ${platformName} users & interfaith community, especially ${groupsSummary}${cleanNarrative ? ` (issue: ${cleanNarrative})` : ""}`
        : `Pengguna ${platformName} & warga Cirebon lintas komunitas, khususnya ${groupsSummary}${cleanNarrative ? ` (isu: ${cleanNarrative})` : ""}`;
  } else {
    targetAudience =
      lang === "en"
        ? `Cirebon ${platformName} audience${cleanNarrative ? ` affected by ${cleanNarrative}` : ""}`
        : `Warga & pengguna ${platformName} di Cirebon${cleanNarrative ? ` terkait isu ${cleanNarrative}` : ""}`;
  }

  // 3. Tentukan nada komunikasi berdasarkan risiko, indikasi NVE, rekomendasi respons, & Standar AI
  let tone: string;
  if (nveIndication || riskLevel === "ekstrem" || riskLevel === "tinggi") {
    tone =
      lang === "en"
        ? "Very calm, de-escalating, firm on safety, empathetic & strictly factual"
        : "Sangat tenang, meredakan eskalasi, berempati, dan lugas berbasis fakta terverifikasi";
  } else if (shouldRespond === "abaikan") {
    tone =
      lang === "en"
        ? "Preventive educational resilience without amplifying provocations"
        : "Edukasi preventif yang sejuk untuk penguatan warga tanpa memperbesar provokasi";
  } else if (shouldRespond === "pantau") {
    tone =
      lang === "en"
        ? "Measured, welcoming, brief clarification that prevents polarization"
        : "Sejuk, singkat, dan mengajak tabayyun tanpa memicu perdebatan berkepanjangan";
  } else {
    const hasWarmStyle = Boolean(params.styleGuideVoice?.toLowerCase().includes("sedulur"));
    tone =
      lang === "en"
        ? "Warm, inclusive, clarifying generalizations respectfully"
        : hasWarmStyle
          ? "Hangat, inklusif khas Cirebon (sapaan santun), jernih meluruskan generalisasi"
          : "Hangat, empatik, inklusif, dan jernih meluruskan narasi tanpa menggurui";
  }

  const provenance =
    lang === "en"
      ? `Suggested from analysis (${cleanNarrative || "narrative"}, risk: ${riskLevel}, targets: ${groupsSummary || "-"}) & source ${platformName}.`
      : `Disarankan dari hasil analisis (${cleanNarrative || "narasi"}, risiko: ${riskLevel}, sasaran: ${groupsSummary || "-"}) & sumber ${platformName}.`;

  return {
    platform,
    format,
    targetAudience,
    tone,
    provenance,
  };
}
