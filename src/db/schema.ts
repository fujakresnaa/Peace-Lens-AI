import {
  boolean,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

export const userRoleEnum = pgEnum("user_role", ["admin", "editor", "reviewer"]);

export const caseStatusEnum = pgEnum("case_status", [
  "draft_analysis",
  "drafting",
  "checking",
  "in_review",
  "approved",
  "returned",
  "ready_to_publish",
  "published",
]);

export const riskLevelEnum = pgEnum("risk_level", [
  "rendah",
  "sedang",
  "tinggi",
  "ekstrem",
]);

export const respondDecisionEnum = pgEnum("respond_decision", [
  "perlu",
  "pantau",
  "abaikan",
]);

export const platformEnum = pgEnum("target_platform", [
  "instagram",
  "tiktok",
  "facebook",
  "x",
  "whatsapp",
]);

export const draftFormatEnum = pgEnum("draft_format", [
  "caption",
  "carousel",
  "short_video_script",
  "comment_reply",
]);

export const draftOriginEnum = pgEnum("draft_origin", ["ai", "human_edit"]);

export const checklistCategoryEnum = pgEnum("checklist_category", [
  "akurasi",
  "etika",
  "gedsi",
  "privasi",
]);

export const aiChecklistHintEnum = pgEnum("ai_checklist_hint", [
  "lulus_saran",
  "perlu_perhatian",
  "perlu_verifikasi",
]);

export const reviewDecisionEnum = pgEnum("review_decision", [
  "approved",
  "returned",
  "commented",
]);

export const contextStatusEnum = pgEnum("context_status", [
  "draft",
  "validated",
]);

export const modelUsageStatusEnum = pgEnum("model_usage_status", [
  "success",
  "fallback_success",
  "rate_limited",
  "error",
]);

export const workflowNameEnum = pgEnum("workflow_name", [
  "analisis",
  "draf",
  "cek",
]);

export const organizations = pgTable("organizations", {
  id: uuid("id").defaultRandom().primaryKey(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  city: text("city").notNull().default("Cirebon"),
  isCoordinator: boolean("is_coordinator").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const users = pgTable("users", {
  id: text("id").primaryKey(),
  organizationId: uuid("organization_id")
    .notNull()
    .references(() => organizations.id, { onDelete: "restrict" }),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  role: userRoleEnum("role").notNull().default("editor"),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const sessions = pgTable("sessions", {
  id: text("id").primaryKey(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  token: text("token").notNull().unique(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
});

export const accounts = pgTable("accounts", {
  id: text("id").primaryKey(),
  accountId: text("account_id").notNull(),
  providerId: text("provider_id").notNull(),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  idToken: text("id_token"),
  accessTokenExpiresAt: timestamp("access_token_expires_at", {
    withTimezone: true,
  }),
  refreshTokenExpiresAt: timestamp("refresh_token_expires_at", {
    withTimezone: true,
  }),
  scope: text("scope"),
  password: text("password"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const verifications = pgTable("verifications", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow(),
});

export const cases = pgTable("cases", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id")
    .notNull()
    .references(() => organizations.id, { onDelete: "restrict" }),
  createdBy: text("created_by")
    .notNull()
    .references(() => users.id, { onDelete: "restrict" }),
  title: text("title").notNull(),
  sourcePlatform: text("source_platform").notNull().default("lainnya"),
  // Disimpan hanya setelah redaksi PII — identitas pembuat unggahan tidak pernah disimpan
  redactedText: text("redacted_text").notNull(),
  redactionSummary: jsonb("redaction_summary")
    .$type<{ removedCount: number; categories: string[] }>()
    .notNull()
    .default({ removedCount: 0, categories: [] }),
  selectedDraftVersionId: uuid("selected_draft_version_id"),
  assignedReviewerId: text("assigned_reviewer_id").references(() => users.id, {
    onDelete: "set null",
  }),
  assignedReviewerAt: timestamp("assigned_reviewer_at", { withTimezone: true }),
  assignedReviewerBy: text("assigned_reviewer_by").references(() => users.id, {
    onDelete: "set null",
  }),
  status: caseStatusEnum("status").notNull().default("draft_analysis"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedBy: text("updated_by").references(() => users.id, {
    onDelete: "set null",
  }),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
  deletedBy: text("deleted_by").references(() => users.id, {
    onDelete: "set null",
  }),
});

export const analyses = pgTable("analyses", {
  id: uuid("id").defaultRandom().primaryKey(),
  caseId: uuid("case_id")
    .notNull()
    .references(() => cases.id, { onDelete: "cascade" }),
  organizationId: uuid("organization_id")
    .notNull()
    .references(() => organizations.id, { onDelete: "restrict" }),
  narrativeType: text("narrative_type").notNull(),
  targetGroups: jsonb("target_groups").$type<string[]>().notNull(),
  manipulationTechniques: jsonb("manipulation_techniques")
    .$type<string[]>()
    .notNull(),
  riskLevel: riskLevelEnum("risk_level").notNull(),
  nveIndication: boolean("nve_indication").notNull().default(false),
  nveNotes: text("nve_notes").notNull().default(""),
  shouldRespond: respondDecisionEnum("should_respond").notNull(),
  recommendationReason: text("recommendation_reason").notNull(),
  aiRawOutput: jsonb("ai_raw_output").$type<Record<string, unknown>>().notNull(),
  humanCorrectedOutput: jsonb("human_corrected_output").$type<
    Record<string, unknown> | null
  >(),
  isHumanCorrected: boolean("is_human_corrected").notNull().default(false),
  workflowRunId: text("workflow_run_id"),
  createdBy: text("created_by")
    .notNull()
    .references(() => users.id, { onDelete: "restrict" }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const drafts = pgTable("drafts", {
  id: uuid("id").defaultRandom().primaryKey(),
  caseId: uuid("case_id")
    .notNull()
    .references(() => cases.id, { onDelete: "cascade" }),
  analysisId: uuid("analysis_id")
    .notNull()
    .references(() => analyses.id, { onDelete: "cascade" }),
  organizationId: uuid("organization_id")
    .notNull()
    .references(() => organizations.id, { onDelete: "restrict" }),
  targetAudience: text("target_audience").notNull(),
  platform: platformEnum("platform").notNull(),
  format: draftFormatEnum("format").notNull(),
  tone: text("tone").notNull(),
  workflowRunId: text("workflow_run_id"),
  createdBy: text("created_by")
    .notNull()
    .references(() => users.id, { onDelete: "restrict" }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const draftVersions = pgTable("draft_versions", {
  id: uuid("id").defaultRandom().primaryKey(),
  draftId: uuid("draft_id")
    .notNull()
    .references(() => drafts.id, { onDelete: "cascade" }),
  organizationId: uuid("organization_id")
    .notNull()
    .references(() => organizations.id, { onDelete: "restrict" }),
  versionNumber: integer("version_number").notNull(),
  optionLabel: text("option_label").notNull(),
  content: text("content").notNull(),
  citations: jsonb("citations")
    .$type<Array<{ title: string; source: string; excerpt?: string }>>()
    .notNull()
    .default([]),
  unverifiedClaims: jsonb("unverified_claims")
    .$type<string[]>()
    .notNull()
    .default([]),
  origin: draftOriginEnum("origin").notNull().default("ai"),
  createdBy: text("created_by")
    .notNull()
    .references(() => users.id, { onDelete: "restrict" }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const checklistTemplates = pgTable("checklist_templates", {
  id: uuid("id").defaultRandom().primaryKey(),
  code: text("code").notNull().unique(),
  category: checklistCategoryEnum("category").notNull(),
  title: text("title").notNull(),
  description: text("description").notNull(),
  sortOrder: integer("sort_order").notNull().default(0),
  isRequired: boolean("is_required").notNull().default(true),
  isActive: boolean("is_active").notNull().default(true),
  createdBy: text("created_by").references(() => users.id, {
    onDelete: "set null",
  }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedBy: text("updated_by").references(() => users.id, {
    onDelete: "set null",
  }),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const checklistResults = pgTable(
  "checklist_results",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    draftVersionId: uuid("draft_version_id")
      .notNull()
      .references(() => draftVersions.id, { onDelete: "cascade" }),
    templateId: uuid("template_id")
      .notNull()
      .references(() => checklistTemplates.id, { onDelete: "restrict" }),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "restrict" }),
    aiNote: text("ai_note").notNull().default(""),
    aiStatusHint: aiChecklistHintEnum("ai_status_hint")
      .notNull()
      .default("perlu_perhatian"),
    // Hanya boleh diubah oleh manusia (bukan oleh workflow AI)
    humanChecked: boolean("human_checked").notNull().default(false),
    humanNote: text("human_note").notNull().default(""),
    checkedBy: text("checked_by").references(() => users.id, {
      onDelete: "set null",
    }),
    checkedAt: timestamp("checked_at", { withTimezone: true }),
    workflowRunId: text("workflow_run_id"),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("checklist_results_version_template_idx").on(
      table.draftVersionId,
      table.templateId,
    ),
  ],
);

export const reviews = pgTable("reviews", {
  id: uuid("id").defaultRandom().primaryKey(),
  caseId: uuid("case_id")
    .notNull()
    .references(() => cases.id, { onDelete: "cascade" }),
  draftVersionId: uuid("draft_version_id")
    .notNull()
    .references(() => draftVersions.id, { onDelete: "cascade" }),
  organizationId: uuid("organization_id")
    .notNull()
    .references(() => organizations.id, { onDelete: "restrict" }),
  reviewerId: text("reviewer_id")
    .notNull()
    .references(() => users.id, { onDelete: "restrict" }),
  decision: reviewDecisionEnum("decision").notNull(),
  comment: text("comment").notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const contextDocuments = pgTable("context_documents", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id")
    .notNull()
    .references(() => organizations.id, { onDelete: "restrict" }),
  title: text("title").notNull(),
  source: text("source").notNull(),
  validatorName: text("validator_name"),
  validatedAt: timestamp("validated_at", { withTimezone: true }),
  status: contextStatusEnum("status").notNull().default("draft"),
  storagePath: text("storage_path").notNull(),
  mimeType: text("mime_type").notNull(),
  chunkCount: integer("chunk_count").notNull().default(0),
  indexedAt: timestamp("indexed_at", { withTimezone: true }),
  uploadedBy: text("uploaded_by")
    .notNull()
    .references(() => users.id, { onDelete: "restrict" }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
  deletedBy: text("deleted_by").references(() => users.id, {
    onDelete: "set null",
  }),
});

export const contextChunks = pgTable(
  "context_chunks",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    documentId: uuid("document_id")
      .notNull()
      .references(() => contextDocuments.id, { onDelete: "cascade" }),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "restrict" }),
    chunkIndex: integer("chunk_index").notNull(),
    content: text("content").notNull(),
    embeddingJson: jsonb("embedding_json").$type<number[] | null>(),
    embeddingDim: integer("embedding_dim").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("context_chunks_doc_idx").on(table.documentId, table.chunkIndex),
  ],
);

export const styleGuides = pgTable("style_guides", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").references(() => organizations.id, {
    onDelete: "cascade",
  }),
  name: text("name").notNull(),
  voiceSummary: text("voice_summary").notNull(),
  structureRules: text("structure_rules").notNull(),
  platformRules: jsonb("platform_rules")
    .$type<Record<string, string>>()
    .notNull()
    .default({}),
  forbiddenPhrases: jsonb("forbidden_phrases")
    .$type<string[]>()
    .notNull()
    .default([]),
  preferredPhrases: jsonb("preferred_phrases")
    .$type<Array<{ avoid: string; use: string }>>()
    .notNull()
    .default([]),
  sampleExamples: text("sample_examples").notNull().default(""),
  isActive: boolean("is_active").notNull().default(true),
  createdBy: text("created_by").references(() => users.id, {
    onDelete: "set null",
  }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedBy: text("updated_by").references(() => users.id, {
    onDelete: "set null",
  }),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const publications = pgTable("publications", {
  id: uuid("id").defaultRandom().primaryKey(),
  caseId: uuid("case_id")
    .notNull()
    .references(() => cases.id, { onDelete: "cascade" }),
  draftVersionId: uuid("draft_version_id")
    .notNull()
    .references(() => draftVersions.id, { onDelete: "restrict" }),
  organizationId: uuid("organization_id")
    .notNull()
    .references(() => organizations.id, { onDelete: "restrict" }),
  platform: platformEnum("platform").notNull(),
  publishedUrl: text("published_url").notNull(),
  publishedAt: timestamp("published_at", { withTimezone: true }).notNull(),
  reachCount: integer("reach_count").notNull().default(0),
  engagementCount: integer("engagement_count").notNull().default(0),
  likesCount: integer("likes_count").notNull().default(0),
  commentsCount: integer("comments_count").notNull().default(0),
  previewTitle: text("preview_title").notNull().default(""),
  thumbnailUrl: text("thumbnail_url"),
  metadataStatus: text("metadata_status").notNull().default("manual"),
  metadataNote: text("metadata_note").notNull().default(""),
  metadataFetchedAt: timestamp("metadata_fetched_at", { withTimezone: true }),
  notes: text("notes").notNull().default(""),
  recordedBy: text("recorded_by")
    .notNull()
    .references(() => users.id, { onDelete: "restrict" }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const systemCoreRules = pgTable("system_core_rules", {
  id: uuid("id").defaultRandom().primaryKey(),
  code: text("code").notNull().unique(),
  domainId: text("domain_id").notNull(),
  domainEn: text("domain_en").notNull(),
  ruleId: text("rule_id").notNull(),
  ruleEn: text("rule_en").notNull(),
  sortOrder: integer("sort_order").notNull().default(0),
  isActive: boolean("is_active").notNull().default(true),
  createdBy: text("created_by").references(() => users.id, {
    onDelete: "set null",
  }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedBy: text("updated_by").references(() => users.id, {
    onDelete: "set null",
  }),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const analysisParameterConfigs = pgTable(
  "analysis_parameter_configs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    parameterGroup: text("parameter_group").notNull(),
    code: text("code").notNull(),
    labelId: text("label_id").notNull(),
    labelEn: text("label_en").notNull(),
    criteriaId: text("criteria_id").notNull(),
    criteriaEn: text("criteria_en").notNull(),
    badgeTone: text("badge_tone").notNull().default("neutral"),
    sortOrder: integer("sort_order").notNull().default(0),
    isSystemEnum: boolean("is_system_enum").notNull().default(false),
    isActive: boolean("is_active").notNull().default(true),
    createdBy: text("created_by").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedBy: text("updated_by").references(() => users.id, {
      onDelete: "set null",
    }),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("analysis_parameter_group_code_idx").on(
      table.parameterGroup,
      table.code,
    ),
  ],
);

export const surveys = pgTable("surveys", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id")
    .notNull()
    .references(() => organizations.id, { onDelete: "restrict" }),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "restrict" }),
  caseId: uuid("case_id").references(() => cases.id, { onDelete: "set null" }),
  rating: integer("rating").notNull(),
  easeScore: integer("ease_score").notNull(),
  feedback: text("feedback").notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const modelUsageLogs = pgTable("model_usage_logs", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id")
    .notNull()
    .references(() => organizations.id, { onDelete: "restrict" }),
  userId: text("user_id").references(() => users.id, { onDelete: "set null" }),
  caseId: uuid("case_id").references(() => cases.id, { onDelete: "set null" }),
  workflowName: workflowNameEnum("workflow_name").notNull(),
  aliasUsed: text("alias_used").notNull(),
  actualProviderModel: text("actual_provider_model").notNull().default(""),
  promptTokens: integer("prompt_tokens").notNull().default(0),
  completionTokens: integer("completion_tokens").notNull().default(0),
  latencyMs: integer("latency_ms").notNull().default(0),
  status: modelUsageStatusEnum("status").notNull(),
  errorCode: text("error_code"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const modelRoutingConfigs = pgTable("model_routing_configs", {
  id: uuid("id").defaultRandom().primaryKey(),
  aliasName: text("alias_name").notNull().unique(),
  primaryModel: text("primary_model").notNull(),
  fallbackOrder: jsonb("fallback_order").$type<string[]>().notNull().default([]),
  isEnabled: boolean("is_enabled").notNull().default(true),
  maxOutputTokens: integer("max_output_tokens").notNull().default(2000),
  outputTokenTarget: integer("output_token_target"),
  updatedBy: text("updated_by").references(() => users.id, {
    onDelete: "set null",
  }),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const auditLogs = pgTable("audit_logs", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id")
    .notNull()
    .references(() => organizations.id, { onDelete: "restrict" }),
  userId: text("user_id").references(() => users.id, { onDelete: "set null" }),
  action: text("action").notNull(),
  entityType: text("entity_type").notNull(),
  entityId: text("entity_id").notNull(),
  metadata: jsonb("metadata")
    .$type<Record<string, unknown>>()
    .notNull()
    .default({}),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});
