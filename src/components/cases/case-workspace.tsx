"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Download,
  FileEdit,
  GitCompare,
  Heart,
  Link2,
  Loader2,
  MessageSquare,
  Pencil,
  PenTool,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  Trash2,
  UserCheck,
  Wand2,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  resolveAnalysisParameterDisplay,
  type AnalysisParameterItem,
} from "@/lib/analysis-params-shared";
import { buildDraftSuggestion } from "@/lib/draft-suggestion";
import { UI_COPY } from "@/lib/i18n";
import type { LinkMetadataResult } from "@/lib/link-metadata";
import type { AppRole } from "@/lib/session";
import { PublicationThumbnail } from "@/components/cases/publication-thumbnail";
import { useI18n } from "@/components/layout/i18n-provider";
import { PrivacyNotice } from "@/components/layout/privacy-notice";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { ModalDialog } from "@/components/ui/modal-dialog";
import { cn, formatInteger, formatWibDate } from "@/lib/utils";

export type CaseWorkflowStep = "analisis" | "draf" | "cek" | "tinjauan";
type TabStep = CaseWorkflowStep;

export interface CaseWorkspaceData {
  caseItem: {
    id: string;
    title: string;
    sourcePlatform: string;
    redactedText: string;
    redactionSummary: { removedCount: number; categories: string[] };
    selectedDraftVersionId: string | null;
    status: string;
    createdBy?: string;
    createdByName?: string;
    createdAt?: string | Date;
    updatedBy?: string | null;
    updatedByName?: string;
    updatedAt?: string | Date;
    assignedReviewerId?: string | null;
    assignedReviewerName?: string | null;
    assignedReviewerAt?: string | Date | null;
    assignedReviewerByName?: string | null;
    canDelete?: boolean;
  };
  assignableReviewers?: Array<{
    id: string;
    name: string;
    email: string;
    role: AppRole;
  }>;
  analysis: {
    id: string;
    narrativeType: string;
    targetGroups: string[];
    manipulationTechniques: string[];
    riskLevel: "rendah" | "sedang" | "tinggi" | "ekstrem";
    nveIndication: boolean;
    nveNotes: string;
    shouldRespond: "perlu" | "pantau" | "abaikan";
    recommendationReason: string;
    isHumanCorrected: boolean;
  } | null;
  draft: {
    id: string;
    targetAudience: string;
    platform: "instagram" | "tiktok" | "facebook" | "x" | "whatsapp";
    format: "caption" | "carousel" | "short_video_script" | "comment_reply";
    tone: string;
  } | null;
  draftVersions: Array<{
    id: string;
    versionNumber: number;
    optionLabel: string;
    content: string;
    citations: Array<{ title: string; source: string; excerpt?: string }>;
    unverifiedClaims: string[];
    origin: "ai" | "human_edit";
    createdAt: string | Date;
  }>;
  checklistTemplates: Array<{
    id: string;
    code: string;
    category: "akurasi" | "etika" | "gedsi" | "privasi";
    title: string;
    description: string;
    sortOrder: number;
    isRequired: boolean;
  }>;
  checklistResults: Array<{
    id: string;
    draftVersionId: string;
    templateId: string;
    aiNote: string;
    aiStatusHint: "lulus_saran" | "perlu_perhatian" | "perlu_verifikasi";
    humanChecked: boolean;
    humanNote: string;
    checkedBy: string | null;
  }>;
  activeVersionId: string | null;
  validatedContextDocs?: Array<{
    id: string;
    title: string;
    source: string;
    validatorName: string | null;
  }>;
  reviews?: Array<{
    id: string;
    draftVersionId: string;
    reviewerName: string;
    reviewerRole: string;
    decision: "approved" | "returned" | "commented";
    comment: string;
    createdAt: string | Date;
  }>;
  publications?: Array<{
    id: string;
    draftVersionId: string;
    platform: string;
    publishedUrl: string;
    publishedAt: string | Date;
    reachCount: number;
    engagementCount: number;
    likesCount?: number;
    commentsCount?: number;
    previewTitle?: string;
    thumbnailUrl?: string | null;
    metadataStatus?: string;
    metadataNote?: string;
    metadataFetchedAt?: string | Date | null;
    notes: string;
  }>;
  styleGuide?: {
    name: string;
    voiceSummary?: string;
    hasOrgOverride: boolean;
  };
  analysisParameters?: AnalysisParameterItem[];
  workflowConfigs?: {
    analisis: {
      isEnabled: boolean;
      maxOutputTokens: number;
      outputTokenTarget: number | null;
    };
    draf: {
      isEnabled: boolean;
      maxOutputTokens: number;
      outputTokenTarget: number | null;
    };
    cek: {
      isEnabled: boolean;
      maxOutputTokens: number;
      outputTokenTarget: number | null;
    };
  };
}

const RISK_TONE: Record<string, "positive" | "warning" | "danger"> = {
  rendah: "positive",
  sedang: "warning",
  tinggi: "danger",
  ekstrem: "danger",
};

type AiChecklistHint = "lulus_saran" | "perlu_verifikasi" | "perlu_perhatian";

const AI_HINT_STYLE: Record<
  AiChecklistHint,
  {
    badgeTone: "positive" | "warning" | "danger";
    rowClass: string;
    edgeClass: string;
    noteBoxClass: string;
    isFlagged: boolean;
  }
> = {
  perlu_perhatian: {
    badgeTone: "danger",
    rowClass: "bg-[var(--danger-tint)]/30",
    edgeClass: "shadow-[inset_3px_0_0_var(--danger)]",
    noteBoxClass:
      "border-[var(--danger)]/45 border-l-[3px] border-l-[var(--danger)] bg-[var(--danger-tint)]/35",
    isFlagged: true,
  },
  perlu_verifikasi: {
    badgeTone: "warning",
    rowClass: "bg-[var(--warning-tint)]/25",
    edgeClass: "shadow-[inset_3px_0_0_var(--warning)]",
    noteBoxClass:
      "border-[var(--warning)]/45 border-l-[3px] border-l-[var(--warning)] bg-[var(--warning-tint)]/35",
    isFlagged: true,
  },
  lulus_saran: {
    badgeTone: "positive",
    rowClass: "",
    edgeClass: "",
    noteBoxClass:
      "border-[var(--positive)]/35 border-l-[3px] border-l-[var(--positive)] bg-[var(--positive-tint)]/20",
    isFlagged: false,
  },
};

export function CaseWorkspace({
  initialData,
  userRole = "editor",
  embedded = false,
  initialStep,
  onCaseUpdated,
  onCaseDeleted,
}: {
  initialData: CaseWorkspaceData;
  userRole?: AppRole;
  embedded?: boolean;
  initialStep?: CaseWorkflowStep;
  onCaseUpdated?: () => void | Promise<void>;
  onCaseDeleted?: () => void | Promise<void>;
}) {
  const router = useRouter();
  const { locale, t } = useI18n();
  const [data, setData] = useState<CaseWorkspaceData>(initialData);

  const analysisParams = useMemo(
    () => data.analysisParameters ?? [],
    [data.analysisParameters],
  );
  const riskOptions = useMemo(
    () =>
      (["rendah", "sedang", "tinggi", "ekstrem"] as const).map((code) => ({
        code,
        ...resolveAnalysisParameterDisplay(
          analysisParams,
          "risk_level",
          code,
          locale,
          t.statuses.risk[code] ?? code,
          RISK_TONE[code] ?? "neutral",
        ),
      })),
    [analysisParams, locale, t],
  );
  const respondOptions = useMemo(
    () =>
      (["perlu", "pantau", "abaikan"] as const).map((code) => ({
        code,
        ...resolveAnalysisParameterDisplay(
          analysisParams,
          "response_status",
          code,
          locale,
          t.statuses.recommendation[code] ?? code,
          "accent",
        ),
      })),
    [analysisParams, locale, t],
  );
  const narrativePresets = useMemo(
    () =>
      analysisParams.filter(
        (p) => p.parameterGroup === "narrative_category" && p.isActive,
      ),
    [analysisParams],
  );
  const techniquePresets = useMemo(
    () =>
      analysisParams.filter(
        (p) => p.parameterGroup === "manipulation_technique" && p.isActive,
      ),
    [analysisParams],
  );
  const currentRiskMeta = useMemo(
    () =>
      data.analysis
        ? resolveAnalysisParameterDisplay(
            analysisParams,
            "risk_level",
            data.analysis.riskLevel,
            locale,
            t.statuses.risk[data.analysis.riskLevel] ?? data.analysis.riskLevel,
            RISK_TONE[data.analysis.riskLevel] ?? "neutral",
          )
        : null,
    [analysisParams, data.analysis, locale, t],
  );
  const currentRespondMeta = useMemo(
    () =>
      data.analysis
        ? resolveAnalysisParameterDisplay(
            analysisParams,
            "response_status",
            data.analysis.shouldRespond,
            locale,
            t.statuses.recommendation[data.analysis.shouldRespond] ??
              data.analysis.shouldRespond,
            "accent",
          )
        : null,
    [analysisParams, data.analysis, locale, t],
  );
  const [activeStep, setActiveStep] = useState<TabStep>(() => {
    if (initialStep) return initialStep;
    if (!initialData.analysis) return "analisis";
    if (initialData.draftVersions.length === 0) return "draf";
    if (
      initialData.caseItem.status === "in_review" ||
      initialData.caseItem.status === "approved" ||
      initialData.caseItem.status === "ready_to_publish" ||
      initialData.caseItem.status === "published"
    ) {
      return "tinjauan";
    }
    return "cek";
  });

  const [busyAction, setBusyActionState] = useState<string | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);

  function setBusyAction(action: string | null) {
    setBusyActionState(action);
    setElapsedSeconds(0);
  }

  useEffect(() => {
    if (!busyAction) return;
    const id = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [busyAction]);

  // Dialog states (seluruh form berada dalam popup modal dialog)
  const [analysisDialogOpen, setAnalysisDialogOpen] = useState(false);
  const [draftConfigDialogOpen, setDraftConfigDialogOpen] = useState(false);
  const [editVersionDialogOpen, setEditVersionDialogOpen] = useState(false);
  const [compareDialogOpen, setCompareDialogOpen] = useState(false);
  const [noteDialogTemplateId, setNoteDialogTemplateId] = useState<string | null>(
    null,
  );
  const [checkFilterFlaggedOnly, setCheckFilterFlaggedOnly] = useState(false);
  const [reviewDialogOpen, setReviewDialogOpen] = useState(false);
  const [assigneeSelection, setAssigneeSelection] = useState(
    initialData.caseItem.assignedReviewerId ?? "",
  );
  const [publishDialogOpen, setPublishDialogOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleteReason, setDeleteReason] = useState("");

  // Form state: koreksi analisis
  const [narrativeType, setNarrativeType] = useState(
    initialData.analysis?.narrativeType ?? "",
  );
  const [targetGroupsText, setTargetGroupsText] = useState(
    initialData.analysis?.targetGroups.join(", ") ?? "",
  );
  const [techniquesText, setTechniquesText] = useState(
    initialData.analysis?.manipulationTechniques.join(", ") ?? "",
  );
  const [riskLevel, setRiskLevel] = useState<
    "rendah" | "sedang" | "tinggi" | "ekstrem"
  >(initialData.analysis?.riskLevel ?? "sedang");
  const [nveIndication, setNveIndication] = useState(
    initialData.analysis?.nveIndication ?? false,
  );
  const [nveNotes, setNveNotes] = useState(initialData.analysis?.nveNotes ?? "");
  const [shouldRespond, setShouldRespond] = useState<
    "perlu" | "pantau" | "abaikan"
  >(initialData.analysis?.shouldRespond ?? "perlu");
  const [recommendationReason, setRecommendationReason] = useState(
    initialData.analysis?.recommendationReason ?? "",
  );

  // Override opsional pengguna; saat null otomatis mengikuti draft tersimpan atau saran dari hasil analisis
  const [targetAudienceInput, setTargetAudienceInput] = useState<string | null>(
    null,
  );
  const [platformInput, setPlatformInput] = useState<
    "instagram" | "tiktok" | "facebook" | "x" | "whatsapp" | null
  >(null);
  const [formatInput, setFormatInput] = useState<
    "caption" | "carousel" | "short_video_script" | "comment_reply" | null
  >(null);
  const [toneInput, setToneInput] = useState<string | null>(null);

  const draftSuggestion = useMemo(
    () =>
      buildDraftSuggestion({
        sourcePlatform: data.caseItem.sourcePlatform,
        analysis: data.analysis,
        styleGuideVoice: data.styleGuide?.voiceSummary,
        locale,
      }),
    [
      data.caseItem.sourcePlatform,
      data.analysis,
      data.styleGuide?.voiceSummary,
      locale,
    ],
  );

  const targetAudience =
    targetAudienceInput ??
    data.draft?.targetAudience ??
    draftSuggestion.targetAudience;
  const platform =
    platformInput ?? data.draft?.platform ?? draftSuggestion.platform;
  const format = formatInput ?? data.draft?.format ?? draftSuggestion.format;
  const tone = toneInput ?? data.draft?.tone ?? draftSuggestion.tone;

  function applyDraftSuggestion() {
    setTargetAudienceInput(draftSuggestion.targetAudience);
    setPlatformInput(draftSuggestion.platform);
    setFormatInput(draftSuggestion.format);
    setToneInput(draftSuggestion.tone);
  }

  const activeVersion = useMemo(
    () =>
      data.draftVersions.find((v) => v.id === data.activeVersionId) ??
      data.draftVersions[0] ??
      null,
    [data.draftVersions, data.activeVersionId],
  );

  // Form state: edit versi draf
  const [editorContent, setEditorContent] = useState(
    activeVersion?.content ?? "",
  );
  const [editorLabel, setEditorLabel] = useState("");
  const [copiedFinal, setCopiedFinal] = useState(false);
  const [compareVersionId, setCompareVersionId] = useState<string>("");

  // Form state: catatan checklist per butir
  const [modalHumanNote, setModalHumanNote] = useState("");

  // Form state: tinjauan & publikasi manual
  const [reviewComment, setReviewComment] = useState("");
  const [pubPlatform, setPubPlatform] = useState<
    "instagram" | "tiktok" | "facebook" | "x" | "whatsapp"
  >(initialData.draft?.platform ?? "instagram");
  const [pubUrl, setPubUrl] = useState("");
  const [pubReach, setPubReach] = useState("0");
  const [pubEngagement, setPubEngagement] = useState("0");
  const [pubLikes, setPubLikes] = useState("0");
  const [pubComments, setPubComments] = useState("0");
  const [pubNotes, setPubNotes] = useState("");
  const [pubMetaPreview, setPubMetaPreview] =
    useState<LinkMetadataResult | null>(null);
  const [pubInspecting, setPubInspecting] = useState(false);
  const [refreshingPubId, setRefreshingPubId] = useState<string | null>(null);
  const lastInspectedUrlRef = useRef<string>("");

  async function inspectPubUrl(rawUrl: string) {
    const trimmed = rawUrl.trim();
    if (!/^https?:\/\/.+\..+/i.test(trimmed)) return;
    lastInspectedUrlRef.current = trimmed;
    setPubInspecting(true);
    try {
      const res = await fetch("/api/publications/inspect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: trimmed }),
      });
      const payload = await res.json().catch(() => null);
      if (!res.ok || !payload?.metadata) return;
      const meta = payload.metadata as LinkMetadataResult;
      if (lastInspectedUrlRef.current !== trimmed) return;

      setPubMetaPreview(meta);
      if (meta.likesCount !== null) {
        setPubLikes(String(meta.likesCount));
      }
      if (meta.commentsCount !== null) {
        setPubComments(String(meta.commentsCount));
      }
      if (meta.viewsCount !== null && (Number(pubReach) || 0) === 0) {
        setPubReach(String(meta.viewsCount));
      }
      const nextLikes = meta.likesCount ?? (Number(pubLikes) || 0);
      const nextComments = meta.commentsCount ?? (Number(pubComments) || 0);
      if (nextLikes + nextComments > 0) {
        setPubEngagement(String(nextLikes + nextComments));
      }
    } finally {
      if (lastInspectedUrlRef.current === trimmed) {
        setPubInspecting(false);
      }
    }
  }

  useEffect(() => {
    if (!publishDialogOpen) return;
    const trimmed = pubUrl.trim();
    if (!/^https?:\/\/.+\..+/i.test(trimmed)) return;
    if (trimmed === lastInspectedUrlRef.current) return;

    const timer = window.setTimeout(() => {
      void inspectPubUrl(trimmed);
    }, 650);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [publishDialogOpen, pubUrl]);

  async function handleRefreshPublication(pubId: string) {
    setErrorBanner(null);
    setRefreshingPubId(pubId);
    try {
      const res = await fetch(
        `/api/cases/${data.caseItem.id}/publications/${pubId}/refresh`,
        { method: "POST" },
      );
      const payload = await res.json();
      if (!res.ok) {
        setErrorBanner(payload.error || t.common.unknownError);
        return;
      }
      await refreshWorkspace();
      setStatusBanner(
        locale === "en"
          ? "Publication thumbnail and metrics synced."
          : "Thumbnail dan metrik publikasi diperbarui.",
      );
    } catch {
      setErrorBanner(t.common.networkError);
    } finally {
      setRefreshingPubId(null);
    }
  }

  const requiredTemplates = useMemo(
    () => data.checklistTemplates.filter((t) => t.isRequired),
    [data.checklistTemplates],
  );

  const resultMap = useMemo(
    () => new Map(data.checklistResults.map((r) => [r.templateId, r])),
    [data.checklistResults],
  );

  const checkAiSummary = useMemo(() => {
    let totalWithNote = 0;
    let nonCompliantCount = 0;
    let needsVerificationCount = 0;
    let compliantCount = 0;

    for (const tmpl of data.checklistTemplates) {
      const res = resultMap.get(tmpl.id);
      if (!res?.aiNote?.trim()) continue;
      totalWithNote += 1;
      if (res.aiStatusHint === "perlu_perhatian") {
        nonCompliantCount += 1;
      } else if (res.aiStatusHint === "perlu_verifikasi") {
        needsVerificationCount += 1;
      } else {
        compliantCount += 1;
      }
    }

    return {
      totalWithNote,
      nonCompliantCount,
      needsVerificationCount,
      compliantCount,
      flaggedCount: nonCompliantCount + needsVerificationCount,
    };
  }, [data.checklistTemplates, resultMap]);

  const visibleChecklistTemplates = useMemo(() => {
    if (!checkFilterFlaggedOnly) return data.checklistTemplates;
    return data.checklistTemplates.filter((tmpl) => {
      const res = resultMap.get(tmpl.id);
      return (
        Boolean(res?.aiNote?.trim()) &&
        res?.aiStatusHint !== undefined &&
        AI_HINT_STYLE[res.aiStatusHint].isFlagged
      );
    });
  }, [checkFilterFlaggedOnly, data.checklistTemplates, resultMap]);

  const humanCompletedCount = useMemo(
    () =>
      requiredTemplates.filter(
        (t) =>
          resultMap.get(t.id)?.humanChecked && resultMap.get(t.id)?.checkedBy,
      ).length,
    [requiredTemplates, resultMap],
  );

  const isChecklistComplete =
    requiredTemplates.length > 0 &&
    humanCompletedCount === requiredTemplates.length;

  const isStatusPublishable =
    data.caseItem.status === "approved" ||
    data.caseItem.status === "ready_to_publish" ||
    data.caseItem.status === "published";

  const canExportFinal = Boolean(
    activeVersion && isChecklistComplete && isStatusPublishable,
  );

  const activeNoteTemplate = useMemo(
    () => data.checklistTemplates.find((t) => t.id === noteDialogTemplateId) ?? null,
    [data.checklistTemplates, noteDialogTemplateId],
  );

  async function refreshWorkspace() {
    const res = await fetch(`/api/cases/${data.caseItem.id}`);
    if (!res.ok) return;
    const fresh = (await res.json()) as CaseWorkspaceData;
    setData(fresh);

    if (fresh.analysis) {
      setNarrativeType(fresh.analysis.narrativeType);
      setTargetGroupsText(fresh.analysis.targetGroups.join(", "));
      setTechniquesText(fresh.analysis.manipulationTechniques.join(", "));
      setRiskLevel(fresh.analysis.riskLevel);
      setNveIndication(fresh.analysis.nveIndication);
      setNveNotes(fresh.analysis.nveNotes);
      setShouldRespond(fresh.analysis.shouldRespond);
      setRecommendationReason(fresh.analysis.recommendationReason);
    }

    if (fresh.draft) {
      setTargetAudienceInput(null);
      setPlatformInput(null);
      setFormatInput(null);
      setToneInput(null);
    }
    setAssigneeSelection(fresh.caseItem.assignedReviewerId ?? "");

    const nextActive =
      fresh.draftVersions.find((v) => v.id === fresh.activeVersionId) ??
      fresh.draftVersions[0];
    if (nextActive) {
      setEditorContent(nextActive.content);
    }

    await onCaseUpdated?.();
  }

  async function handleRunAnalysis() {
    setErrorBanner(null);
    setStatusBanner(t.workspace.tabAnalysis.runningAiBtn);
    setBusyAction("analyze");

    try {
      const res = await fetch(`/api/cases/${data.caseItem.id}/analyze`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ uiLanguage: locale }),
      });
      const payload = await res.json();
      if (!res.ok) {
        setErrorBanner(payload.error || t.common.unknownError);
        setStatusBanner(null);
        return;
      }

      await refreshWorkspace();
      setStatusBanner(t.workspace.tabAnalysis.classificationTitle);
    } catch {
      setErrorBanner(t.common.networkError);
      setStatusBanner(null);
    } finally {
      setBusyAction(null);
    }
  }

  async function handleSaveAnalysisCorrection(event: FormEvent) {
    event.preventDefault();
    setErrorBanner(null);
    setBusyAction("correct_analysis");

    try {
      const res = await fetch(`/api/cases/${data.caseItem.id}/analyze`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          narrative_type: narrativeType,
          target_groups: targetGroupsText
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
          manipulation_techniques: techniquesText
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
          risk_level: riskLevel,
          nve_indication: nveIndication,
          nve_notes: nveNotes,
          should_respond: shouldRespond,
          recommendation_reason: recommendationReason,
        }),
      });
      const payload = await res.json();
      if (!res.ok) {
        setErrorBanner(payload.error || t.common.unknownError);
        return;
      }
      await refreshWorkspace();
      setAnalysisDialogOpen(false);
      setStatusBanner(t.workspace.tabAnalysis.humanCorrectedBadge);
    } finally {
      setBusyAction(null);
    }
  }

  async function handleGenerateDraft(event: FormEvent) {
    event.preventDefault();
    setErrorBanner(null);
    setStatusBanner(t.workspace.tabDraft.generatingBtn);
    setBusyAction("draft");

    try {
      const res = await fetch(`/api/cases/${data.caseItem.id}/draft`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetAudience,
          platform,
          format,
          tone,
          uiLanguage: locale,
        }),
      });
      const payload = await res.json();
      if (!res.ok) {
        setErrorBanner(payload.error || t.common.unknownError);
        setStatusBanner(null);
        return;
      }
      setDraftConfigDialogOpen(false);
      await refreshWorkspace();
      setStatusBanner(t.workspace.tabDraft.versionsHeading);
    } catch {
      setErrorBanner(t.common.networkError);
      setStatusBanner(null);
    } finally {
      setBusyAction(null);
    }
  }

  async function handleSelectVersion(versionId: string) {
    setErrorBanner(null);
    const chosen = data.draftVersions.find((v) => v.id === versionId);
    if (chosen) {
      setEditorContent(chosen.content);
    }

    const res = await fetch(`/api/cases/${data.caseItem.id}/draft-versions`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ draftVersionId: versionId }),
    });
    if (res.ok) {
      await refreshWorkspace();
    }
  }

  async function handleSaveHumanEdit(event: FormEvent) {
    event.preventDefault();
    if (!data.draft) return;
    setErrorBanner(null);
    setBusyAction("save_version");

    try {
      const res = await fetch(`/api/cases/${data.caseItem.id}/draft-versions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          draftId: data.draft.id,
          optionLabel:
            editorLabel.trim() || `Edit tim (${data.draftVersions.length + 1})`,
          content: editorContent,
        }),
      });
      const payload = await res.json();
      if (!res.ok) {
        setErrorBanner(payload.error || t.common.unknownError);
        return;
      }
      setEditorLabel("");
      setEditVersionDialogOpen(false);
      await refreshWorkspace();
      setStatusBanner(t.workspace.tabDraft.versionsHeading);
    } finally {
      setBusyAction(null);
    }
  }

  async function handleRunAiCheck() {
    if (!activeVersion) return;
    setErrorBanner(null);
    setStatusBanner(t.workspace.tabCheck.runningAiCheckBtn);
    setBusyAction("check_ai");

    try {
      const res = await fetch(`/api/cases/${data.caseItem.id}/check`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          draftVersionId: activeVersion.id,
          uiLanguage: locale,
        }),
      });
      const payload = await res.json();
      if (!res.ok) {
        setErrorBanner(payload.error || t.common.unknownError);
        setStatusBanner(null);
        return;
      }
      const freshResults = Array.isArray(payload.checklistResults)
        ? (payload.checklistResults as CaseWorkspaceData["checklistResults"])
        : [];
      const nonCompliantCount = freshResults.filter(
        (r) => r.aiNote?.trim() && r.aiStatusHint === "perlu_perhatian",
      ).length;
      const verifyCount = freshResults.filter(
        (r) => r.aiNote?.trim() && r.aiStatusHint === "perlu_verifikasi",
      ).length;
      await refreshWorkspace();
      if (nonCompliantCount > 0 || verifyCount > 0) {
        const parts: string[] = [];
        if (nonCompliantCount > 0) {
          parts.push(
            `${nonCompliantCount} ${t.workspace.tabCheck.aiStatusLabels.perlu_perhatian}`,
          );
        }
        if (verifyCount > 0) {
          parts.push(
            `${verifyCount} ${t.workspace.tabCheck.aiStatusLabels.perlu_verifikasi}`,
          );
        }
        setStatusBanner(
          `${t.workspace.tabCheck.aiRunCompleteIssuesPrefix} ${parts.join(" · ")}.`,
        );
      } else {
        setStatusBanner(t.workspace.tabCheck.aiRunCompleteClear);
      }
    } finally {
      setBusyAction(null);
    }
  }

  async function handleAutoFixChecklist(templateIds?: string[]) {
    if (!activeVersion) return;
    setErrorBanner(null);
    setStatusBanner(t.workspace.tabCheck.autoFixingBtn);
    setBusyAction(
      templateIds && templateIds.length === 1 ? "autofix_item" : "autofix_all",
    );

    try {
      const res = await fetch(`/api/cases/${data.caseItem.id}/check/autofix`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          draftVersionId: activeVersion.id,
          templateIds,
          recheckAfterFix: true,
          uiLanguage: locale,
        }),
      });
      const payload = await res.json();
      if (!res.ok) {
        setErrorBanner(payload.error || t.common.unknownError);
        setStatusBanner(null);
        return;
      }

      setCheckFilterFlaggedOnly(false);
      await refreshWorkspace();
      const codesText = Array.isArray(payload.addressedCodes)
        ? payload.addressedCodes.join(", ")
        : "";
      const warnSuffix = payload.recheckWarning
        ? ` (${payload.recheckWarning})`
        : "";
      setStatusBanner(
        `${t.workspace.tabCheck.autoFixDonePrefix} v${payload.version?.versionNumber ?? "?"}${codesText ? ` [${codesText}]` : ""}: ${payload.changeSummary || ""}${warnSuffix}`,
      );
    } catch {
      setErrorBanner(t.common.networkError);
      setStatusBanner(null);
    } finally {
      setBusyAction(null);
    }
  }

  async function handleToggleHumanCheck(
    templateId: string,
    nextChecked: boolean,
    humanNote: string,
  ) {
    if (!activeVersion) return;
    setErrorBanner(null);

    const res = await fetch(`/api/cases/${data.caseItem.id}/check`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        draftVersionId: activeVersion.id,
        templateId,
        humanChecked: nextChecked,
        humanNote,
      }),
    });

    if (!res.ok) {
      const payload = await res.json();
      setErrorBanner(payload.error || t.common.unknownError);
      return;
    }

    await refreshWorkspace();
  }

  async function handleSaveModalNote(event: FormEvent) {
    event.preventDefault();
    if (!activeNoteTemplate) return;
    const current = resultMap.get(activeNoteTemplate.id);
    await handleToggleHumanCheck(
      activeNoteTemplate.id,
      Boolean(current?.humanChecked),
      modalHumanNote,
    );
    setNoteDialogTemplateId(null);
  }

  async function handleMarkReady() {
    if (!activeVersion) return;
    setErrorBanner(null);
    setBusyAction("ready");

    try {
      const res = await fetch(`/api/cases/${data.caseItem.id}/ready`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ draftVersionId: activeVersion.id }),
      });
      const payload = await res.json();
      if (!res.ok) {
        setErrorBanner(payload.error || t.common.unknownError);
        return;
      }
      await refreshWorkspace();
      setStatusBanner(t.workspace.tabCheck.unlockedDesc);
    } finally {
      setBusyAction(null);
    }
  }

  async function handleCopyFinalDraft() {
    if (!activeVersion || !isChecklistComplete) return;
    await navigator.clipboard.writeText(activeVersion.content);
    setCopiedFinal(true);
    setTimeout(() => setCopiedFinal(false), 2500);
  }

  async function handleDeleteCurrentCase(event: FormEvent) {
    event.preventDefault();
    setErrorBanner(null);
    setBusyAction("delete_case");
    try {
      const res = await fetch(`/api/cases/${data.caseItem.id}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: deleteReason }),
      });
      const payload = await res.json();
      if (!res.ok) {
        setErrorBanner(payload.error || t.common.unknownError);
        return;
      }
      setDeleteDialogOpen(false);
      if (onCaseDeleted) {
        await onCaseDeleted();
      } else {
        router.push("/");
        router.refresh();
      }
    } catch {
      setErrorBanner(t.common.networkError);
    } finally {
      setBusyAction(null);
    }
  }

  async function handleAssignReviewer(nextReviewerId: string | null) {
    setErrorBanner(null);
    setBusyAction("assign_reviewer");
    try {
      const res = await fetch(`/api/cases/${data.caseItem.id}/review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "assign_reviewer",
          reviewerId: nextReviewerId || null,
        }),
      });
      const payload = await res.json();
      if (!res.ok) {
        setErrorBanner(payload.error || t.common.unknownError);
        return;
      }
      await refreshWorkspace();
      setStatusBanner(
        payload.assignedReviewer?.name
          ? `${t.workspace.tabReview.assigneeSavedPrefix} ${payload.assignedReviewer.name}`
          : t.workspace.tabReview.assigneeClearedMsg,
      );
    } catch {
      setErrorBanner(t.common.networkError);
    } finally {
      setBusyAction(null);
    }
  }

  async function handleSubmitForReview() {
    if (!activeVersion) return;
    setErrorBanner(null);
    setBusyAction("submit_review");
    try {
      const res = await fetch(`/api/cases/${data.caseItem.id}/review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "submit_for_review",
          draftVersionId: activeVersion.id,
          ...(assigneeSelection
            ? { assignedReviewerId: assigneeSelection }
            : {}),
        }),
      });
      const payload = await res.json();
      if (!res.ok) {
        setErrorBanner(payload.error || t.common.unknownError);
        return;
      }
      await refreshWorkspace();
      setStatusBanner(t.workspace.tabReview.submitForReviewBtn);
    } finally {
      setBusyAction(null);
    }
  }

  async function handleReviewDecision(
    decision: "approved" | "returned" | "commented",
  ) {
    if (!activeVersion) return;
    setErrorBanner(null);
    setBusyAction(`review_${decision}`);
    try {
      const res = await fetch(`/api/cases/${data.caseItem.id}/review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "decide",
          draftVersionId: activeVersion.id,
          decision,
          comment: reviewComment,
        }),
      });
      const payload = await res.json();
      if (!res.ok) {
        setErrorBanner(payload.error || t.common.unknownError);
        return;
      }
      setReviewComment("");
      setReviewDialogOpen(false);
      await refreshWorkspace();
      setStatusBanner(t.statuses.reviewAction[decision] ?? decision);
    } finally {
      setBusyAction(null);
    }
  }

  async function handleRecordPublication(event: FormEvent) {
    event.preventDefault();
    if (!activeVersion) return;
    setErrorBanner(null);
    setBusyAction("publish_log");
    try {
      const likesVal = Math.max(0, Number(pubLikes) || 0);
      const commentsVal = Math.max(0, Number(pubComments) || 0);
      const engagementVal = Math.max(
        0,
        Number(pubEngagement) || likesVal + commentsVal,
      );

      const res = await fetch(`/api/cases/${data.caseItem.id}/publications`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          draftVersionId: activeVersion.id,
          platform: pubPlatform,
          publishedUrl: pubUrl,
          reachCount: Number(pubReach) || 0,
          engagementCount: engagementVal,
          likesCount: likesVal,
          commentsCount: commentsVal,
          previewTitle: pubMetaPreview?.title ?? undefined,
          thumbnailUrl: pubMetaPreview?.thumbnailUrl ?? undefined,
          metadataStatus: pubMetaPreview?.status ?? undefined,
          metadataNote: pubMetaPreview?.note ?? undefined,
          notes: pubNotes,
        }),
      });
      const payload = await res.json();
      if (!res.ok) {
        setErrorBanner(payload.error || t.common.unknownError);
        return;
      }
      setPubUrl("");
      setPubReach("0");
      setPubEngagement("0");
      setPubLikes("0");
      setPubComments("0");
      setPubMetaPreview(null);
      lastInspectedUrlRef.current = "";
      setPubNotes("");
      setPublishDialogOpen(false);
      await refreshWorkspace();
      setStatusBanner(t.workspace.tabReview.submitPubBtn);
    } finally {
      setBusyAction(null);
    }
  }

  const caseStatusLabel =
    t.statuses.case[data.caseItem.status] ?? data.caseItem.status;

  const reviewCount = data.reviews?.length ?? 0;
  const pubCount = data.publications?.length ?? 0;

  const steps: Array<{
    id: TabStep;
    stepNum: string;
    label: string;
    hint: string;
    icon: typeof Search;
    done: boolean;
  }> = [
    {
      id: "analisis",
      stepNum: "01",
      label: t.workspace.step1,
      hint: data.analysis
        ? `${currentRiskMeta?.label ?? t.statuses.risk[data.analysis.riskLevel] ?? data.analysis.riskLevel}${
            data.analysis.isHumanCorrected
              ? ` · ${t.workspace.stageHints.correctedSuffix}`
              : ""
          }`
        : t.workspace.stageHints.awaitingAnalysis,
      icon: Search,
      done: Boolean(data.analysis),
    },
    {
      id: "draf",
      stepNum: "02",
      label: t.workspace.step2,
      hint:
        data.draftVersions.length > 0
          ? `${data.draftVersions.length} ${t.workspace.stageHints.draftsCountUnit}`
          : data.analysis
            ? t.workspace.stageHints.readyToDraft
            : t.workspace.stageHints.needAnalysisFirst,
      icon: FileEdit,
      done: data.draftVersions.length > 0,
    },
    {
      id: "cek",
      stepNum: "03",
      label: t.workspace.step3,
      hint:
        data.draftVersions.length === 0
          ? t.workspace.stageHints.needDraftFirst
          : `${humanCompletedCount}/${requiredTemplates.length} ${t.workspace.stageHints.checklistPassedUnit}`,
      icon: ClipboardCheck,
      done: isChecklistComplete,
    },
    {
      id: "tinjauan",
      stepNum: "04",
      label: t.workspace.step4,
      hint:
        pubCount > 0 || data.caseItem.status === "published"
          ? `${pubCount} ${t.workspace.stageHints.publishedLinksUnit}`
          : data.caseItem.status === "ready_to_publish"
            ? t.workspace.stageHints.readyToPublish
            : data.caseItem.status === "approved"
              ? t.workspace.stageHints.approvedByReviewer
              : data.caseItem.status === "returned"
                ? t.workspace.stageHints.returnedNeedRevision
                : data.caseItem.status === "in_review" || reviewCount > 0
                  ? t.workspace.stageHints.inReview
                  : t.workspace.stageHints.awaitingReviewOrPublish,
      icon: MessageSquare,
      done:
        data.caseItem.status === "published" ||
        data.caseItem.status === "ready_to_publish" ||
        data.caseItem.status === "approved" ||
        pubCount > 0,
    },
  ];

  const analisisEnabled = data.workflowConfigs?.analisis?.isEnabled ?? true;
  const drafEnabled = data.workflowConfigs?.draf?.isEnabled ?? true;
  const cekEnabled = data.workflowConfigs?.cek?.isEnabled ?? true;

  const nextActionGuide: {
    text: string;
    buttonLabel: string;
    onTrigger: () => void;
    disabled?: boolean;
  } | null = !data.analysis
    ? {
        text: analisisEnabled
          ? t.workspace.tabAnalysis.runAiHint
          : locale === "en"
            ? "Analysis prompting is currently disabled by Admin Model."
            : "Prompting Analisis saat ini dimatikan oleh Admin Model.",
        buttonLabel:
          busyAction === "analyze"
            ? t.workspace.tabAnalysis.runningAiBtn
            : t.workspace.tabAnalysis.runAiBtn,
        onTrigger: () => {
          setActiveStep("analisis");
          void handleRunAnalysis();
        },
        disabled: busyAction !== null || !analisisEnabled,
      }
    : data.draftVersions.length === 0
      ? {
          text: drafEnabled
            ? t.workspace.tabDraft.desc
            : locale === "en"
              ? "Draft prompting is currently disabled by Admin Model."
              : "Prompting Draf saat ini dimatikan oleh Admin Model.",
          buttonLabel: t.workspace.tabDraft.generateBtn,
          onTrigger: () => {
            setActiveStep("draf");
            setDraftConfigDialogOpen(true);
          },
          disabled: busyAction !== null || !drafEnabled,
        }
      : !isChecklistComplete
        ? {
            text: `${humanCompletedCount}/${requiredTemplates.length} ${t.workspace.tabCheck.progressLabel} — ${t.workspace.tabCheck.desc}`,
            buttonLabel: t.workspace.tabDraft.nextToCheckBtn,
            onTrigger: () => setActiveStep("cek"),
          }
        : !canExportFinal && pubCount === 0
          ? {
              text: t.workspace.tabReview.readyNeededNotice,
              buttonLabel:
                busyAction === "ready"
                  ? t.workspace.tabCheck.markingReadyBtn
                  : t.workspace.tabCheck.markReadyBtn,
              onTrigger: () => {
                setActiveStep("tinjauan");
                void handleMarkReady();
              },
              disabled: busyAction !== null,
            }
          : pubCount === 0
            ? {
                text: t.workspace.tabReview.unlockedNotice,
                buttonLabel: t.workspace.tabReview.logPublishBtn,
                onTrigger: () => {
                  setActiveStep("tinjauan");
                  setPublishDialogOpen(true);
                },
              }
            : null;

  return (
    <div className={embedded ? "space-y-5" : "space-y-6"}>
      {/* Header kasus + step switcher */}
      <div className="space-y-4">
        {embedded ? (
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-[var(--text-muted)]">
                {t.workspace.sourcePlatformPrefix}{" "}
                <strong className="font-medium text-[var(--text-primary)]">
                  {t.platforms[data.caseItem.sourcePlatform] ??
                    data.caseItem.sourcePlatform}
                </strong>
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <Badge
                  tone={
                    data.caseItem.status === "ready_to_publish" ||
                    data.caseItem.status === "published" ||
                    data.caseItem.status === "approved"
                      ? "positive"
                      : data.caseItem.status === "returned"
                        ? "danger"
                        : "accent"
                  }
                >
                  {caseStatusLabel}
                </Badge>
                <Badge
                  tone={isChecklistComplete ? "positive" : "neutral"}
                  className="font-mono-ui"
                >
                  {t.workspace.checklistBadge} {humanCompletedCount}/{requiredTemplates.length}
                </Badge>
                {data.caseItem.canDelete ? (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      setDeleteReason("");
                      setDeleteDialogOpen(true);
                    }}
                    className="hover:border-[var(--danger)] hover:text-[var(--danger)]"
                  >
                    <Trash2 size={13} strokeWidth={1.5} aria-hidden="true" />
                    <span>{locale === "en" ? "Archive" : "Hapus"}</span>
                  </Button>
                ) : null}
              </div>
            </div>
            {data.caseItem.createdByName || data.caseItem.updatedByName ? (
              <p className="text-[11px] text-[var(--text-muted)]">
                {locale === "en" ? "Created by" : "Dibuat oleh"}{" "}
                <span className="text-[var(--text-secondary)]">
                  {data.caseItem.createdByName || "Staf LSM"}
                </span>
                {data.caseItem.createdAt
                  ? ` (${formatWibDate(data.caseItem.createdAt, locale, { includeTime: true })})`
                  : ""}
                {" · "}
                {locale === "en" ? "Updated by" : "Diperbarui oleh"}{" "}
                <span className="text-[var(--text-secondary)]">
                  {data.caseItem.updatedByName || "Staf LSM"}
                </span>
                {data.caseItem.updatedAt
                  ? ` (${formatWibDate(data.caseItem.updatedAt, locale, { includeTime: true })})`
                  : ""}
              </p>
            ) : null}
          </div>
        ) : (
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex flex-wrap items-center gap-2.5">
                <Link
                  href="/"
                  className="inline-flex min-h-8 items-center gap-1.5 rounded-[7px] border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2.5 text-xs font-medium text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                >
                  <ArrowLeft size={13} strokeWidth={1.5} aria-hidden="true" />
                  <span>{t.workspace.backToInbox}</span>
                </Link>
                <span className="text-xs text-[var(--text-muted)]">
                  {t.workspace.sourcePlatformPrefix}{" "}
                  <strong className="font-medium text-[var(--text-secondary)]">
                    {t.platforms[data.caseItem.sourcePlatform] ??
                      data.caseItem.sourcePlatform}
                  </strong>
                </span>
              </div>
              <h1 className="text-2xl font-medium tracking-tight text-[var(--text-primary)] sm:text-[28px]">
                {data.caseItem.title}
              </h1>
              {data.caseItem.createdByName || data.caseItem.updatedByName ? (
                <p className="text-xs text-[var(--text-muted)]">
                  {locale === "en" ? "Created by" : "Dibuat oleh"}{" "}
                  <span className="text-[var(--text-secondary)]">
                    {data.caseItem.createdByName || "Staf LSM"}
                  </span>
                  {data.caseItem.createdAt
                    ? ` (${formatWibDate(data.caseItem.createdAt, locale, { includeTime: true })})`
                    : ""}
                  {" · "}
                  {locale === "en" ? "Updated by" : "Diperbarui oleh"}{" "}
                  <span className="text-[var(--text-secondary)]">
                    {data.caseItem.updatedByName || "Staf LSM"}
                  </span>
                  {data.caseItem.updatedAt
                    ? ` (${formatWibDate(data.caseItem.updatedAt, locale, { includeTime: true })})`
                    : ""}
                </p>
              ) : null}
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <Badge
                tone={
                  data.caseItem.status === "ready_to_publish" ||
                  data.caseItem.status === "published" ||
                  data.caseItem.status === "approved"
                    ? "positive"
                    : data.caseItem.status === "returned"
                      ? "danger"
                      : "accent"
                }
              >
                {caseStatusLabel}
              </Badge>
              <Badge
                tone={isChecklistComplete ? "positive" : "neutral"}
                className="font-mono-ui"
              >
                {t.workspace.checklistBadge} {humanCompletedCount}/{requiredTemplates.length}
              </Badge>
              {data.caseItem.canDelete ? (
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    setDeleteReason("");
                    setDeleteDialogOpen(true);
                  }}
                  className="hover:border-[var(--danger)] hover:text-[var(--danger)]"
                >
                  <Trash2 size={13} strokeWidth={1.5} aria-hidden="true" />
                  <span>{locale === "en" ? "Archive" : "Hapus"}</span>
                </Button>
              ) : null}
            </div>
          </div>
        )}

        <nav aria-label={t.workspace.tabAnalysis.heading}>
          <ol className="flex overflow-x-auto gap-2 pb-1 sm:grid sm:grid-cols-4 sm:overflow-visible sm:pb-0">
            {steps.map((step) => {
              const Icon = step.icon;
              const isActive = activeStep === step.id;
              return (
                <li key={step.id} className="min-w-[175px] shrink-0 sm:min-w-0">
                  <button
                    type="button"
                    onClick={() => setActiveStep(step.id)}
                    aria-current={isActive ? "step" : undefined}
                    className={cn(
                      "flex h-full w-full flex-col justify-between gap-2 rounded-[12px] border p-3 text-left transition-[color,background-color,border-color] duration-150 ease-[var(--ease-ui)] cursor-pointer",
                      isActive
                        ? "border-[var(--accent)] bg-[var(--bg-card)] shadow-[var(--shadow-subtle)]"
                        : step.done
                          ? "border-[var(--border-hairline)] bg-[var(--bg-card)] hover:border-[var(--border-strong)]"
                          : "border-[var(--border-hairline)] bg-[var(--bg-page)]/70 hover:border-[var(--border-strong)] hover:bg-[var(--bg-card)]",
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={cn(
                          "inline-flex h-6 min-w-6 items-center justify-center rounded-[6px] px-1.5 font-mono-ui text-[11px] font-medium",
                          step.done
                            ? "bg-[var(--positive-tint)] text-[var(--positive)]"
                            : isActive
                              ? "bg-[var(--accent)] text-[var(--accent-fg)]"
                              : "bg-[var(--bg-raised)] text-[var(--text-muted)]",
                        )}
                      >
                        {step.done ? (
                          <Check size={12} strokeWidth={2} aria-hidden="true" />
                        ) : (
                          step.stepNum
                        )}
                      </span>
                      <Icon
                        size={15}
                        strokeWidth={1.5}
                        className={
                          isActive
                            ? "text-[var(--accent)]"
                            : step.done
                              ? "text-[var(--positive)]"
                              : "text-[var(--text-muted)]"
                        }
                        aria-hidden="true"
                      />
                    </div>
                    <div>
                      <p
                        className={cn(
                          "text-sm font-medium",
                          isActive
                            ? "text-[var(--text-primary)]"
                            : "text-[var(--text-secondary)]",
                        )}
                      >
                        {step.label.replace(/^\d+\.\s*/, "")}
                      </p>
                      <p className="mt-0.5 truncate text-xs text-[var(--text-muted)]">
                        {step.hint}
                      </p>
                    </div>
                  </button>
                </li>
              );
            })}
          </ol>
        </nav>

        {nextActionGuide ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-card)] px-4 py-2.5">
            <div className="min-w-0 flex-1 text-xs">
              <span className="font-medium text-[var(--accent)]">
                {t.workspace.nextActionLabel}:
              </span>{" "}
              <span className="text-[var(--text-secondary)]">
                {nextActionGuide.text}
              </span>
            </div>
            <Button
              size="sm"
              variant="secondary"
              disabled={nextActionGuide.disabled}
              onClick={nextActionGuide.onTrigger}
            >
              <span>{nextActionGuide.buttonLabel}</span>
              <ArrowRight size={13} strokeWidth={1.5} aria-hidden="true" />
            </Button>
          </div>
        ) : null}
      </div>

      {/* Live region banners */}
      {errorBanner ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-[10px] border border-[var(--danger)] bg-[var(--danger-tint)] px-4 py-3 text-sm text-[var(--danger)]"
        >
          <AlertTriangle size={18} strokeWidth={1.5} className="mt-0.5 shrink-0" aria-hidden="true" />
          <span>{errorBanner}</span>
        </div>
      ) : null}

      {statusBanner ? (
        <div
          role="status"
          aria-live="polite"
          className="flex flex-wrap items-center justify-between gap-2.5 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-raised)] px-4 py-3 text-sm text-[var(--text-primary)]"
        >
          <div className="flex items-center gap-2.5">
            {busyAction ? (
              <Loader2 size={16} strokeWidth={1.5} className="animate-spin shrink-0 text-[var(--accent)]" aria-hidden="true" />
            ) : (
              <CheckCircle2 size={16} strokeWidth={1.5} className="shrink-0 text-[var(--positive)]" aria-hidden="true" />
            )}
            <span>{statusBanner}</span>
          </div>
          {busyAction ? (
            <span className="font-mono-ui text-xs text-[var(--text-muted)]">
              {t.workspace.tabDraft.elapsedSeconds}: {elapsedSeconds}s
            </span>
          ) : null}
        </div>
      ) : null}

      <PrivacyNotice
        removedCount={data.caseItem.redactionSummary?.removedCount}
        categories={data.caseItem.redactionSummary?.categories}
      />

      {/* TAB 1: ANALISIS */}
      {activeStep === "analisis" ? (
        <div className="grid items-start gap-6 xl:grid-cols-12">
          <Card className="xl:col-span-5">
            <CardHeader className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-medium text-[var(--text-primary)]">
                  {t.workspace.tabAnalysis.rawTextTitle}
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  {t.workspace.tabAnalysis.untrustedNote}
                </p>
              </div>
              <Button
                onClick={handleRunAnalysis}
                disabled={busyAction !== null || !analisisEnabled}
                title={
                  !analisisEnabled
                    ? locale === "en"
                      ? "Disabled in Admin Model"
                      : "Dimatikan di Admin Model"
                    : undefined
                }
              >
                {busyAction === "analyze" ? (
                  <Loader2 size={15} strokeWidth={1.5} className="animate-spin" aria-hidden="true" />
                ) : (
                  <Search size={15} strokeWidth={1.5} aria-hidden="true" />
                )}
                <span>
                  {busyAction === "analyze"
                    ? `${t.workspace.tabAnalysis.runningAiBtn} (${elapsedSeconds}s)`
                    : data.analysis
                      ? t.workspace.tabAnalysis.rerunAiBtn
                      : t.workspace.tabAnalysis.runAiBtn}
                </span>
              </Button>
            </CardHeader>
            <CardContent>
              <blockquote className="rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-page)] p-4 text-sm leading-6 text-[var(--text-secondary)]">
                {data.caseItem.redactedText}
              </blockquote>
            </CardContent>
          </Card>

          <div className="xl:col-span-7">
            {data.analysis ? (
              <Card>
                <CardHeader className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-lg font-medium text-[var(--text-primary)]">
                      {t.workspace.tabAnalysis.classificationTitle}
                    </h2>
                    {data.analysis.isHumanCorrected ? (
                      <Badge tone="accent">
                        {t.workspace.tabAnalysis.humanCorrectedBadge}
                      </Badge>
                    ) : null}
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setAnalysisDialogOpen(true)}
                  >
                    <Pencil size={14} strokeWidth={1.5} aria-hidden="true" />
                    <span>{t.workspace.tabAnalysis.editBtn}</span>
                  </Button>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div className="rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-page)] p-3.5">
                      <p className="text-xs text-[var(--text-muted)]">
                        {t.workspace.tabAnalysis.riskLevel}
                      </p>
                      <div className="mt-1.5">
                        <Badge
                          tone={
                            currentRiskMeta?.tone ??
                            RISK_TONE[data.analysis.riskLevel] ??
                            "neutral"
                          }
                        >
                          {currentRiskMeta?.label ??
                            t.statuses.risk[data.analysis.riskLevel] ??
                            data.analysis.riskLevel}
                        </Badge>
                      </div>
                      {currentRiskMeta?.criteria ? (
                        <p className="mt-1.5 text-[11px] leading-relaxed text-[var(--text-muted)]">
                          {currentRiskMeta.criteria}
                        </p>
                      ) : null}
                    </div>
                    <div className="rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-page)] p-3.5">
                      <p className="text-xs text-[var(--text-muted)]">
                        {t.workspace.tabAnalysis.nveLabel}
                      </p>
                      <div className="mt-1.5">
                        <Badge tone={data.analysis.nveIndication ? "danger" : "positive"}>
                          {data.analysis.nveIndication
                            ? t.workspace.tabAnalysis.nveDetected
                            : t.workspace.tabAnalysis.nveClear}
                        </Badge>
                      </div>
                    </div>
                    <div className="rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-page)] p-3.5">
                      <p className="text-xs text-[var(--text-muted)]">
                        {t.workspace.tabAnalysis.responseRec}
                      </p>
                      <div className="mt-1.5">
                        <Badge tone={currentRespondMeta?.tone ?? "accent"}>
                          {currentRespondMeta?.label ??
                            t.statuses.recommendation[data.analysis.shouldRespond] ??
                            data.analysis.shouldRespond}
                        </Badge>
                      </div>
                      {currentRespondMeta?.criteria ? (
                        <p className="mt-1.5 text-[11px] leading-relaxed text-[var(--text-muted)]">
                          {currentRespondMeta.criteria}
                        </p>
                      ) : null}
                    </div>
                  </div>

                  <dl
                    aria-label={t.workspace.tabAnalysis.classificationTitle}
                    className="divide-y divide-[var(--border-hairline)] rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-page)]"
                  >
                    <div className="grid gap-1 px-4 py-3 sm:grid-cols-[175px_1fr] sm:gap-4">
                      <dt className="text-xs font-medium text-[var(--text-muted)]">
                        {t.workspace.tabAnalysis.narrativeType}
                      </dt>
                      <dd className="text-sm text-[var(--text-primary)]">
                        {data.analysis.narrativeType}
                      </dd>
                    </div>
                    <div className="grid gap-1 px-4 py-3 sm:grid-cols-[175px_1fr] sm:gap-4">
                      <dt className="text-xs font-medium text-[var(--text-muted)]">
                        {t.workspace.tabAnalysis.targetGroup}
                      </dt>
                      <dd className="text-sm text-[var(--text-primary)]">
                        {data.analysis.targetGroups.join(", ")}
                      </dd>
                    </div>
                    <div className="grid gap-1 px-4 py-3 sm:grid-cols-[175px_1fr] sm:gap-4">
                      <dt className="text-xs font-medium text-[var(--text-muted)]">
                        {t.workspace.tabAnalysis.manipulationTech}
                      </dt>
                      <dd className="text-sm text-[var(--text-primary)]">
                        {data.analysis.manipulationTechniques.join(", ")}
                      </dd>
                    </div>
                    <div className="grid gap-1 px-4 py-3 sm:grid-cols-[175px_1fr] sm:gap-4">
                      <dt className="text-xs font-medium text-[var(--text-muted)]">
                        {t.workspace.tabAnalysis.nveNotesLabel}
                      </dt>
                      <dd className="text-sm text-[var(--text-secondary)]">
                        {data.analysis.nveNotes || t.common.none}
                      </dd>
                    </div>
                    <div className="grid gap-1 px-4 py-3 sm:grid-cols-[175px_1fr] sm:gap-4">
                      <dt className="text-xs font-medium text-[var(--text-muted)]">
                        {t.workspace.tabAnalysis.aiReason}
                      </dt>
                      <dd className="text-sm leading-6 text-[var(--text-primary)]">
                        {data.analysis.recommendationReason}
                      </dd>
                    </div>
                  </dl>

                  <div className="flex justify-end">
                    <Button onClick={() => setActiveStep("draf")}>
                      {t.workspace.tabAnalysis.nextToDraftBtn}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ) : (
              <Card>
                <CardContent className="space-y-2 py-10">
                  <h2 className="text-base font-medium text-[var(--text-primary)]">
                    {t.workspace.tabAnalysis.noAnalysisYet}
                  </h2>
                  <p className="max-w-xl text-sm leading-6 text-[var(--text-secondary)]">
                    {t.workspace.tabAnalysis.runAiHint}
                  </p>
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      ) : null}

      {/* TAB 2: DRAF */}
      {activeStep === "draf" ? (
        <div className="space-y-6">
          <Card>
            <CardHeader className="flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-1">
                <h2 className="text-lg font-medium text-[var(--text-primary)]">
                  {t.workspace.tabDraft.heading}
                </h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  {t.workspace.tabDraft.desc}
                </p>
              </div>
              <Button
                disabled={!data.analysis || busyAction !== null || !drafEnabled}
                title={
                  !drafEnabled
                    ? locale === "en"
                      ? "Disabled in Admin Model"
                      : "Dimatikan di Admin Model"
                    : undefined
                }
                onClick={() => setDraftConfigDialogOpen(true)}
              >
                {busyAction === "draft" ? (
                  <Loader2 size={15} strokeWidth={1.5} className="animate-spin" aria-hidden="true" />
                ) : (
                  <Plus size={15} strokeWidth={1.5} aria-hidden="true" />
                )}
                <span>
                  {busyAction === "draft"
                    ? `${t.workspace.tabDraft.generatingBtn} (${elapsedSeconds}s)`
                    : t.workspace.tabDraft.generateBtn}
                </span>
              </Button>
            </CardHeader>
            {busyAction === "draft" ? (
              <div
                role="status"
                aria-live="polite"
                className="mx-6 mb-4 rounded-[10px] border border-[var(--accent)] bg-[var(--accent-tint)] px-4 py-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 text-sm font-medium text-[var(--text-primary)]">
                    <Loader2 size={16} strokeWidth={1.75} className="animate-spin shrink-0 text-[var(--accent)]" aria-hidden="true" />
                    <span>{t.workspace.tabDraft.generatingBannerTitle}</span>
                  </div>
                  <Badge tone="accent" className="font-mono-ui">
                    {elapsedSeconds}s
                  </Badge>
                </div>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                  {t.workspace.tabDraft.generatingBannerDesc}
                </p>
                <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-raised)]">
                  <div className="h-full w-1/3 animate-[progress-slide_1.4s_ease-in-out_infinite] rounded-full bg-[var(--accent)]" />
                </div>
              </div>
            ) : null}
            <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="flex flex-col justify-between gap-2 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-page)] px-3.5 py-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[var(--text-muted)]">{t.nav.pustaka}</span>
                  <Link href="/pustaka" className="text-[var(--accent)] hover:underline">
                    {t.workspace.tabDraft.manageDocsLink}
                  </Link>
                </div>
                <p className="inline-flex items-center gap-1.5 font-medium text-[var(--text-primary)]">
                  <BookOpen size={13} strokeWidth={1.5} className="shrink-0" aria-hidden="true" />
                  <span className="font-mono-ui">
                    {data.validatedContextDocs?.length ?? 0} {t.workspace.tabDraft.docsCountUnit}
                  </span>
                </p>
              </div>
              <div className="flex flex-col justify-between gap-2 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-page)] px-3.5 py-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[var(--text-muted)]">{t.nav.styleGuide}</span>
                  <Link href="/gaya" className="shrink-0 text-[var(--accent)] hover:underline">
                    {t.workspace.tabDraft.viewStyleLink}
                  </Link>
                </div>
                <p className="inline-flex min-w-0 items-center gap-1.5 font-medium text-[var(--text-primary)]">
                  <PenTool size={13} strokeWidth={1.5} className="shrink-0" aria-hidden="true" />
                  <span className="line-clamp-2 leading-4">
                    {data.styleGuide?.name ?? t.nav.styleGuide}
                  </span>
                </p>
              </div>
              <div className="flex flex-col justify-between gap-2 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-page)] px-3.5 py-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[var(--text-muted)]">
                    {t.workspace.tabDraft.platformFormatLabel}
                  </span>
                  <Badge tone={data.draft ? "positive" : data.analysis ? "accent" : "neutral"} className="text-[10px]">
                    {data.draft
                      ? locale === "en"
                        ? "Saved"
                        : "Tersimpan"
                      : data.analysis
                        ? locale === "en"
                          ? "From analysis"
                          : "Saran analisis"
                        : locale === "en"
                          ? "Pending"
                          : "Menunggu"}
                  </Badge>
                </div>
                <p className="font-medium text-[var(--text-primary)]">
                  {data.draft
                    ? `${t.platforms[data.draft.platform] ?? data.draft.platform} · ${t.formats[data.draft.format] ?? data.draft.format}`
                    : data.analysis
                      ? `${t.platforms[platform] ?? platform} · ${t.formats[format] ?? format}`
                      : locale === "en"
                        ? `Source: ${t.platforms[data.caseItem.sourcePlatform] ?? data.caseItem.sourcePlatform}`
                        : `Sumber: ${t.platforms[data.caseItem.sourcePlatform] ?? data.caseItem.sourcePlatform}`}
                </p>
              </div>
              <div className="flex flex-col justify-between gap-2 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-page)] px-3.5 py-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[var(--text-muted)]">
                    {t.workspace.tabDraft.audienceToneLabel}
                  </span>
                  <Badge tone={data.draft ? "positive" : data.analysis ? "accent" : "neutral"} className="text-[10px]">
                    {data.draft
                      ? locale === "en"
                        ? "Saved"
                        : "Tersimpan"
                      : data.analysis
                        ? locale === "en"
                          ? "From analysis"
                          : "Saran analisis"
                        : locale === "en"
                          ? "Pending"
                          : "Menunggu"}
                  </Badge>
                </div>
                <p
                  className="line-clamp-2 font-medium leading-4 text-[var(--text-primary)]"
                  title={
                    data.draft
                      ? `${data.draft.targetAudience} (${data.draft.tone})`
                      : `${targetAudience} (${tone})`
                  }
                >
                  {data.draft
                    ? `${data.draft.targetAudience} (${data.draft.tone})`
                    : data.analysis
                      ? `${targetAudience} · ${tone}`
                      : locale === "en"
                        ? "Run analysis to auto-suggest audience & tone."
                        : "Jalankan analisis untuk saran audiens & nada otomatis."}
                </p>
              </div>
            </CardContent>
          </Card>

          {data.draftVersions.length > 0 ? (
            <>
              {/* Tabel versi & opsi draf */}
              <Card className="overflow-hidden">
                <CardHeader className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-base font-medium text-[var(--text-primary)]">
                    {t.workspace.tabDraft.versionsHeading} ({data.draftVersions.length})
                  </h2>
                  <div className="flex flex-wrap items-center gap-2">
                    {data.draftVersions.length > 1 ? (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          const other =
                            data.draftVersions.find((v) => v.id !== activeVersion?.id) ??
                            data.draftVersions[0];
                          setCompareVersionId(other.id);
                          setCompareDialogOpen(true);
                        }}
                      >
                        <GitCompare size={14} strokeWidth={1.5} aria-hidden="true" />
                        <span>{t.workspace.tabDraft.compareBtn}</span>
                      </Button>
                    ) : null}
                    {activeVersion ? (
                      <Button
                        size="sm"
                        onClick={() => {
                          setEditorContent(activeVersion.content);
                          setEditorLabel("");
                          setEditVersionDialogOpen(true);
                        }}
                      >
                        <Pencil size={14} strokeWidth={1.5} aria-hidden="true" />
                        <span>{t.workspace.tabDraft.editDraftBtn}</span>
                      </Button>
                    ) : null}
                  </div>
                </CardHeader>
                <div
                  tabIndex={0}
                  role="region"
                  aria-label={t.workspace.tabDraft.versionsHeading}
                  className="data-table-wrapper"
                >
                  <table className="data-table data-table-responsive">
                    <thead>
                      <tr>
                        <th scope="col" className="w-20">
                          {t.workspace.tabDraft.versionPrefix}
                        </th>
                        <th scope="col">{t.workspace.tabDraft.summaryCol}</th>
                        <th scope="col">{t.workspace.tabDraft.originCol}</th>
                        <th scope="col" className="text-right">
                          {t.workspace.tabDraft.refsCol}
                        </th>
                        <th scope="col" className="text-right">
                          {t.workspace.tabDraft.unverifiedCol}
                        </th>
                        <th scope="col" className="text-right">
                          {t.common.action}
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.draftVersions.map((ver) => {
                        const isSelected = activeVersion?.id === ver.id;
                        return (
                          <tr
                            key={ver.id}
                            className={isSelected ? "bg-[var(--accent-tint)]" : undefined}
                          >
                            <th
                              scope="row"
                              data-label={t.workspace.tabDraft.versionPrefix}
                              className="whitespace-nowrap font-mono-ui font-medium text-[var(--text-primary)]"
                            >
                              v{ver.versionNumber}
                            </th>
                            <td data-label={t.workspace.tabDraft.summaryCol}>
                              <p className="font-medium text-[var(--text-primary)]">
                                {ver.optionLabel}
                              </p>
                              <p className="mt-1 line-clamp-2 text-xs leading-5 text-[var(--text-secondary)]">
                                {ver.content}
                              </p>
                            </td>
                            <td
                              data-label={t.workspace.tabDraft.originCol}
                              className="whitespace-nowrap"
                            >
                              <Badge tone={ver.origin === "human_edit" ? "accent" : "neutral"}>
                                {ver.origin === "human_edit"
                                  ? t.workspace.tabDraft.originHuman
                                  : t.workspace.tabDraft.originAi}
                              </Badge>
                            </td>
                            <td
                              data-label={t.workspace.tabDraft.refsCol}
                              className="whitespace-nowrap text-right font-mono-ui text-xs"
                            >
                              {ver.citations.length}
                            </td>
                            <td
                              data-label={t.workspace.tabDraft.unverifiedCol}
                              className="whitespace-nowrap text-right font-mono-ui text-xs"
                            >
                              {ver.unverifiedClaims.length > 0 ? (
                                <span className="text-[var(--warning)]">
                                  {ver.unverifiedClaims.length} {t.workspace.tabDraft.claimsUnit}
                                </span>
                              ) : (
                                <span className="text-[var(--text-muted)]">0</span>
                              )}
                            </td>
                            <td
                              data-label={t.common.action}
                              className="whitespace-nowrap text-right"
                            >
                              <div className="inline-flex items-center gap-2">
                                {isSelected ? (
                                  <Badge tone="positive">
                                    {t.workspace.tabDraft.selectedBadge}
                                  </Badge>
                                ) : (
                                  <Button
                                    size="sm"
                                    variant="secondary"
                                    onClick={() => handleSelectVersion(ver.id)}
                                  >
                                    {t.workspace.tabDraft.selectDraftBtn}
                                  </Button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </Card>

              {/* Pratinjau draf aktif & rujukan */}
              {activeVersion ? (
                <Card>
                  <CardHeader className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-base font-medium text-[var(--text-primary)]">
                      v{activeVersion.versionNumber} · {activeVersion.optionLabel}
                    </h2>
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          setEditorContent(activeVersion.content);
                          setEditorLabel("");
                          setEditVersionDialogOpen(true);
                        }}
                      >
                        <Pencil size={14} strokeWidth={1.5} aria-hidden="true" />
                        <span>{t.workspace.tabDraft.editDraftBtn}</span>
                      </Button>
                      <Button size="sm" onClick={() => setActiveStep("cek")}>
                        {t.workspace.tabDraft.nextToCheckBtn}
                      </Button>
                    </div>
                  </CardHeader>
                  <CardContent className="grid gap-5 xl:grid-cols-12">
                    <div className="rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-page)] p-4 text-sm leading-6 whitespace-pre-wrap text-[var(--text-primary)] xl:col-span-8">
                      {activeVersion.content}
                    </div>
                    <div className="space-y-2 text-xs xl:col-span-4">
                      <p className="font-medium text-[var(--text-primary)]">
                        {t.workspace.tabDraft.refsTitle} ({activeVersion.citations.length})
                      </p>
                      {activeVersion.citations.length === 0 ? (
                        <p className="text-[var(--text-muted)]">
                          {t.workspace.tabDraft.noRefsUsed}
                        </p>
                      ) : (
                        <ul className="space-y-2">
                          {activeVersion.citations.map((cit, idx) => (
                            <li
                              key={idx}
                              className="rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-page)] p-3"
                            >
                              <p className="font-medium text-[var(--text-primary)]">
                                {cit.title}
                              </p>
                              <p className="text-[var(--text-secondary)]">{cit.source}</p>
                              {cit.excerpt ? (
                                <p className="mt-1 text-[var(--text-muted)]">
                                  {cit.excerpt}
                                </p>
                              ) : null}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </CardContent>
                </Card>
              ) : null}
            </>
          ) : !data.analysis ? (
            <Card>
              <CardContent className="py-8 text-sm text-[var(--text-secondary)]">
                {t.workspace.tabDraft.needAnalysisHint}
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardContent className="py-8 text-sm text-[var(--text-secondary)]">
                {t.workspace.tabDraft.noDraftsYet}
              </CardContent>
            </Card>
          )}
        </div>
      ) : null}

      {/* TAB 3: CEK CHECKLIST */}
      {activeStep === "cek" ? (
        <div className="grid items-start gap-6 xl:grid-cols-12">
          <Card className="overflow-hidden xl:col-span-8">
            <CardHeader className="flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-1">
                <h2 className="text-lg font-medium text-[var(--text-primary)]">
                  {t.workspace.tabCheck.heading}
                </h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  {t.workspace.tabCheck.desc}
                </p>
              </div>
              <Button
                variant="secondary"
                onClick={handleRunAiCheck}
                disabled={!activeVersion || busyAction !== null || !cekEnabled}
                title={
                  !cekEnabled
                    ? locale === "en"
                      ? "Disabled in Admin Model"
                      : "Dimatikan di Admin Model"
                    : undefined
                }
              >
                {busyAction === "check_ai" ? (
                  <Loader2 size={15} strokeWidth={1.5} className="animate-spin" aria-hidden="true" />
                ) : (
                  <ShieldCheck size={15} strokeWidth={1.5} aria-hidden="true" />
                )}
                <span>
                  {busyAction === "check_ai"
                    ? `${t.workspace.tabCheck.runningAiCheckBtn} (${elapsedSeconds}s)`
                    : t.workspace.tabCheck.runAiCheckBtn}
                </span>
              </Button>
            </CardHeader>

            {!activeVersion ? (
              <CardContent className="text-sm text-[var(--warning)]">
                {t.workspace.tabCheck.needDraftAlert}
              </CardContent>
            ) : (
              <>
                {checkAiSummary.totalWithNote > 0 ? (
                  <div
                    className={cn(
                      "flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-hairline)] px-4 py-3 text-xs sm:px-5",
                      checkAiSummary.nonCompliantCount > 0
                        ? "bg-[var(--danger-tint)]/30"
                        : checkAiSummary.needsVerificationCount > 0
                          ? "bg-[var(--warning-tint)]/25"
                          : "bg-[var(--positive-tint)]/20",
                    )}
                  >
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        {checkAiSummary.nonCompliantCount > 0 ? (
                          <Badge tone="danger">
                            <AlertTriangle size={12} strokeWidth={1.75} aria-hidden="true" />
                            <span>
                              {checkAiSummary.nonCompliantCount}{" "}
                              {t.workspace.tabCheck.aiStatusLabels.perlu_perhatian}
                            </span>
                          </Badge>
                        ) : null}
                        {checkAiSummary.needsVerificationCount > 0 ? (
                          <Badge tone="warning">
                            <AlertTriangle size={12} strokeWidth={1.75} aria-hidden="true" />
                            <span>
                              {checkAiSummary.needsVerificationCount}{" "}
                              {t.workspace.tabCheck.aiStatusLabels.perlu_verifikasi}
                            </span>
                          </Badge>
                        ) : null}
                        {checkAiSummary.compliantCount > 0 ? (
                          <Badge tone="positive">
                            <CheckCircle2 size={12} strokeWidth={1.75} aria-hidden="true" />
                            <span>
                              {checkAiSummary.compliantCount}{" "}
                              {t.workspace.tabCheck.aiStatusLabels.lulus_saran}
                            </span>
                          </Badge>
                        ) : null}
                      </div>
                      <p className="text-[var(--text-secondary)]">
                        {checkAiSummary.flaggedCount > 0
                          ? t.workspace.tabCheck.aiFlagSummaryIssues
                          : t.workspace.tabCheck.aiFlagSummaryClear}
                      </p>
                    </div>
                    {checkAiSummary.flaggedCount > 0 ? (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Button
                          size="sm"
                          variant="primary"
                          disabled={
                            !activeVersion || busyAction !== null || !drafEnabled
                          }
                          title={
                            !drafEnabled
                              ? locale === "en"
                                ? "Draft model disabled in Admin Model"
                                : "Model Draf dinonaktifkan di Admin Model"
                              : undefined
                          }
                          onClick={() => void handleAutoFixChecklist()}
                        >
                          {busyAction?.startsWith("autofix_") ? (
                            <Loader2
                              size={13}
                              strokeWidth={1.5}
                              className="animate-spin"
                              aria-hidden="true"
                            />
                          ) : (
                            <Wand2 size={13} strokeWidth={1.5} aria-hidden="true" />
                          )}
                          <span>
                            {busyAction?.startsWith("autofix_")
                              ? `${t.workspace.tabCheck.autoFixingBtn} (${elapsedSeconds}s)`
                              : `${t.workspace.tabCheck.autoFixAllBtn} (${checkAiSummary.flaggedCount})`}
                          </span>
                        </Button>
                        <button
                          type="button"
                          onClick={() => setCheckFilterFlaggedOnly(false)}
                          className={cn(
                            "min-h-8 rounded-[6px] border px-2.5 text-xs font-medium cursor-pointer",
                            !checkFilterFlaggedOnly
                              ? "border-[var(--accent)] bg-[var(--accent-tint)] text-[var(--accent)]"
                              : "border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]",
                          )}
                        >
                          {t.workspace.tabCheck.aiFlagFilterAll} ({data.checklistTemplates.length})
                        </button>
                        <button
                          type="button"
                          onClick={() => setCheckFilterFlaggedOnly(true)}
                          className={cn(
                            "min-h-8 rounded-[6px] border px-2.5 text-xs font-medium cursor-pointer",
                            checkFilterFlaggedOnly
                              ? "border-[var(--danger)] bg-[var(--danger-tint)] text-[var(--danger)]"
                              : "border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]",
                          )}
                        >
                          {t.workspace.tabCheck.aiFlagFilterIssues} ({checkAiSummary.flaggedCount})
                        </button>
                      </div>
                    ) : null}
                  </div>
                ) : null}
                <div
                  tabIndex={0}
                  role="region"
                  aria-label={t.workspace.tabCheck.heading}
                  className="data-table-wrapper"
                >
                  <table className="data-table data-table-responsive">
                    <thead>
                      <tr>
                        <th scope="col" className="w-16">
                          {t.workspace.tabCheck.passBtn}
                        </th>
                        <th scope="col" className="w-28">
                          {t.workspace.tabCheck.tableCols.code}
                        </th>
                        <th scope="col">{t.workspace.tabCheck.tableCols.item}</th>
                        <th scope="col">{t.workspace.tabCheck.tableCols.humanDecision}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {visibleChecklistTemplates.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="py-8 text-center text-sm text-[var(--text-muted)]">
                            {t.workspace.tabCheck.aiFlagFilteredEmpty}
                          </td>
                        </tr>
                      ) : (
                        visibleChecklistTemplates.map((tmpl) => {
                          const res = resultMap.get(tmpl.id);
                          const checked = Boolean(res?.humanChecked);
                          const seedBaseline =
                            UI_COPY.id.workspace.tabCheck.checklistByCode[tmpl.code];
                          const useEnTranslation =
                            locale === "en" &&
                            Boolean(seedBaseline) &&
                            tmpl.title.trim() === seedBaseline.title.trim() &&
                            tmpl.description.trim() ===
                              seedBaseline.description.trim();
                          const localizedItem = useEnTranslation
                            ? t.workspace.tabCheck.checklistByCode[tmpl.code]
                            : null;
                          const catLabels: Record<string, string> = {
                            akurasi: locale === "en" ? "Accuracy" : "Akurasi",
                            etika: locale === "en" ? "Ethics" : "Etika",
                            gedsi: "GEDSI",
                            privasi: locale === "en" ? "Privacy" : "Privasi",
                          };
                          const hasAiNote = Boolean(res?.aiNote?.trim());
                          const hintMeta =
                            hasAiNote && res ? AI_HINT_STYLE[res.aiStatusHint] : null;
                          const hintLabel =
                            hasAiNote && res
                              ? t.workspace.tabCheck.aiStatusLabels[res.aiStatusHint]
                              : "";
                          return (
                            <tr key={tmpl.id} className={hintMeta?.rowClass}>
                              <td
                                data-label={t.workspace.tabCheck.passBtn}
                                className={cn("whitespace-nowrap", hintMeta?.edgeClass)}
                              >
                                <label
                                  htmlFor={`chk-${tmpl.id}`}
                                  className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-[8px] hover:bg-[var(--bg-raised)] cursor-pointer"
                                >
                                  <input
                                    id={`chk-${tmpl.id}`}
                                    type="checkbox"
                                    aria-label={`${t.workspace.tabCheck.passCheckboxAria} (${tmpl.code})`}
                                    checked={checked}
                                    onChange={(e) =>
                                      handleToggleHumanCheck(
                                        tmpl.id,
                                        e.target.checked,
                                        res?.humanNote ?? "",
                                      )
                                    }
                                    className="h-5 w-5 cursor-pointer"
                                  />
                                </label>
                              </td>
                              <th
                                scope="row"
                                data-label={t.workspace.tabCheck.tableCols.code}
                                className="whitespace-nowrap"
                              >
                                <span className="block font-mono-ui text-xs text-[var(--text-primary)]">
                                  {tmpl.code}
                                </span>
                                <span className="mt-1 inline-block">
                                  <Badge tone="neutral">
                                    {catLabels[tmpl.category] ?? tmpl.category}
                                  </Badge>
                                </span>
                              </th>
                              <td data-label={t.workspace.tabCheck.tableCols.item}>
                                <div className="flex flex-wrap items-center gap-2">
                                  <label
                                    htmlFor={`chk-${tmpl.id}`}
                                    className="font-medium text-[var(--text-primary)] cursor-pointer"
                                  >
                                    {localizedItem?.title ?? tmpl.title}
                                  </label>
                                  {hasAiNote && hintMeta ? (
                                    <Badge tone={hintMeta.badgeTone}>
                                      {hintMeta.isFlagged ? (
                                        <AlertTriangle
                                          size={12}
                                          strokeWidth={1.75}
                                          aria-hidden="true"
                                        />
                                      ) : (
                                        <CheckCircle2
                                          size={12}
                                          strokeWidth={1.75}
                                          aria-hidden="true"
                                        />
                                      )}
                                      <span>{hintLabel}</span>
                                    </Badge>
                                  ) : null}
                                </div>
                                <p className="mt-0.5 text-xs leading-5 text-[var(--text-secondary)]">
                                  {localizedItem?.description ?? tmpl.description}
                                </p>
                                {hasAiNote && res && hintMeta ? (
                                  <div
                                    className={cn(
                                      "mt-2 rounded-[6px] border px-3 py-2 text-xs",
                                      hintMeta.noteBoxClass,
                                    )}
                                  >
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                      <p className="font-medium text-[var(--text-primary)]">
                                        {t.workspace.tabCheck.aiHintPrefix} · {hintLabel}
                                      </p>
                                      {hintMeta.isFlagged ? (
                                        <button
                                          type="button"
                                          disabled={
                                            !activeVersion ||
                                            busyAction !== null ||
                                            !drafEnabled
                                          }
                                          onClick={() =>
                                            void handleAutoFixChecklist([tmpl.id])
                                          }
                                          className="inline-flex min-h-7 items-center gap-1 rounded-[5px] border border-[var(--accent)]/50 bg-[var(--bg-card)] px-2 text-[11px] font-medium text-[var(--accent)] hover:bg-[var(--accent-tint)] disabled:opacity-50 cursor-pointer"
                                        >
                                          <Wand2
                                            size={11}
                                            strokeWidth={1.75}
                                            aria-hidden="true"
                                          />
                                          <span>{t.workspace.tabCheck.autoFixItemBtn}</span>
                                        </button>
                                      ) : null}
                                    </div>
                                    <p className="mt-0.5 leading-5 text-[var(--text-secondary)]">
                                      {res.aiNote}
                                    </p>
                                  </div>
                                ) : null}
                              </td>
                              <td
                                data-label={t.workspace.tabCheck.tableCols.humanDecision}
                                className="min-w-[160px]"
                              >
                                <p className="text-xs text-[var(--text-secondary)]">
                                  {res?.humanNote || t.common.none}
                                </p>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setModalHumanNote(res?.humanNote ?? "");
                                    setNoteDialogTemplateId(tmpl.id);
                                  }}
                                  className="mt-1.5 inline-flex min-h-8 items-center gap-1 text-xs font-medium text-[var(--accent)] hover:underline cursor-pointer"
                                >
                                  <Pencil size={12} strokeWidth={1.5} aria-hidden="true" />
                                  <span>
                                    {res?.humanNote
                                      ? t.workspace.tabCheck.editNoteBtn
                                      : t.workspace.tabCheck.addNoteBtn}
                                  </span>
                                </button>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </Card>

          <aside className="xl:sticky xl:top-20 xl:col-span-4">
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-base font-medium text-[var(--text-primary)]">
                    {t.workspace.tabCheck.gateTitle}
                  </h2>
                  <Badge tone={isChecklistComplete ? "positive" : "warning"}>
                    <span className="font-mono-ui">
                      {humanCompletedCount}/{requiredTemplates.length}
                    </span>
                  </Badge>
                </div>
                <div className="mt-2 h-2 w-full overflow-hidden rounded-[4px] bg-[var(--bg-raised)]">
                  <div
                    className={cn(
                      "h-full rounded-[4px]",
                      isChecklistComplete
                        ? "bg-[var(--positive)]"
                        : "bg-[var(--accent)]",
                    )}
                    style={{
                      width: `${
                        requiredTemplates.length > 0
                          ? Math.round(
                              (humanCompletedCount / requiredTemplates.length) * 100,
                            )
                          : 0
                      }%`,
                    }}
                  />
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                {activeVersion ? (
                  <div className="rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-page)] p-3 text-xs">
                    <p className="font-medium text-[var(--text-muted)]">
                      {t.workspace.tabCheck.activeDraftPrefix} v{activeVersion.versionNumber} ·{" "}
                      {activeVersion.optionLabel}
                    </p>
                    <p className="mt-1.5 max-h-48 overflow-y-auto whitespace-pre-wrap leading-5 text-[var(--text-primary)]">
                      {activeVersion.content}
                    </p>
                  </div>
                ) : null}

                {checkAiSummary.totalWithNote > 0 && checkAiSummary.flaggedCount > 0 ? (
                  <div
                    className={cn(
                      "rounded-[8px] border px-3 py-2.5 text-xs",
                      checkAiSummary.nonCompliantCount > 0
                        ? "border-[var(--danger)]/40 bg-[var(--danger-tint)]/35 text-[var(--text-primary)]"
                        : "border-[var(--warning)]/40 bg-[var(--warning-tint)]/35 text-[var(--text-primary)]",
                    )}
                  >
                    <p className="flex items-center gap-1.5 font-medium">
                      <AlertTriangle
                        size={13}
                        strokeWidth={1.75}
                        className={
                          checkAiSummary.nonCompliantCount > 0
                            ? "text-[var(--danger)]"
                            : "text-[var(--warning)]"
                        }
                        aria-hidden="true"
                      />
                      <span>{t.workspace.tabCheck.asideFlagNoticePrefix}</span>
                    </p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {checkAiSummary.nonCompliantCount > 0 ? (
                        <Badge tone="danger">
                          {checkAiSummary.nonCompliantCount}{" "}
                          {t.workspace.tabCheck.aiStatusLabels.perlu_perhatian}
                        </Badge>
                      ) : null}
                      {checkAiSummary.needsVerificationCount > 0 ? (
                        <Badge tone="warning">
                          {checkAiSummary.needsVerificationCount}{" "}
                          {t.workspace.tabCheck.aiStatusLabels.perlu_verifikasi}
                        </Badge>
                      ) : null}
                    </div>
                    <Button
                      size="sm"
                      variant="primary"
                      className="mt-2.5 w-full"
                      disabled={
                        !activeVersion || busyAction !== null || !drafEnabled
                      }
                      onClick={() => void handleAutoFixChecklist()}
                    >
                      {busyAction?.startsWith("autofix_") ? (
                        <Loader2
                          size={14}
                          strokeWidth={1.5}
                          className="animate-spin"
                          aria-hidden="true"
                        />
                      ) : (
                        <Wand2 size={14} strokeWidth={1.5} aria-hidden="true" />
                      )}
                      <span>
                        {busyAction?.startsWith("autofix_")
                          ? `${t.workspace.tabCheck.autoFixingBtn} (${elapsedSeconds}s)`
                          : `${t.workspace.tabCheck.autoFixAllBtn} (${checkAiSummary.flaggedCount})`}
                      </span>
                    </Button>
                  </div>
                ) : null}

                <div className="space-y-2">
                  <Button
                    variant="primary"
                    className="w-full"
                    disabled={!activeVersion || !isChecklistComplete || busyAction === "ready"}
                    onClick={handleMarkReady}
                  >
                    <Check size={16} strokeWidth={1.5} aria-hidden="true" />
                    <span>
                      {data.caseItem.status === "ready_to_publish"
                        ? t.workspace.tabCheck.readyDoneBtn
                        : busyAction === "ready"
                          ? t.workspace.tabCheck.markingReadyBtn
                          : t.workspace.tabCheck.markReadyBtn}
                    </span>
                  </Button>
                  <Button
                    variant="secondary"
                    className="w-full"
                    disabled={!canExportFinal}
                    onClick={handleCopyFinalDraft}
                  >
                    <Copy size={16} strokeWidth={1.5} aria-hidden="true" />
                    <span>
                      {copiedFinal
                        ? t.workspace.tabReview.copiedDraftBtn
                        : t.workspace.tabReview.copyDraftBtn}
                    </span>
                  </Button>
                  {canExportFinal ? (
                    <a
                      href={`/api/cases/${data.caseItem.id}/export?format=txt`}
                      className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-raised)] px-4 text-sm font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)]"
                    >
                      <Download size={16} strokeWidth={1.5} aria-hidden="true" />
                      <span>{t.workspace.tabReview.exportTxtBtn}</span>
                    </a>
                  ) : (
                    <Button variant="secondary" className="w-full" disabled>
                      <Download size={16} strokeWidth={1.5} aria-hidden="true" />
                      <span>{t.workspace.tabCheck.exportLockedBtn}</span>
                    </Button>
                  )}
                  <Button
                    variant="secondary"
                    className="w-full"
                    onClick={() => setActiveStep("tinjauan")}
                  >
                    <span>{t.workspace.tabCheck.nextToReviewBtn}</span>
                  </Button>
                </div>
              </CardContent>
            </Card>
          </aside>
        </div>
      ) : null}

      {/* TAB 4: TINJAUAN & TERBIT MANUAL */}
      {activeStep === "tinjauan" ? (
        <div className="space-y-6">
          {/* Tabel Riwayat Tinjauan */}
          <Card className="overflow-hidden">
            <CardHeader className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-medium text-[var(--text-primary)]">
                  {t.workspace.tabReview.reviewHeading}
                </h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  {t.workspace.tabReview.reviewDesc}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {activeVersion &&
                pubCount === 0 &&
                !["in_review", "approved", "published"].includes(
                  data.caseItem.status,
                ) ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={busyAction !== null}
                    onClick={handleSubmitForReview}
                  >
                    <Send size={14} strokeWidth={1.5} aria-hidden="true" />
                    <span>{t.workspace.tabReview.submitForReviewBtn}</span>
                  </Button>
                ) : null}
                <Button
                  size="sm"
                  disabled={!activeVersion}
                  onClick={() => setReviewDialogOpen(true)}
                >
                  <MessageSquare size={14} strokeWidth={1.5} aria-hidden="true" />
                  <span>{t.workspace.tabReview.addReviewBtn}</span>
                </Button>
              </div>
            </CardHeader>

            {/* Penugasan User Reviewer di Stage Tinjauan & Publish */}
            <CardContent className="border-b border-[var(--border-hairline)] bg-[var(--bg-page)]/40 py-3.5">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-primary)]">
                      <UserCheck size={14} strokeWidth={1.5} className="text-[var(--accent)]" aria-hidden="true" />
                      <span>{t.workspace.tabReview.assigneeLabel}</span>
                    </span>
                    <Badge
                      tone={data.caseItem.assignedReviewerName ? "accent" : "neutral"}
                    >
                      {data.caseItem.assignedReviewerName
                        ? `${t.workspace.tabReview.assignedBadgePrefix} ${data.caseItem.assignedReviewerName}`
                        : t.workspace.tabReview.assigneeNotSet}
                    </Badge>
                  </div>
                  {data.caseItem.assignedReviewerAt ? (
                    <p className="text-[11px] text-[var(--text-muted)]">
                      {locale === "en" ? "Assigned by" : "Ditugaskan oleh"}{" "}
                      {data.caseItem.assignedReviewerByName || "Staf LSM"} ·{" "}
                      {formatWibDate(data.caseItem.assignedReviewerAt, locale, {
                        includeTime: true,
                      })}
                    </p>
                  ) : (data.assignableReviewers ?? []).length === 0 ? (
                    <p className="text-[11px] text-[var(--warning)]">
                      {t.workspace.tabReview.assigneeEmptyHint}
                    </p>
                  ) : null}
                </div>

                <div className="flex w-full flex-wrap items-center gap-2 lg:w-auto">
                  <select
                    aria-label={t.workspace.tabReview.assigneeLabel}
                    value={assigneeSelection}
                    onChange={(e) => setAssigneeSelection(e.target.value)}
                    disabled={busyAction !== null}
                    className="ui-select min-w-0 flex-1 sm:min-w-[240px] lg:flex-none"
                  >
                    <option value="">{t.workspace.tabReview.assigneePlaceholder}</option>
                    {(data.assignableReviewers ?? []).map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name} · {t.roles[u.role]}
                      </option>
                    ))}
                  </select>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={
                      busyAction !== null ||
                      assigneeSelection ===
                        (data.caseItem.assignedReviewerId ?? "")
                    }
                    onClick={() =>
                      void handleAssignReviewer(assigneeSelection || null)
                    }
                  >
                    {busyAction === "assign_reviewer" ? (
                      <Loader2
                        size={13}
                        strokeWidth={1.5}
                        className="animate-spin"
                        aria-hidden="true"
                      />
                    ) : (
                      <UserCheck size={13} strokeWidth={1.5} aria-hidden="true" />
                    )}
                    <span>
                      {busyAction === "assign_reviewer"
                        ? t.workspace.tabReview.assigneeSavingBtn
                        : t.workspace.tabReview.assigneeSaveBtn}
                    </span>
                  </Button>
                </div>
              </div>
            </CardContent>

            {!data.reviews || data.reviews.length === 0 ? (
              <CardContent className="text-sm text-[var(--text-secondary)]">
                {t.workspace.tabReview.noReviewsYet}
              </CardContent>
            ) : (
              <div
                tabIndex={0}
                role="region"
                aria-label={t.workspace.tabReview.historyHeading}
                className="data-table-wrapper"
              >
                <table className="data-table data-table-responsive">
                  <thead>
                    <tr>
                      <th scope="col">{t.workspace.tabReview.reviewerCol}</th>
                      <th scope="col">{t.workspace.tabReview.roleCol}</th>
                      <th scope="col">{t.workspace.tabReview.decisionLabel}</th>
                      <th scope="col">{t.common.notes}</th>
                      <th scope="col" className="text-right">
                        {t.common.createdAt}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.reviews.map((rev) => (
                      <tr key={rev.id}>
                        <th
                          scope="row"
                          data-label={t.workspace.tabReview.reviewerCol}
                          className="font-medium text-[var(--text-primary)]"
                        >
                          {rev.reviewerName}
                        </th>
                        <td
                          data-label={t.workspace.tabReview.roleCol}
                          className="text-[var(--text-secondary)]"
                        >
                          {rev.reviewerRole}
                        </td>
                        <td
                          data-label={t.workspace.tabReview.decisionLabel}
                          className="whitespace-nowrap"
                        >
                          <Badge
                            tone={
                              rev.decision === "approved"
                                ? "positive"
                                : rev.decision === "returned"
                                  ? "danger"
                                  : "neutral"
                            }
                          >
                            {t.statuses.reviewAction[rev.decision] ?? rev.decision}
                          </Badge>
                        </td>
                        <td
                          data-label={t.common.notes}
                          className="text-[var(--text-secondary)]"
                        >
                          {rev.comment || t.common.none}
                        </td>
                        <td
                          data-label={t.common.createdAt}
                          className="whitespace-nowrap text-right font-mono-ui text-xs text-[var(--text-muted)]"
                        >
                          {formatWibDate(rev.createdAt, locale, { includeTime: true })}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          {/* Tabel Ekspor & Publikasi Manual */}
          <Card className="overflow-hidden">
            <CardHeader className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-medium text-[var(--text-primary)]">
                  {t.workspace.tabReview.publishHeading}
                </h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  {t.workspace.tabReview.publishDesc}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {activeVersion &&
                isChecklistComplete &&
                data.caseItem.status !== "ready_to_publish" &&
                data.caseItem.status !== "published" ? (
                  <Button
                    size="sm"
                    variant="primary"
                    disabled={busyAction !== null}
                    onClick={handleMarkReady}
                  >
                    <Check size={14} strokeWidth={1.5} aria-hidden="true" />
                    <span>
                      {busyAction === "ready"
                        ? t.workspace.tabCheck.markingReadyBtn
                        : t.workspace.tabCheck.markReadyBtn}
                    </span>
                  </Button>
                ) : null}
                {canExportFinal ? (
                  <>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={handleCopyFinalDraft}
                    >
                      <Copy size={14} strokeWidth={1.5} aria-hidden="true" />
                      <span>
                        {copiedFinal
                          ? t.workspace.tabReview.copiedDraftBtn
                          : t.workspace.tabReview.copyDraftBtn}
                      </span>
                    </Button>
                    <a
                      href={`/api/cases/${data.caseItem.id}/export?format=txt`}
                      className="inline-flex min-h-9 items-center gap-1.5 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)]"
                    >
                      <Download size={13} strokeWidth={1.5} aria-hidden="true" />
                      <span>{t.workspace.tabReview.exportTxtBtn}</span>
                    </a>
                    <a
                      href={`/api/cases/${data.caseItem.id}/export?format=md`}
                      className="inline-flex min-h-9 items-center gap-1.5 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)]"
                    >
                      <Download size={13} strokeWidth={1.5} aria-hidden="true" />
                      <span>{t.workspace.tabReview.exportMdBtn}</span>
                    </a>
                  </>
                ) : null}
                <Button
                  size="sm"
                  disabled={!isChecklistComplete || !activeVersion}
                  onClick={() => setPublishDialogOpen(true)}
                >
                  <Link2 size={14} strokeWidth={1.5} aria-hidden="true" />
                  <span>{t.workspace.tabReview.logPublishBtn}</span>
                </Button>
              </div>
            </CardHeader>

            {!isChecklistComplete ? (
              <CardContent className="border-b border-[var(--border-hairline)]">
                <div className="rounded-[8px] border border-[var(--warning)] bg-[var(--warning-tint)] px-3.5 py-2.5 text-xs text-[var(--warning)]">
                  {t.workspace.tabReview.lockedNotice} ({humanCompletedCount}/{requiredTemplates.length})
                </div>
              </CardContent>
            ) : !canExportFinal ? (
              <CardContent className="border-b border-[var(--border-hairline)]">
                <div className="rounded-[8px] border border-[var(--accent)] bg-[var(--accent-tint)] px-3.5 py-2.5 text-xs text-[var(--text-primary)]">
                  {t.workspace.tabReview.readyNeededNotice}
                </div>
              </CardContent>
            ) : null}

            {!data.publications || data.publications.length === 0 ? (
              canExportFinal ? (
                <CardContent className="text-sm text-[var(--text-secondary)]">
                  {t.workspace.tabReview.noPublicationsYet}
                </CardContent>
              ) : null
            ) : (
              <div
                tabIndex={0}
                role="region"
                aria-label={t.workspace.tabReview.publicationsHeading}
                className="data-table-wrapper"
              >
                <table className="data-table data-table-responsive sm:min-w-[820px]">
                  <thead>
                    <tr>
                      <th scope="col">
                        {locale === "en" ? "Post & Thumbnail" : "Pratinjau & Tautan"}
                      </th>
                      <th scope="col" className="w-28">
                        {t.workspace.tabReview.pubCols.platform}
                      </th>
                      <th scope="col" className="w-36">
                        {locale === "en" ? "Likes & Comments" : "Suka & Komentar"}
                      </th>
                      <th scope="col" className="w-32 text-right">
                        {t.workspace.tabReview.pubCols.reach} &amp;{" "}
                        {t.workspace.tabReview.pubCols.engagement}
                      </th>
                      <th scope="col">{t.workspace.tabReview.pubCols.notes}</th>
                      <th scope="col" className="w-28 text-right">
                        {t.common.action}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.publications.map((pub) => {
                      const likes = pub.likesCount ?? 0;
                      const comments = pub.commentsCount ?? 0;
                      return (
                        <tr key={pub.id}>
                          <th
                            scope="row"
                            data-label={
                              locale === "en"
                                ? "Post & Thumbnail"
                                : "Pratinjau & Tautan"
                            }
                            className="font-normal"
                          >
                            <div className="flex items-start gap-3">
                              <PublicationThumbnail
                                thumbnailUrl={pub.thumbnailUrl}
                                platform={pub.platform}
                                title={pub.previewTitle}
                                href={pub.publishedUrl}
                                size="md"
                              />
                              <div className="min-w-0 space-y-1">
                                {pub.previewTitle ? (
                                  <p className="line-clamp-2 text-xs font-medium leading-4 text-[var(--text-primary)]">
                                    {pub.previewTitle}
                                  </p>
                                ) : null}
                                <a
                                  href={pub.publishedUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="block max-w-[260px] truncate text-xs text-[var(--accent)] hover:underline"
                                  title={pub.publishedUrl}
                                >
                                  {pub.publishedUrl}
                                </a>
                                {pub.metadataStatus && pub.metadataStatus !== "manual" ? (
                                  <Badge
                                    tone={
                                      pub.metadataStatus === "fetched"
                                        ? "positive"
                                        : pub.metadataStatus === "partial"
                                          ? "accent"
                                          : "warning"
                                    }
                                    className="text-[10px]"
                                  >
                                    {pub.metadataStatus === "fetched"
                                      ? locale === "en"
                                        ? "Auto-synced"
                                        : "Sinkron otomatis"
                                      : pub.metadataStatus === "partial"
                                        ? locale === "en"
                                          ? "Thumbnail only"
                                          : "Sebagian (thumbnail)"
                                        : locale === "en"
                                          ? "Platform restricted"
                                          : "Terbatas platform"}
                                  </Badge>
                                ) : null}
                              </div>
                            </div>
                          </th>
                          <td
                            data-label={t.workspace.tabReview.pubCols.platform}
                            className="whitespace-nowrap font-medium text-[var(--text-primary)]"
                          >
                            {t.platforms[pub.platform] ?? pub.platform}
                          </td>
                          <td
                            data-label={
                              locale === "en"
                                ? "Likes & Comments"
                                : "Suka & Komentar"
                            }
                            className="whitespace-nowrap"
                          >
                            <div className="space-y-1 font-mono-ui text-xs">
                              <div className="inline-flex items-center gap-1.5 text-[var(--text-primary)]">
                                <Heart
                                  size={12}
                                  strokeWidth={1.5}
                                  className="text-[var(--danger)]"
                                  aria-hidden="true"
                                />
                                <span>
                                  {formatInteger(likes, locale)}
                                </span>
                                <span className="text-[11px] font-sans text-[var(--text-muted)]">
                                  {locale === "en" ? "likes" : "suka"}
                                </span>
                              </div>
                              <div className="flex items-center gap-1.5 text-[var(--text-secondary)]">
                                <MessageSquare
                                  size={12}
                                  strokeWidth={1.5}
                                  className="text-[var(--accent)]"
                                  aria-hidden="true"
                                />
                                <span>
                                  {formatInteger(comments, locale)}
                                </span>
                                <span className="text-[11px] font-sans text-[var(--text-muted)]">
                                  {locale === "en" ? "comments" : "komentar"}
                                </span>
                              </div>
                            </div>
                          </td>
                          <td
                            data-label={`${t.workspace.tabReview.pubCols.reach} & ${t.workspace.tabReview.pubCols.engagement}`}
                            className="whitespace-nowrap text-right font-mono-ui text-xs"
                          >
                            <div className="text-[var(--text-primary)]">
                              {formatInteger(pub.reachCount, locale)}{" "}
                              <span className="text-[10px] font-sans text-[var(--text-muted)]">
                                {locale === "en" ? "reach" : "jangkau"}
                              </span>
                            </div>
                            <div className="mt-0.5 text-[var(--text-secondary)]">
                              {formatInteger(pub.engagementCount, locale)}{" "}
                              <span className="text-[10px] font-sans text-[var(--text-muted)]">
                                {locale === "en" ? "inter." : "inter."}
                              </span>
                            </div>
                          </td>
                          <td
                            data-label={t.workspace.tabReview.pubCols.notes}
                            className="text-xs leading-5 text-[var(--text-secondary)]"
                          >
                            {pub.notes || pub.metadataNote || t.common.none}
                          </td>
                          <td
                            data-label={t.common.action}
                            className="whitespace-nowrap text-right"
                          >
                            <Button
                              size="sm"
                              variant="secondary"
                              disabled={refreshingPubId === pub.id}
                              onClick={() => void handleRefreshPublication(pub.id)}
                              title={
                                locale === "en"
                                  ? "Fetch thumbnail, likes & comments"
                                  : "Ambil thumbnail, suka & komentar"
                              }
                            >
                              {refreshingPubId === pub.id ? (
                                <Loader2
                                  size={13}
                                  strokeWidth={1.5}
                                  className="animate-spin"
                                  aria-hidden="true"
                                />
                              ) : (
                                <RefreshCw
                                  size={13}
                                  strokeWidth={1.5}
                                  aria-hidden="true"
                                />
                              )}
                              <span>
                                {locale === "en" ? "Sync" : "Sinkron"}
                              </span>
                            </Button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      ) : null}

      {/* ================== POPUP MODAL DIALOG FORMS ================== */}

      {/* Dialog: Koreksi Analisis */}
      <ModalDialog
        open={analysisDialogOpen}
        onClose={() => setAnalysisDialogOpen(false)}
        title={t.workspace.analysisModal.title}
        description={t.workspace.analysisModal.desc}
        size="lg"
      >
        <form onSubmit={handleSaveAnalysisCorrection} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="corr-narrative"
                className="block text-sm font-medium text-[var(--text-primary)]"
              >
                {t.workspace.analysisModal.narrativeType}
              </label>
              <input
                id="corr-narrative"
                type="text"
                autoFocus
                required
                value={narrativeType}
                onChange={(e) => setNarrativeType(e.target.value)}
                className="ui-input"
              />
              {narrativePresets.length > 0 ? (
                <div className="flex flex-wrap gap-1 pt-0.5">
                  {narrativePresets.map((preset) => {
                    const presetLabel =
                      locale === "en"
                        ? preset.labelEn || preset.labelId
                        : preset.labelId;
                    const active =
                      narrativeType.trim().toLowerCase() ===
                      presetLabel.toLowerCase();
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => setNarrativeType(presetLabel)}
                        className={`rounded-full px-2 py-0.5 text-[11px] transition ${
                          active
                            ? "bg-[var(--accent)] text-white"
                            : "border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                        }`}
                      >
                        {presetLabel}
                      </button>
                    );
                  })}
                </div>
              ) : null}
            </div>
            <div className="space-y-1.5">
              <label
                htmlFor="corr-risk"
                className="block text-sm font-medium text-[var(--text-primary)]"
              >
                {t.workspace.analysisModal.riskLevel}
              </label>
              <select
                id="corr-risk"
                value={riskLevel}
                onChange={(e) =>
                  setRiskLevel(
                    e.target.value as "rendah" | "sedang" | "tinggi" | "ekstrem",
                  )
                }
                className="ui-select"
              >
                {riskOptions.map((opt) => (
                  <option key={opt.code} value={opt.code}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="corr-targets"
                className="block text-sm font-medium text-[var(--text-primary)]"
              >
                {t.workspace.analysisModal.targetGroup} {t.workspace.tabAnalysis.commaSeparatedHint}
              </label>
              <input
                id="corr-targets"
                type="text"
                required
                value={targetGroupsText}
                onChange={(e) => setTargetGroupsText(e.target.value)}
                className="ui-input"
              />
            </div>
            <div className="space-y-1.5">
              <label
                htmlFor="corr-tech"
                className="block text-sm font-medium text-[var(--text-primary)]"
              >
                {t.workspace.analysisModal.manipulationTech} {t.workspace.tabAnalysis.commaSeparatedHint}
              </label>
              <input
                id="corr-tech"
                type="text"
                required
                value={techniquesText}
                onChange={(e) => setTechniquesText(e.target.value)}
                className="ui-input"
              />
              {techniquePresets.length > 0 ? (
                <div className="flex flex-wrap gap-1 pt-0.5">
                  {techniquePresets.map((preset) => {
                    const presetLabel =
                      locale === "en"
                        ? preset.labelEn || preset.labelId
                        : preset.labelId;
                    const existingTokens = techniquesText
                      .split(",")
                      .map((s) => s.trim())
                      .filter(Boolean);
                    const hasToken = existingTokens.some(
                      (tok) => tok.toLowerCase() === presetLabel.toLowerCase(),
                    );
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          const nextTokens = hasToken
                            ? existingTokens.filter(
                                (tok) =>
                                  tok.toLowerCase() !==
                                  presetLabel.toLowerCase(),
                              )
                            : [...existingTokens, presetLabel];
                          setTechniquesText(nextTokens.join(", "));
                        }}
                        className={`rounded-full px-2 py-0.5 text-[11px] transition ${
                          hasToken
                            ? "bg-[var(--accent)] text-white"
                            : "border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                        }`}
                      >
                        {presetLabel}
                      </button>
                    );
                  })}
                </div>
              ) : null}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="corr-respond"
                className="block text-sm font-medium text-[var(--text-primary)]"
              >
                {t.workspace.analysisModal.responseRec}
              </label>
              <select
                id="corr-respond"
                value={shouldRespond}
                onChange={(e) =>
                  setShouldRespond(
                    e.target.value as "perlu" | "pantau" | "abaikan",
                  )
                }
                className="ui-select"
              >
                {respondOptions.map((opt) => (
                  <option key={opt.code} value={opt.code}>
                    {opt.label}
                  </option>
                ))}
              </select>
              {(() => {
                const selectedOpt = respondOptions.find(
                  (o) => o.code === shouldRespond,
                );
                return selectedOpt?.criteria ? (
                  <p className="text-[11px] leading-relaxed text-[var(--text-muted)]">
                    {selectedOpt.criteria}
                  </p>
                ) : null;
              })()}
            </div>
            <div className="flex items-end pb-2">
              <label className="inline-flex min-h-11 items-center gap-2.5 text-sm text-[var(--text-primary)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={nveIndication}
                  onChange={(e) => setNveIndication(e.target.checked)}
                  className="h-5 w-5"
                />
                <span>{t.workspace.tabAnalysis.nveLabel}</span>
              </label>
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="corr-nve-notes"
              className="block text-sm font-medium text-[var(--text-primary)]"
            >
              {t.workspace.tabAnalysis.nveNotesLabel}
            </label>
            <input
              id="corr-nve-notes"
              type="text"
              value={nveNotes}
              onChange={(e) => setNveNotes(e.target.value)}
              className="ui-input"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="corr-reason"
              className="block text-sm font-medium text-[var(--text-primary)]"
            >
              {t.workspace.analysisModal.rationale}
            </label>
            <textarea
              id="corr-reason"
              rows={3}
              required
              value={recommendationReason}
              onChange={(e) => setRecommendationReason(e.target.value)}
              className="ui-textarea"
            />
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--border-hairline)] pt-4">
            <Button
              variant="secondary"
              onClick={() => setAnalysisDialogOpen(false)}
              disabled={busyAction === "correct_analysis"}
            >
              {t.common.cancel}
            </Button>
            <Button type="submit" disabled={busyAction === "correct_analysis"}>
              {t.workspace.analysisModal.saveBtn}
            </Button>
          </div>
        </form>
      </ModalDialog>

      {/* Dialog: Susun Opsi Draf dari RAG */}
      <ModalDialog
        open={draftConfigDialogOpen}
        onClose={() => {
          if (busyAction !== "draft") setDraftConfigDialogOpen(false);
        }}
        title={t.workspace.draftGenModal.title}
        description={t.workspace.draftGenModal.desc}
        size="md"
      >
        <form onSubmit={handleGenerateDraft} className="space-y-4">
          {errorBanner ? (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-[8px] border border-[var(--danger)] bg-[var(--danger-tint)] px-3 py-2.5 text-sm text-[var(--danger)]"
            >
              <AlertTriangle size={16} strokeWidth={1.5} className="mt-0.5 shrink-0" aria-hidden="true" />
              <span>{errorBanner}</span>
            </div>
          ) : null}
          {busyAction === "draft" ? (
            <div
              role="status"
              aria-live="polite"
              className="rounded-[10px] border border-[var(--accent)] bg-[var(--accent-tint)] px-4 py-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-medium text-[var(--text-primary)]">
                  <Loader2 size={16} strokeWidth={1.75} className="animate-spin shrink-0 text-[var(--accent)]" aria-hidden="true" />
                  <span>{t.workspace.tabDraft.generatingBannerTitle}</span>
                </div>
                <Badge tone="accent" className="font-mono-ui shrink-0">
                  {elapsedSeconds}s
                </Badge>
              </div>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                {t.workspace.tabDraft.generatingBannerDesc}
              </p>
              <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-raised)]">
                <div className="h-full w-1/3 animate-[progress-slide_1.4s_ease-in-out_infinite] rounded-full bg-[var(--accent)]" />
              </div>
            </div>
          ) : null}

          {data.analysis ? (
            <div className="rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-page)] p-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium text-[var(--text-primary)]">
                  {locale === "en"
                    ? "Auto-suggested from analysis"
                    : "Saran otomatis berdasarkan hasil analisis"}
                </span>
                <button
                  type="button"
                  onClick={applyDraftSuggestion}
                  className="font-medium text-[var(--accent)] hover:underline cursor-pointer"
                >
                  {locale === "en"
                    ? "Apply analysis suggestion"
                    : "Terapkan saran analisis"}
                </button>
              </div>
              <p className="mt-1 leading-5 text-[var(--text-secondary)]">
                {draftSuggestion.provenance}
              </p>
            </div>
          ) : null}

          <div className="space-y-1.5">
            <label
              htmlFor="draft-audience"
              className="block text-sm font-medium text-[var(--text-primary)]"
            >
              {t.workspace.draftGenModal.audienceLabel}
            </label>
            <input
              id="draft-audience"
              type="text"
              autoFocus
              required
              value={targetAudience}
              onChange={(e) => setTargetAudienceInput(e.target.value)}
              placeholder={t.workspace.draftGenModal.audiencePlaceholder}
              className="ui-input"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="draft-platform"
                className="block text-sm font-medium text-[var(--text-primary)]"
              >
                {t.workspace.draftGenModal.platformLabel}
              </label>
              <select
                id="draft-platform"
                value={platform}
                onChange={(e) =>
                  setPlatformInput(
                    e.target.value as
                      | "instagram"
                      | "tiktok"
                      | "facebook"
                      | "x"
                      | "whatsapp",
                  )
                }
                className="ui-select"
              >
                <option value="instagram">{t.platforms.instagram}</option>
                <option value="tiktok">{t.platforms.tiktok}</option>
                <option value="facebook">{t.platforms.facebook}</option>
                <option value="x">{t.platforms.x}</option>
                <option value="whatsapp">{t.platforms.whatsapp}</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <label
                htmlFor="draft-format"
                className="block text-sm font-medium text-[var(--text-primary)]"
              >
                {t.workspace.draftGenModal.formatLabel}
              </label>
              <select
                id="draft-format"
                value={format}
                onChange={(e) =>
                  setFormatInput(
                    e.target.value as
                      | "caption"
                      | "carousel"
                      | "short_video_script"
                      | "comment_reply",
                  )
                }
                className="ui-select"
              >
                <option value="caption">{t.formats.caption}</option>
                <option value="carousel">{t.formats.carousel}</option>
                <option value="short_video_script">{t.formats.short_video_script}</option>
                <option value="comment_reply">{t.formats.comment_reply}</option>
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="draft-tone"
              className="block text-sm font-medium text-[var(--text-primary)]"
            >
              {t.workspace.draftGenModal.toneLabel}
            </label>
            <input
              id="draft-tone"
              type="text"
              required
              value={tone}
              onChange={(e) => setToneInput(e.target.value)}
              placeholder={t.workspace.draftGenModal.tonePlaceholder}
              className="ui-input"
            />
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--border-hairline)] pt-4">
            <Button
              variant="secondary"
              onClick={() => setDraftConfigDialogOpen(false)}
              disabled={busyAction === "draft"}
            >
              {t.common.cancel}
            </Button>
            <Button type="submit" disabled={busyAction !== null}>
              {busyAction === "draft" ? (
                <Loader2 size={15} strokeWidth={1.5} className="animate-spin" aria-hidden="true" />
              ) : (
                <FileEdit size={15} strokeWidth={1.5} aria-hidden="true" />
              )}
              <span>
                {busyAction === "draft"
                  ? `${t.workspace.draftGenModal.submittingBtn} (${elapsedSeconds}s)`
                  : t.workspace.draftGenModal.submitBtn}
              </span>
            </Button>
          </div>
        </form>
      </ModalDialog>

      {/* Dialog: Edit & Simpan Versi Baru */}
      <ModalDialog
        open={editVersionDialogOpen}
        onClose={() => setEditVersionDialogOpen(false)}
        title={t.workspace.draftEditModal.title}
        description={t.workspace.draftEditModal.desc}
        size="lg"
      >
        <form onSubmit={handleSaveHumanEdit} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="version-label"
              className="block text-sm font-medium text-[var(--text-primary)]"
            >
              {t.workspace.draftEditModal.draftNoteLabel}
            </label>
            <input
              id="version-label"
              type="text"
              autoFocus
              value={editorLabel}
              onChange={(e) => setEditorLabel(e.target.value)}
              placeholder={`v${data.draftVersions.length + 1}`}
              className="ui-input"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="draft-editor-text"
              className="block text-sm font-medium text-[var(--text-primary)]"
            >
              {t.workspace.draftEditModal.draftBodyLabel}
            </label>
            <textarea
              id="draft-editor-text"
              rows={9}
              required
              value={editorContent}
              onChange={(e) => setEditorContent(e.target.value)}
              className="ui-textarea"
            />
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--border-hairline)] pt-4">
            <Button
              variant="secondary"
              onClick={() => setEditVersionDialogOpen(false)}
              disabled={busyAction === "save_version"}
            >
              {t.common.cancel}
            </Button>
            <Button type="submit" disabled={busyAction === "save_version"}>
              {t.workspace.draftEditModal.saveBtn}
            </Button>
          </div>
        </form>
      </ModalDialog>

      {/* Dialog: Bandingkan Versi */}
      <ModalDialog
        open={compareDialogOpen}
        onClose={() => setCompareDialogOpen(false)}
        title={t.workspace.tabDraft.compareTitle}
        size="xl"
      >
        {activeVersion ? (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="compare-select"
                className="block text-sm font-medium text-[var(--text-primary)]"
              >
                {t.workspace.tabDraft.compareSelectLabel}
              </label>
              <select
                id="compare-select"
                value={compareVersionId}
                onChange={(e) => setCompareVersionId(e.target.value)}
                className="ui-select max-w-md"
              >
                {data.draftVersions.map((ver) => (
                  <option key={ver.id} value={ver.id}>
                    v{ver.versionNumber} · {ver.optionLabel}
                  </option>
                ))}
              </select>
            </div>
            {(() => {
              const compared = data.draftVersions.find(
                (v) => v.id === compareVersionId,
              );
              if (!compared) return null;
              return (
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-page)] p-4">
                    <p className="font-mono-ui text-xs text-[var(--text-muted)]">
                      {t.workspace.tabDraft.compareOtherPrefix} v{compared.versionNumber} ({compared.optionLabel})
                    </p>
                    <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-[var(--text-secondary)]">
                      {compared.content}
                    </p>
                  </div>
                  <div className="rounded-[8px] border border-[var(--accent)] bg-[var(--bg-page)] p-4">
                    <p className="font-mono-ui text-xs text-[var(--accent)]">
                      {t.workspace.tabDraft.compareActivePrefix} v{activeVersion.versionNumber} ({activeVersion.optionLabel})
                    </p>
                    <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-[var(--text-primary)]">
                      {activeVersion.content}
                    </p>
                  </div>
                </div>
              );
            })()}
          </div>
        ) : null}
      </ModalDialog>

      {/* Dialog: Catatan Pemeriksa Checklist */}
      <ModalDialog
        open={activeNoteTemplate !== null}
        onClose={() => setNoteDialogTemplateId(null)}
        title={
          activeNoteTemplate
            ? `${t.workspace.tabCheck.noteModalTitlePrefix} ${activeNoteTemplate.code}`
            : t.workspace.tabCheck.noteModalLabel
        }
        description={activeNoteTemplate?.title}
        size="sm"
      >
        <form onSubmit={handleSaveModalNote} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="modal-check-note"
              className="block text-sm font-medium text-[var(--text-primary)]"
            >
              {t.workspace.tabCheck.noteModalLabel}
            </label>
            <textarea
              id="modal-check-note"
              rows={4}
              autoFocus
              value={modalHumanNote}
              onChange={(e) => setModalHumanNote(e.target.value)}
              placeholder={t.workspace.tabCheck.noteModalPlaceholder}
              className="ui-textarea"
            />
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--border-hairline)] pt-4">
            <Button
              variant="secondary"
              onClick={() => setNoteDialogTemplateId(null)}
            >
              {t.common.cancel}
            </Button>
            <Button type="submit">{t.common.save}</Button>
          </div>
        </form>
      </ModalDialog>

      {/* Dialog: Tulis Tinjauan Reviewer */}
      <ModalDialog
        open={reviewDialogOpen}
        onClose={() => setReviewDialogOpen(false)}
        title={t.workspace.tabReview.reviewModalTitle}
        description={t.workspace.tabReview.reviewModalDesc}
        size="md"
      >
        <div className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="review-comment"
              className="block text-sm font-medium text-[var(--text-primary)]"
            >
              {t.workspace.tabReview.commentLabel}
            </label>
            <textarea
              id="review-comment"
              rows={4}
              autoFocus
              value={reviewComment}
              onChange={(e) => setReviewComment(e.target.value)}
              placeholder={t.workspace.tabReview.commentPlaceholder}
              className="ui-textarea"
            />
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--border-hairline)] pt-4">
            <Button
              variant="secondary"
              onClick={() => setReviewDialogOpen(false)}
            >
              {t.common.cancel}
            </Button>
            <Button
              variant="secondary"
              disabled={busyAction !== null}
              onClick={() => handleReviewDecision("commented")}
            >
              <MessageSquare size={14} strokeWidth={1.5} aria-hidden="true" />
              <span>{t.workspace.tabReview.sendCommentBtn}</span>
            </Button>
            {userRole === "reviewer" || userRole === "admin" ? (
              <>
                <Button
                  variant="danger"
                  disabled={busyAction !== null}
                  onClick={() => handleReviewDecision("returned")}
                >
                  <RotateCcw size={14} strokeWidth={1.5} aria-hidden="true" />
                  <span>{t.workspace.tabReview.returnBtn}</span>
                </Button>
                <Button
                  variant="primary"
                  disabled={busyAction !== null}
                  onClick={() => handleReviewDecision("approved")}
                >
                  <Check size={14} strokeWidth={1.5} aria-hidden="true" />
                  <span>{t.workspace.tabReview.approveBtn}</span>
                </Button>
              </>
            ) : null}
          </div>
        </div>
      </ModalDialog>

      {/* Dialog: Catat Publikasi Manual */}
      <ModalDialog
        open={publishDialogOpen}
        onClose={() => setPublishDialogOpen(false)}
        title={t.workspace.tabReview.publishModalTitle}
        description={t.workspace.tabReview.publishModalDesc}
        size="md"
      >
        <form onSubmit={handleRecordPublication} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="pub-platform"
                className="block text-sm font-medium text-[var(--text-primary)]"
              >
                {t.workspace.tabReview.pubPlatformLabel}
              </label>
              <select
                id="pub-platform"
                autoFocus
                value={pubPlatform}
                onChange={(e) =>
                  setPubPlatform(
                    e.target.value as
                      | "instagram"
                      | "tiktok"
                      | "facebook"
                      | "x"
                      | "whatsapp",
                  )
                }
                className="ui-select"
              >
                <option value="instagram">{t.platforms.instagram}</option>
                <option value="tiktok">{t.platforms.tiktok}</option>
                <option value="facebook">{t.platforms.facebook}</option>
                <option value="x">{t.platforms.x}</option>
                <option value="whatsapp">{t.platforms.whatsapp}</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <label
                htmlFor="pub-url"
                className="block text-sm font-medium text-[var(--text-primary)]"
              >
                {t.workspace.tabReview.pubUrlLabel}
              </label>
              <div className="flex gap-1.5">
                <input
                  id="pub-url"
                  type="url"
                  required
                  value={pubUrl}
                  onChange={(e) => setPubUrl(e.target.value)}
                  placeholder={t.workspace.tabReview.pubUrlPlaceholder}
                  className="ui-input min-w-0 flex-1"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled={
                    pubInspecting || !/^https?:\/\/.+\..+/i.test(pubUrl.trim())
                  }
                  onClick={() => void inspectPubUrl(pubUrl)}
                  title={
                    locale === "en"
                      ? "Fetch thumbnail, likes & comments"
                      : "Ambil thumbnail, suka & komentar"
                  }
                >
                  {pubInspecting ? (
                    <Loader2
                      size={14}
                      strokeWidth={1.5}
                      className="animate-spin"
                      aria-hidden="true"
                    />
                  ) : (
                    <RefreshCw size={14} strokeWidth={1.5} aria-hidden="true" />
                  )}
                </Button>
              </div>
            </div>
          </div>

          {pubInspecting || pubMetaPreview ? (
            <div className="flex items-start gap-3 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-page)] p-3">
              <PublicationThumbnail
                thumbnailUrl={pubMetaPreview?.thumbnailUrl}
                platform={pubPlatform}
                title={pubMetaPreview?.title}
                size="sm"
              />
              <div className="min-w-0 flex-1 space-y-1 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium text-[var(--text-primary)]">
                    {pubInspecting
                      ? locale === "en"
                        ? "Fetching post thumbnail & metrics..."
                        : "Mengambil thumbnail, like & komentar..."
                      : pubMetaPreview?.title || pubPlatform}
                  </span>
                  {pubMetaPreview ? (
                    <Badge
                      tone={
                        pubMetaPreview.status === "fetched"
                          ? "positive"
                          : pubMetaPreview.status === "partial"
                            ? "accent"
                            : "warning"
                      }
                    >
                      {pubMetaPreview.status === "fetched"
                        ? locale === "en"
                          ? "Synced"
                          : "Terambil"
                        : pubMetaPreview.status === "partial"
                          ? locale === "en"
                            ? "Partial"
                            : "Sebagian"
                          : locale === "en"
                            ? "Restricted"
                            : "Terbatas"}
                    </Badge>
                  ) : null}
                </div>
                {pubMetaPreview?.note ? (
                  <p className="leading-5 text-[var(--text-muted)]">
                    {pubMetaPreview.note}
                  </p>
                ) : null}
              </div>
            </div>
          ) : null}

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1.5">
              <label
                htmlFor="pub-likes"
                className="block text-xs font-medium text-[var(--text-primary)]"
              >
                {locale === "en" ? "Likes" : "Jumlah suka (Like)"}
              </label>
              <input
                id="pub-likes"
                type="text"
                inputMode="numeric"
                value={pubLikes}
                onChange={(e) => setPubLikes(e.target.value)}
                className="ui-input font-mono-ui"
              />
            </div>
            <div className="space-y-1.5">
              <label
                htmlFor="pub-comments"
                className="block text-xs font-medium text-[var(--text-primary)]"
              >
                {locale === "en" ? "Comments" : "Jumlah komentar"}
              </label>
              <input
                id="pub-comments"
                type="text"
                inputMode="numeric"
                value={pubComments}
                onChange={(e) => setPubComments(e.target.value)}
                className="ui-input font-mono-ui"
              />
            </div>
            <div className="space-y-1.5">
              <label
                htmlFor="pub-reach"
                className="block text-xs font-medium text-[var(--text-primary)]"
              >
                {t.workspace.tabReview.pubReachLabel}
              </label>
              <input
                id="pub-reach"
                type="text"
                inputMode="numeric"
                value={pubReach}
                onChange={(e) => setPubReach(e.target.value)}
                className="ui-input font-mono-ui"
              />
            </div>
            <div className="space-y-1.5">
              <label
                htmlFor="pub-engagement"
                className="block text-xs font-medium text-[var(--text-primary)]"
              >
                {t.workspace.tabReview.pubEngagementLabel}
              </label>
              <input
                id="pub-engagement"
                type="text"
                inputMode="numeric"
                value={pubEngagement}
                onChange={(e) => setPubEngagement(e.target.value)}
                className="ui-input font-mono-ui"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="pub-notes"
              className="block text-sm font-medium text-[var(--text-primary)]"
            >
              {t.workspace.tabReview.pubNotesLabel}
            </label>
            <input
              id="pub-notes"
              type="text"
              value={pubNotes}
              onChange={(e) => setPubNotes(e.target.value)}
              placeholder={t.workspace.tabReview.pubNotesPlaceholder}
              className="ui-input"
            />
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--border-hairline)] pt-4">
            <Button
              variant="secondary"
              onClick={() => setPublishDialogOpen(false)}
              disabled={busyAction === "publish_log"}
            >
              {t.common.cancel}
            </Button>
            <Button type="submit" disabled={busyAction === "publish_log"}>
              <Link2 size={14} strokeWidth={1.5} aria-hidden="true" />
              <span>{t.workspace.tabReview.submitPubBtn}</span>
            </Button>
          </div>
        </form>
      </ModalDialog>

      {/* Popup Dialog Konfirmasi Hapus Kasus (Soft Delete) */}
      <ModalDialog
        open={deleteDialogOpen}
        onClose={() => setDeleteDialogOpen(false)}
        title={locale === "en" ? "Archive / delete case?" : "Hapus kasus ke arsip?"}
        description={
          locale === "en"
            ? `"${data.caseItem.title}" will be soft-deleted and hidden from active lists and MEL counts.`
            : `"${data.caseItem.title}" akan di-soft-delete dan disembunyikan dari daftar aktif serta hitungan MEL.`
        }
        size="sm"
      >
        <form onSubmit={handleDeleteCurrentCase} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="ws-delete-reason"
              className="block text-sm font-medium text-[var(--text-primary)]"
            >
              {locale === "en"
                ? "Reason (optional)"
                : "Alasan penghapusan (opsional)"}
            </label>
            <textarea
              id="ws-delete-reason"
              rows={3}
              maxLength={400}
              value={deleteReason}
              onChange={(e) => setDeleteReason(e.target.value)}
              placeholder={
                locale === "en"
                  ? "e.g. Duplicate case entry"
                  : "Mis. Input kasus duplikat / uji coba"
              }
              className="ui-textarea"
            />
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--border-hairline)] pt-4">
            <Button
              variant="secondary"
              onClick={() => setDeleteDialogOpen(false)}
              disabled={busyAction === "delete_case"}
            >
              {t.common.cancel}
            </Button>
            <Button
              type="submit"
              disabled={busyAction === "delete_case"}
              className="bg-[var(--danger)] text-white hover:opacity-90"
            >
              <Trash2 size={14} strokeWidth={1.5} aria-hidden="true" />
              <span>
                {busyAction === "delete_case"
                  ? locale === "en"
                    ? "Deleting..."
                    : "Menghapus..."
                  : locale === "en"
                    ? "Delete case"
                    : "Hapus kasus"}
              </span>
            </Button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
