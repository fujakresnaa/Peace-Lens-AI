import { z } from "zod";

export const RISK_LEVELS = ["rendah", "sedang", "tinggi", "ekstrem"] as const;
export const RESPOND_DECISIONS = ["perlu", "pantau", "abaikan"] as const;
export const TARGET_PLATFORMS = [
  "instagram",
  "tiktok",
  "facebook",
  "x",
  "whatsapp",
] as const;
export const DRAFT_FORMATS = [
  "caption",
  "carousel",
  "short_video_script",
  "comment_reply",
] as const;
export const AI_CHECKLIST_HINTS = [
  "lulus_saran",
  "perlu_perhatian",
  "perlu_verifikasi",
] as const;

export const analysisOutputSchema = z.object({
  narrative_type: z.string().min(2),
  target_groups: z.array(z.string().min(1)).min(1),
  manipulation_techniques: z.array(z.string().min(1)).min(1),
  risk_level: z.enum(RISK_LEVELS),
  nve_indication: z.boolean(),
  nve_notes: z.string().default(""),
  should_respond: z.enum(RESPOND_DECISIONS),
  recommendation_reason: z.string().min(5),
});

export type AnalysisOutput = z.infer<typeof analysisOutputSchema>;

export const draftCitationSchema = z.object({
  title: z.string().min(1),
  source: z.string().default("Pustaka Konteks"),
  excerpt: z.string().optional(),
});

export const draftOptionSchema = z.object({
  option_label: z.string().min(1),
  content: z.string().min(10),
  citations: z.array(draftCitationSchema).default([]),
  unverified_claims: z.array(z.string()).default([]),
});

export const draftOutputSchema = z.object({
  options: z.array(draftOptionSchema).min(2).max(3),
});

export type DraftOutput = z.infer<typeof draftOutputSchema>;

export const checkItemOutputSchema = z.object({
  code: z.string().min(2),
  ai_status_hint: z.enum(AI_CHECKLIST_HINTS),
  ai_note: z.string().min(2),
});

export const checkOutputSchema = z.object({
  items: z.array(checkItemOutputSchema).min(1),
});

export type CheckOutput = z.infer<typeof checkOutputSchema>;

export const autoFixDraftOutputSchema = z.object({
  fixed_content: z.string().min(20),
  addressed_codes: z.array(z.string()).default([]),
  change_summary: z.string().min(3),
  unverified_claims: z.array(z.string()).default([]),
});

export type AutoFixDraftOutput = z.infer<typeof autoFixDraftOutputSchema>;

export function parseJsonWithFence<TSchema extends z.ZodTypeAny>(
  raw: unknown,
  schema: TSchema,
): z.infer<TSchema> {
  if (typeof raw === "object" && raw !== null) {
    return schema.parse(raw);
  }
  if (typeof raw !== "string") {
    throw new Error("Keluaran workflow bukan string JSON atau objek");
  }
  const cleaned = raw.replace(/^```(?:json)?\s*|\s*```$/gi, "").trim();
  const parsed = JSON.parse(cleaned);
  return schema.parse(parsed);
}
