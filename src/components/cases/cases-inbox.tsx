"use client";

import Link from "next/link";
import {
  AlertTriangle,
  ArchiveRestore,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  ExternalLink,
  Layers,
  Loader2,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
  UserCheck,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  resolveAnalysisParameterDisplay,
  type AnalysisParameterItem,
} from "@/lib/analysis-params-shared";
import type { AppRole } from "@/lib/session";
import {
  CaseWorkspace,
  type CaseWorkflowStep,
  type CaseWorkspaceData,
} from "@/components/cases/case-workspace";
import { useI18n } from "@/components/layout/i18n-provider";
import { PrivacyNotice } from "@/components/layout/privacy-notice";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ModalDialog } from "@/components/ui/modal-dialog";
import { SelectBox } from "@/components/ui/select-box";
import { cn, formatWibDate } from "@/lib/utils";

export interface CaseInboxItem {
  id: string;
  title: string;
  redactedText: string;
  sourcePlatform: string;
  status: string;
  riskLevel: "rendah" | "sedang" | "tinggi" | "ekstrem" | null;
  nveIndication: boolean;
  checklistDone: number;
  checklistTotal: number;
  createdBy: string;
  createdByName: string;
  createdAt: string | Date;
  updatedBy: string | null;
  updatedByName: string;
  updatedAt: string | Date;
  assignedReviewerId?: string | null;
  assignedReviewerName?: string | null;
  deletedAt: string | Date | null;
  deletedByName: string | null;
  canDelete: boolean;
  canRestore: boolean;
}

const RISK_TONE: Record<string, "positive" | "warning" | "danger"> = {
  rendah: "positive",
  sedang: "warning",
  tinggi: "danger",
  ekstrem: "danger",
};

const RISK_WEIGHT: Record<string, number> = {
  ekstrem: 4,
  tinggi: 3,
  sedang: 2,
  rendah: 1,
};

const STATUS_STYLE: Record<
  string,
  {
    tone: "neutral" | "accent" | "warning" | "positive" | "danger";
    group: "awal" | "cek" | "selesai";
  }
> = {
  draft_analysis: { tone: "neutral", group: "awal" },
  drafting: { tone: "accent", group: "awal" },
  checking: { tone: "warning", group: "cek" },
  in_review: { tone: "warning", group: "cek" },
  returned: { tone: "danger", group: "awal" },
  approved: { tone: "positive", group: "cek" },
  ready_to_publish: { tone: "positive", group: "selesai" },
  published: { tone: "positive", group: "selesai" },
};

type MiniStageState = "done" | "current" | "attention" | "pending";
type GroupTab = "all" | "awal" | "cek" | "selesai" | "deleted";
type SortOption =
  | "updated_desc"
  | "updated_asc"
  | "created_desc"
  | "title_asc"
  | "risk_desc";

function getMiniStages(
  item: CaseInboxItem,
  labels: { analysis: string; draft: string; check: string; review: string },
): Array<{ step: CaseWorkflowStep; label: string; state: MiniStageState }> {
  const checklistReady =
    item.checklistTotal > 0 && item.checklistDone >= item.checklistTotal;
  const analysisDone =
    item.riskLevel !== null || item.status !== "draft_analysis";
  const draftDone = [
    "checking",
    "in_review",
    "returned",
    "approved",
    "ready_to_publish",
    "published",
  ].includes(item.status);

  const analysisState: MiniStageState = analysisDone ? "done" : "current";
  const draftState: MiniStageState = draftDone
    ? "done"
    : analysisDone
      ? "current"
      : "pending";
  const checkState: MiniStageState =
    checklistReady || item.status === "published"
      ? "done"
      : draftDone && item.status !== "returned"
        ? "current"
        : "pending";
  const reviewState: MiniStageState =
    item.status === "published" || item.status === "approved"
      ? "done"
      : item.status === "returned"
        ? "attention"
        : item.status === "in_review" ||
            item.status === "ready_to_publish" ||
            checklistReady
          ? "current"
          : "pending";

  return [
    { step: "analisis", label: labels.analysis, state: analysisState },
    { step: "draf", label: labels.draft, state: draftState },
    { step: "cek", label: labels.check, state: checkState },
    { step: "tinjauan", label: labels.review, state: reviewState },
  ];
}

export function CasesInbox({
  items,
  deletedItems = [],
  analysisParameters,
  organizationName,
  userRole,
  openNewOnLoad = false,
}: {
  items: CaseInboxItem[];
  deletedItems?: CaseInboxItem[];
  analysisParameters?: AnalysisParameterItem[];
  organizationName: string;
  userRole: AppRole;
  openNewOnLoad?: boolean;
}) {
  const { locale, t } = useI18n();
  const showDeletedTab = userRole === "admin" || userRole === "editor";

  const [caseItems, setCaseItems] = useState<CaseInboxItem[]>(items);
  const [archivedItems, setArchivedItems] =
    useState<CaseInboxItem[]>(deletedItems);

  // Filter & pagination states
  const [query, setQuery] = useState("");
  const [groupFilter, setGroupFilter] = useState<GroupTab>("all");
  const [showFilters, setShowFilters] = useState(false);
  const [platformFilter, setPlatformFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [riskFilter, setRiskFilter] = useState("all");
  const [nveFilter, setNveFilter] = useState<"all" | "yes" | "no">("all");
  const [checklistFilter, setChecklistFilter] = useState<
    "all" | "complete" | "incomplete"
  >("all");
  const [creatorFilter, setCreatorFilter] = useState("all");
  const [reviewerFilter, setReviewerFilter] = useState("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [sortBy, setSortBy] = useState<SortOption>("updated_desc");
  const [pageSize, setPageSize] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);

  // Feedback banner
  const [feedback, setFeedback] = useState<{
    tone: "positive" | "danger";
    text: string;
  } | null>(null);

  // Create case modal state
  const [dialogOpen, setDialogOpen] = useState(Boolean(openNewOnLoad));
  const [title, setTitle] = useState("");
  const [sourcePlatform, setSourcePlatform] = useState("instagram");
  const [rawText, setRawText] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Delete confirmation modal state
  const [deleteTarget, setDeleteTarget] = useState<CaseInboxItem | null>(null);
  const [deleteReason, setDeleteReason] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [restoringId, setRestoringId] = useState<string | null>(null);

  // Detail & workflow modal state
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailCaseId, setDetailCaseId] = useState<string | null>(null);
  const [detailTitle, setDetailTitle] = useState("");
  const [detailInitialStep, setDetailInitialStep] = useState<
    CaseWorkflowStep | undefined
  >(undefined);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [detailData, setDetailData] = useState<CaseWorkspaceData | null>(null);
  const detailReqIdRef = useRef(0);

  useEffect(() => {
    if (openNewOnLoad && typeof window !== "undefined") {
      window.history.replaceState(null, "", "/");
    }
  }, [openNewOnLoad]);

  const counts = useMemo(() => {
    let awal = 0;
    let cek = 0;
    let selesai = 0;
    for (const item of caseItems) {
      const grp = STATUS_STYLE[item.status]?.group ?? "awal";
      if (grp === "awal") awal += 1;
      else if (grp === "cek") cek += 1;
      else selesai += 1;
    }
    return {
      total: caseItems.length,
      awal,
      cek,
      selesai,
      deleted: archivedItems.length,
    };
  }, [caseItems, archivedItems]);

  const isDeletedTab = groupFilter === "deleted";
  const baseItems = isDeletedTab ? archivedItems : caseItems;

  const creatorOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of [...caseItems, ...archivedItems]) {
      if (item.createdBy && !map.has(item.createdBy)) {
        map.set(item.createdBy, item.createdByName || item.createdBy);
      }
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [caseItems, archivedItems]);

  const reviewerOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of [...caseItems, ...archivedItems]) {
      if (item.assignedReviewerId && !map.has(item.assignedReviewerId)) {
        map.set(
          item.assignedReviewerId,
          item.assignedReviewerName || item.assignedReviewerId,
        );
      }
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [caseItems, archivedItems]);

  const activeFilterChips = useMemo(() => {
    const chips: Array<{ key: string; label: string; onClear: () => void }> = [];
    if (platformFilter !== "all") {
      chips.push({
        key: "platform",
        label: `Platform: ${t.platforms[platformFilter] ?? platformFilter}`,
        onClear: () => {
          setPlatformFilter("all");
          setCurrentPage(1);
        },
      });
    }
    if (statusFilter !== "all") {
      chips.push({
        key: "status",
        label: `Status: ${t.statuses.case[statusFilter] ?? statusFilter}`,
        onClear: () => {
          setStatusFilter("all");
          setCurrentPage(1);
        },
      });
    }
    if (riskFilter !== "all") {
      chips.push({
        key: "risk",
        label: `${locale === "en" ? "Risk" : "Risiko"}: ${
          riskFilter === "none"
            ? t.inbox.pendingAnalysisShort
            : resolveAnalysisParameterDisplay(
                analysisParameters,
                "risk_level",
                riskFilter,
                locale,
                t.statuses.risk[riskFilter] ?? riskFilter,
                RISK_TONE[riskFilter] ?? "positive",
              ).label
        }`,
        onClear: () => {
          setRiskFilter("all");
          setCurrentPage(1);
        },
      });
    }
    if (nveFilter !== "all") {
      chips.push({
        key: "nve",
        label:
          nveFilter === "yes"
            ? locale === "en"
              ? "NVE: Yes"
              : "NVE: Ada indikasi"
            : locale === "en"
              ? "NVE: None"
              : "NVE: Tidak ada",
        onClear: () => {
          setNveFilter("all");
          setCurrentPage(1);
        },
      });
    }
    if (checklistFilter !== "all") {
      chips.push({
        key: "checklist",
        label:
          checklistFilter === "complete"
            ? locale === "en"
              ? "Checklist: Complete"
              : "Checklist: Lengkap"
            : locale === "en"
              ? "Checklist: Incomplete"
              : "Checklist: Belum lengkap",
        onClear: () => {
          setChecklistFilter("all");
          setCurrentPage(1);
        },
      });
    }
    if (creatorFilter !== "all") {
      const name =
        creatorOptions.find((c) => c.id === creatorFilter)?.name ??
        creatorFilter;
      chips.push({
        key: "creator",
        label: `${locale === "en" ? "Created by" : "Pembuat"}: ${name}`,
        onClear: () => {
          setCreatorFilter("all");
          setCurrentPage(1);
        },
      });
    }
    if (reviewerFilter !== "all") {
      const name =
        reviewerFilter === "unassigned"
          ? locale === "en"
            ? "Unassigned"
            : "Belum ditugaskan"
          : reviewerOptions.find((r) => r.id === reviewerFilter)?.name ??
            reviewerFilter;
      chips.push({
        key: "reviewer",
        label: `Reviewer: ${name}`,
        onClear: () => {
          setReviewerFilter("all");
          setCurrentPage(1);
        },
      });
    }
    if (dateFrom) {
      chips.push({
        key: "dateFrom",
        label: `${locale === "en" ? "From" : "Dari"}: ${dateFrom}`,
        onClear: () => {
          setDateFrom("");
          setCurrentPage(1);
        },
      });
    }
    if (dateTo) {
      chips.push({
        key: "dateTo",
        label: `${locale === "en" ? "Until" : "Sampai"}: ${dateTo}`,
        onClear: () => {
          setDateTo("");
          setCurrentPage(1);
        },
      });
    }
    return chips;
  }, [
    platformFilter,
    statusFilter,
    riskFilter,
    nveFilter,
    checklistFilter,
    creatorFilter,
    reviewerFilter,
    dateFrom,
    dateTo,
    creatorOptions,
    reviewerOptions,
    analysisParameters,
    locale,
    t,
  ]);

  function resetAllFilters() {
    setQuery("");
    setPlatformFilter("all");
    setStatusFilter("all");
    setRiskFilter("all");
    setNveFilter("all");
    setChecklistFilter("all");
    setCreatorFilter("all");
    setReviewerFilter("all");
    setDateFrom("");
    setDateTo("");
    setSortBy("updated_desc");
    setCurrentPage(1);
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const fromTime = dateFrom ? new Date(`${dateFrom}T00:00:00`).getTime() : null;
    const toTime = dateTo ? new Date(`${dateTo}T23:59:59.999`).getTime() : null;

    const list = baseItems.filter((item) => {
      if (!isDeletedTab && groupFilter !== "all") {
        const grp = STATUS_STYLE[item.status]?.group ?? "awal";
        if (grp !== groupFilter) return false;
      }
      if (platformFilter !== "all" && item.sourcePlatform !== platformFilter) {
        return false;
      }
      if (statusFilter !== "all" && item.status !== statusFilter) {
        return false;
      }
      if (riskFilter === "none" && item.riskLevel !== null) {
        return false;
      }
      if (
        riskFilter !== "all" &&
        riskFilter !== "none" &&
        item.riskLevel !== riskFilter
      ) {
        return false;
      }
      if (nveFilter === "yes" && !item.nveIndication) return false;
      if (nveFilter === "no" && item.nveIndication) return false;

      const checklistReady =
        item.checklistTotal > 0 && item.checklistDone >= item.checklistTotal;
      if (checklistFilter === "complete" && !checklistReady) return false;
      if (checklistFilter === "incomplete" && checklistReady) return false;

      if (creatorFilter !== "all" && item.createdBy !== creatorFilter) {
        return false;
      }
      if (reviewerFilter === "unassigned" && item.assignedReviewerId) {
        return false;
      }
      if (
        reviewerFilter !== "all" &&
        reviewerFilter !== "unassigned" &&
        item.assignedReviewerId !== reviewerFilter
      ) {
        return false;
      }

      const itemTime = new Date(item.updatedAt).getTime();
      if (fromTime !== null && itemTime < fromTime) return false;
      if (toTime !== null && itemTime > toTime) return false;

      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.redactedText.toLowerCase().includes(q) ||
        item.sourcePlatform.toLowerCase().includes(q) ||
        item.createdByName.toLowerCase().includes(q) ||
        item.updatedByName.toLowerCase().includes(q) ||
        (item.assignedReviewerName ?? "").toLowerCase().includes(q)
      );
    });

    const sorted = [...list];
    sorted.sort((a, b) => {
      if (sortBy === "updated_asc") {
        return new Date(a.updatedAt).getTime() - new Date(b.updatedAt).getTime();
      }
      if (sortBy === "created_desc") {
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      }
      if (sortBy === "title_asc") {
        return a.title.localeCompare(b.title);
      }
      if (sortBy === "risk_desc") {
        const ra = a.riskLevel ? RISK_WEIGHT[a.riskLevel] ?? 0 : 0;
        const rb = b.riskLevel ? RISK_WEIGHT[b.riskLevel] ?? 0 : 0;
        if (rb !== ra) return rb - ra;
      }
      return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
    });

    return sorted;
  }, [
    baseItems,
    isDeletedTab,
    groupFilter,
    platformFilter,
    statusFilter,
    riskFilter,
    nveFilter,
    checklistFilter,
    creatorFilter,
    reviewerFilter,
    dateFrom,
    dateTo,
    query,
    sortBy,
  ]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const pageStartIdx = (safePage - 1) * pageSize;
  const paginatedItems = filtered.slice(pageStartIdx, pageStartIdx + pageSize);

  async function refreshCaseLists() {
    try {
      const requests = [fetch("/api/cases", { cache: "no-store" })];
      if (showDeletedTab) {
        requests.push(fetch("/api/cases?onlyDeleted=1", { cache: "no-store" }));
      }
      const responses = await Promise.all(requests);
      if (responses[0]?.ok) {
        const data = (await responses[0].json()) as { cases?: CaseInboxItem[] };
        if (Array.isArray(data.cases)) setCaseItems(data.cases);
      }
      if (responses[1]?.ok) {
        const data = (await responses[1].json()) as { cases?: CaseInboxItem[] };
        if (Array.isArray(data.cases)) setArchivedItems(data.cases);
      }
    } catch {
      // Abaikan gangguan jaringan sementara saat penyegaran latar belakang
    }
  }

  async function openCaseDetail(
    caseId: string,
    fallbackTitle: string,
    step?: CaseWorkflowStep,
  ) {
    const reqId = detailReqIdRef.current + 1;
    detailReqIdRef.current = reqId;

    setDetailCaseId(caseId);
    setDetailTitle(fallbackTitle);
    setDetailInitialStep(step);
    setDetailError(null);
    setDetailData(null);
    setDetailLoading(true);
    setDetailOpen(true);

    try {
      const res = await fetch(`/api/cases/${caseId}`, { cache: "no-store" });
      const payload = await res.json().catch(() => null);
      if (detailReqIdRef.current !== reqId) return;

      if (!res.ok || !payload) {
        setDetailError(payload?.error || t.common.unknownError);
        return;
      }

      setDetailData(payload as CaseWorkspaceData);
    } catch {
      if (detailReqIdRef.current !== reqId) return;
      setDetailError(t.common.networkError);
    } finally {
      if (detailReqIdRef.current === reqId) {
        setDetailLoading(false);
      }
    }
  }

  function closeCaseDetail() {
    detailReqIdRef.current += 1;
    setDetailOpen(false);
    setDetailData(null);
    setDetailError(null);
    setDetailLoading(false);
    void refreshCaseLists();
  }

  async function handleCreateCase(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setSubmitting(true);

    try {
      const res = await fetch("/api/cases", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, sourcePlatform, rawText }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMessage(data.error || t.common.unknownError);
        return;
      }

      const created = data.caseItem as { id: string; title: string };
      setTitle("");
      setRawText("");
      setSourcePlatform("instagram");
      setDialogOpen(false);
      setGroupFilter("all");
      setCurrentPage(1);
      await refreshCaseLists();
      await openCaseDetail(created.id, created.title, "analisis");
    } catch {
      setErrorMessage(t.common.networkError);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleConfirmDeleteCase(event: FormEvent) {
    event.preventDefault();
    if (!deleteTarget) return;
    setFeedback(null);
    setDeleting(true);

    try {
      const res = await fetch(`/api/cases/${deleteTarget.id}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: deleteReason }),
      });
      const payload = await res.json();
      if (!res.ok) {
        setFeedback({
          tone: "danger",
          text: payload.error || t.common.unknownError,
        });
        return;
      }
      setDeleteTarget(null);
      setDeleteReason("");
      await refreshCaseLists();
      setFeedback({
        tone: "positive",
        text:
          locale === "en"
            ? "Case moved to deleted archive."
            : "Kasus dipindahkan ke arsip terhapus dan tetap tercatat di log audit.",
      });
    } catch {
      setFeedback({ tone: "danger", text: t.common.networkError });
    } finally {
      setDeleting(false);
    }
  }

  async function handleRestoreCase(item: CaseInboxItem) {
    setFeedback(null);
    setRestoringId(item.id);
    try {
      const res = await fetch(`/api/cases/${item.id}/restore`, {
        method: "POST",
      });
      const payload = await res.json();
      if (!res.ok) {
        setFeedback({
          tone: "danger",
          text: payload.error || t.common.unknownError,
        });
        return;
      }
      await refreshCaseLists();
      setFeedback({
        tone: "positive",
        text:
          locale === "en"
            ? `"${item.title}" restored to active list.`
            : `"${item.title}" berhasil dipulihkan ke daftar kasus aktif.`,
      });
    } catch {
      setFeedback({ tone: "danger", text: t.common.networkError });
    } finally {
      setRestoringId(null);
    }
  }

  const formatShortDate = (value: string | Date) =>
    formatWibDate(value, locale, { includeTime: true });

  return (
    <div className="space-y-5">
      {/* Header halaman */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-medium tracking-tight text-[var(--text-primary)] sm:text-[28px]">
            {t.inbox.pageTitle}
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            {organizationName} — {t.inbox.pageDesc}
          </p>
        </div>

        <Button
          onClick={() => {
            setErrorMessage(null);
            setDialogOpen(true);
          }}
        >
          <Plus size={16} strokeWidth={1.5} aria-hidden="true" />
          <span>{t.inbox.addCaseBtn}</span>
        </Button>
      </div>

      {/* Ringkasan KPI bersih 4 kolom */}
      <div className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
        <div className="flex flex-col justify-between gap-2 rounded-[14px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-4 shadow-[var(--shadow-subtle)] sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-[var(--text-muted)]">
              {t.inbox.stats.total}
            </p>
            <Layers
              size={15}
              strokeWidth={1.5}
              className="text-[var(--text-muted)]"
              aria-hidden="true"
            />
          </div>
          <div>
            <p className="font-mono-ui text-3xl font-medium leading-none text-[var(--text-primary)]">
              {counts.total}
            </p>
            <p className="mt-1.5 text-[11px] text-[var(--text-muted)]">
              {showDeletedTab
                ? locale === "en"
                  ? `${counts.deleted} in deleted archive`
                  : `${counts.deleted} di arsip terhapus`
                : organizationName}
            </p>
          </div>
        </div>

        <div className="flex flex-col justify-between gap-2 rounded-[14px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-4 shadow-[var(--shadow-subtle)] sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-[var(--text-muted)]">
              {t.inbox.stats.needAnalysis}
            </p>
            <Search
              size={15}
              strokeWidth={1.5}
              className="text-[var(--accent)]"
              aria-hidden="true"
            />
          </div>
          <div>
            <p className="font-mono-ui text-3xl font-medium leading-none text-[var(--accent)]">
              {counts.awal}
            </p>
            <p className="mt-1.5 text-[11px] text-[var(--text-muted)]">
              {locale === "en"
                ? "Awaiting triage or draft"
                : "Tahap awal / perlu revisi"}
            </p>
          </div>
        </div>

        <div className="flex flex-col justify-between gap-2 rounded-[14px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-4 shadow-[var(--shadow-subtle)] sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-[var(--text-muted)]">
              {t.inbox.tabs.inProgress}
            </p>
            <ClipboardCheck
              size={15}
              strokeWidth={1.5}
              className="text-[var(--warning)]"
              aria-hidden="true"
            />
          </div>
          <div>
            <p className="font-mono-ui text-3xl font-medium leading-none text-[var(--text-primary)]">
              {counts.cek}
            </p>
            <p className="mt-1.5 text-[11px] text-[var(--text-muted)]">
              {locale === "en"
                ? "Checklist & reviewer queue"
                : "Antrean checklist & tinjauan"}
            </p>
          </div>
        </div>

        <div className="flex flex-col justify-between gap-2 rounded-[14px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-4 shadow-[var(--shadow-subtle)] sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-[var(--text-muted)]">
              {t.inbox.stats.readyPublish}
            </p>
            <CheckCircle2
              size={15}
              strokeWidth={1.5}
              className="text-[var(--positive)]"
              aria-hidden="true"
            />
          </div>
          <div>
            <p className="font-mono-ui text-3xl font-medium leading-none text-[var(--positive)]">
              {counts.selesai}
            </p>
            <p className="mt-1.5 text-[11px] text-[var(--text-muted)]">
              {locale === "en"
                ? "Checklist 100% verified"
                : "Checklist 100% terverifikasi"}
            </p>
          </div>
        </div>
      </div>

      {feedback ? (
        <div
          role={feedback.tone === "danger" ? "alert" : "status"}
          className={
            feedback.tone === "danger"
              ? "rounded-[8px] border border-[var(--danger)] bg-[var(--danger-tint)] px-4 py-3 text-sm text-[var(--danger)]"
              : "rounded-[8px] border border-[var(--positive)] bg-[var(--positive-tint)] px-4 py-3 text-sm text-[var(--positive)]"
          }
        >
          {feedback.text}
        </div>
      ) : null}

      {/* Toolbar: Tab tahap + Search + Toggle Filter Lanjutan */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            role="tablist"
            aria-label={t.inbox.tableCols.status}
            className="flex max-w-full overflow-x-auto gap-1 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-1"
          >
            {(
              [
                { id: "all", label: `${t.inbox.tabs.all} (${counts.total})` },
                {
                  id: "awal",
                  label: `${t.inbox.tabs.needAnalysis} (${counts.awal})`,
                },
                {
                  id: "cek",
                  label: `${t.inbox.tabs.inProgress} (${counts.cek})`,
                },
                {
                  id: "selesai",
                  label: `${t.inbox.tabs.readyPublish} (${counts.selesai})`,
                },
                ...(showDeletedTab
                  ? [
                      {
                        id: "deleted" as const,
                        label: `${locale === "en" ? "Deleted" : "Arsip terhapus"} (${counts.deleted})`,
                      },
                    ]
                  : []),
              ] satisfies Array<{ id: GroupTab; label: string }>
            ).map((tab) => {
              const active = groupFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setGroupFilter(tab.id);
                    setCurrentPage(1);
                  }}
                  className={cn(
                    "min-h-9 shrink-0 rounded-[7px] px-3 text-xs font-medium whitespace-nowrap transition-[color,background-color] duration-150 ease-[var(--ease-ui)] cursor-pointer",
                    active
                      ? "bg-[var(--bg-raised)] text-[var(--text-primary)]"
                      : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]",
                  )}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            <div className="relative min-w-0 flex-1 sm:w-72 sm:flex-none md:w-80">
              <Search
                size={15}
                strokeWidth={1.5}
                className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[var(--text-muted)]"
                aria-hidden="true"
              />
              <input
                type="search"
                aria-label={t.common.search}
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder={
                  locale === "en"
                    ? "Search title, excerpt, or user..."
                    : "Cari judul, cuplikan, atau staf..."
                }
                className="ui-input pl-9"
              />
            </div>

            <Button
              variant={showFilters || activeFilterChips.length > 0 ? "primary" : "secondary"}
              size="sm"
              onClick={() => setShowFilters((v) => !v)}
              aria-expanded={showFilters}
            >
              <SlidersHorizontal size={14} strokeWidth={1.5} aria-hidden="true" />
              <span>{locale === "en" ? "Filters" : "Filter"}</span>
              {activeFilterChips.length > 0 ? (
                <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--bg-card)]/20 px-1 font-mono-ui text-[10px]">
                  {activeFilterChips.length}
                </span>
              ) : null}
            </Button>
          </div>
        </div>

        {/* Panel Filter Lanjutan */}
        {showFilters ? (
          <div className="rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="space-y-1">
                <label
                  htmlFor="filter-platform"
                  className="block text-[11px] font-medium text-[var(--text-muted)]"
                >
                  {t.inbox.tableCols.platform}
                </label>
                <SelectBox
                  id="filter-platform"
                  value={platformFilter}
                  searchable="auto"
                  onChange={(val) => {
                    setPlatformFilter(val);
                    setCurrentPage(1);
                  }}
                  options={[
                    { value: "all", label: t.common.filterAll },
                    ...Object.entries(t.platforms).map(([key, label]) => ({
                      value: key,
                      label,
                    })),
                  ]}
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="filter-status"
                  className="block text-[11px] font-medium text-[var(--text-muted)]"
                >
                  {locale === "en" ? "Exact status" : "Status detail"}
                </label>
                <SelectBox
                  id="filter-status"
                  value={statusFilter}
                  searchable="auto"
                  onChange={(val) => {
                    setStatusFilter(val);
                    setCurrentPage(1);
                  }}
                  options={[
                    { value: "all", label: t.common.filterAll },
                    ...Object.entries(t.statuses.case).map(([key, label]) => ({
                      value: key,
                      label,
                    })),
                  ]}
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="filter-risk"
                  className="block text-[11px] font-medium text-[var(--text-muted)]"
                >
                  {t.inbox.tableCols.risk}
                </label>
                <SelectBox
                  id="filter-risk"
                  value={riskFilter}
                  searchable="auto"
                  onChange={(val) => {
                    setRiskFilter(val);
                    setCurrentPage(1);
                  }}
                  options={[
                    { value: "all", label: t.common.filterAll },
                    { value: "none", label: t.inbox.pendingAnalysisShort },
                    ...(["rendah", "sedang", "tinggi", "ekstrem"] as const).map(
                      (code) => ({
                        value: code,
                        label: resolveAnalysisParameterDisplay(
                          analysisParameters,
                          "risk_level",
                          code,
                          locale,
                          t.statuses.risk[code] ?? code,
                        ).label,
                      }),
                    ),
                  ]}
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="filter-nve"
                  className="block text-[11px] font-medium text-[var(--text-muted)]"
                >
                  {locale === "en" ? "NVE indication" : "Indikasi NVE"}
                </label>
                <SelectBox
                  id="filter-nve"
                  value={nveFilter}
                  onChange={(val) => {
                    setNveFilter(val as "all" | "yes" | "no");
                    setCurrentPage(1);
                  }}
                  options={[
                    { value: "all", label: t.common.filterAll },
                    {
                      value: "yes",
                      label:
                        locale === "en"
                          ? "NVE detected"
                          : "Ada indikasi NVE",
                    },
                    {
                      value: "no",
                      label:
                        locale === "en" ? "No NVE" : "Tanpa indikasi NVE",
                    },
                  ]}
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="filter-checklist"
                  className="block text-[11px] font-medium text-[var(--text-muted)]"
                >
                  Checklist
                </label>
                <SelectBox
                  id="filter-checklist"
                  value={checklistFilter}
                  onChange={(val) => {
                    setChecklistFilter(
                      val as "all" | "complete" | "incomplete",
                    );
                    setCurrentPage(1);
                  }}
                  options={[
                    { value: "all", label: t.common.filterAll },
                    {
                      value: "complete",
                      label:
                        locale === "en" ? "Complete (100%)" : "Lengkap (100%)",
                    },
                    {
                      value: "incomplete",
                      label: locale === "en" ? "Incomplete" : "Belum lengkap",
                    },
                  ]}
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="filter-creator"
                  className="block text-[11px] font-medium text-[var(--text-muted)]"
                >
                  {locale === "en" ? "Created by" : "Dibuat oleh"}
                </label>
                <SelectBox
                  id="filter-creator"
                  value={creatorFilter}
                  searchable="auto"
                  searchThreshold={5}
                  onChange={(val) => {
                    setCreatorFilter(val);
                    setCurrentPage(1);
                  }}
                  options={[
                    { value: "all", label: t.common.filterAll },
                    ...creatorOptions.map((c) => ({
                      value: c.id,
                      label: c.name,
                    })),
                  ]}
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="filter-reviewer"
                  className="block text-[11px] font-medium text-[var(--text-muted)]"
                >
                  Reviewer
                </label>
                <SelectBox
                  id="filter-reviewer"
                  value={reviewerFilter}
                  searchable="auto"
                  searchThreshold={5}
                  onChange={(val) => {
                    setReviewerFilter(val);
                    setCurrentPage(1);
                  }}
                  options={[
                    { value: "all", label: t.common.filterAll },
                    {
                      value: "unassigned",
                      label:
                        locale === "en" ? "Unassigned" : "Belum ditugaskan",
                    },
                    ...reviewerOptions.map((r) => ({
                      value: r.id,
                      label: r.name,
                    })),
                  ]}
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <label
                    htmlFor="filter-date-from"
                    className="block text-[11px] font-medium text-[var(--text-muted)]"
                  >
                    {locale === "en" ? "From date" : "Dari tanggal"}
                  </label>
                  <input
                    id="filter-date-from"
                    type="date"
                    value={dateFrom}
                    onChange={(e) => {
                      setDateFrom(e.target.value);
                      setCurrentPage(1);
                    }}
                    className="ui-input text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <label
                    htmlFor="filter-date-to"
                    className="block text-[11px] font-medium text-[var(--text-muted)]"
                  >
                    {locale === "en" ? "To date" : "Sampai"}
                  </label>
                  <input
                    id="filter-date-to"
                    type="date"
                    value={dateTo}
                    onChange={(e) => {
                      setDateTo(e.target.value);
                      setCurrentPage(1);
                    }}
                    className="ui-input text-xs"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="filter-sort"
                  className="block text-[11px] font-medium text-[var(--text-muted)]"
                >
                  {locale === "en" ? "Sort by" : "Urutkan"}
                </label>
                <SelectBox
                  id="filter-sort"
                  value={sortBy}
                  onChange={(val) => setSortBy(val as SortOption)}
                  options={[
                    {
                      value: "updated_desc",
                      label:
                        locale === "en"
                          ? "Newest updated"
                          : "Terbaru diperbarui",
                    },
                    {
                      value: "updated_asc",
                      label:
                        locale === "en"
                          ? "Oldest updated"
                          : "Terlama diperbarui",
                    },
                    {
                      value: "created_desc",
                      label:
                        locale === "en" ? "Newest created" : "Terbaru dibuat",
                    },
                    {
                      value: "title_asc",
                      label: locale === "en" ? "Title A–Z" : "Judul A–Z",
                    },
                    {
                      value: "risk_desc",
                      label:
                        locale === "en" ? "Highest risk" : "Risiko tertinggi",
                    },
                  ]}
                />
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-3">
              <p className="text-xs text-[var(--text-muted)]">
                {locale === "en"
                  ? `${filtered.length} matching records`
                  : `${filtered.length} kasus cocok dengan filter`}
              </p>
              <Button variant="secondary" size="sm" onClick={resetAllFilters}>
                <X size={13} strokeWidth={1.5} aria-hidden="true" />
                <span>{locale === "en" ? "Reset filters" : "Reset filter"}</span>
              </Button>
            </div>
          </div>
        ) : null}

        {/* Chips filter aktif */}
        {activeFilterChips.length > 0 ? (
          <div className="flex flex-wrap items-center gap-1.5">
            {activeFilterChips.map((chip) => (
              <button
                key={chip.key}
                type="button"
                onClick={chip.onClear}
                className="inline-flex items-center gap-1 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <span>{chip.label}</span>
                <X size={11} strokeWidth={1.75} aria-hidden="true" />
              </button>
            ))}
            <button
              type="button"
              onClick={resetAllFilters}
              className="px-2 py-1 text-[11px] font-medium text-[var(--accent)] hover:underline cursor-pointer"
            >
              {locale === "en" ? "Clear all" : "Hapus semua"}
            </button>
          </div>
        ) : null}
      </div>

      {/* Tabel daftar kasus bersih, anti-overlap & paginated */}
      {baseItems.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-start gap-4 py-10">
            <p className="max-w-2xl text-sm leading-6 text-[var(--text-secondary)]">
              {isDeletedTab
                ? locale === "en"
                  ? "No soft-deleted cases in the archive."
                  : "Belum ada kasus di arsip terhapus."
                : t.inbox.emptyAll}
            </p>
            {!isDeletedTab ? (
              <Button
                onClick={() => {
                  setErrorMessage(null);
                  setDialogOpen(true);
                }}
              >
                <Plus size={16} strokeWidth={1.5} aria-hidden="true" />
                <span>{t.inbox.addCaseBtn}</span>
              </Button>
            ) : null}
          </CardContent>
        </Card>
      ) : filtered.length === 0 ? (
        <Card>
          <CardContent className="flex flex-wrap items-center justify-between gap-3 py-8 text-sm text-[var(--text-secondary)]">
            <span>{t.inbox.searchEmpty}</span>
            <Button variant="secondary" size="sm" onClick={resetAllFilters}>
              {locale === "en" ? "Reset filters" : "Reset filter"}
            </Button>
          </CardContent>
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <div
            tabIndex={0}
            role="region"
            aria-label={t.inbox.pageTitle}
            className="data-table-wrapper"
          >
            <table className="data-table data-table-responsive sm:min-w-[1080px] table-fixed">
              <caption className="visually-hidden">
                {t.inbox.pageTitle} — {organizationName}
              </caption>
              <thead>
                <tr>
                  <th scope="col" className="w-[28%]">
                    {t.inbox.tableCols.caseItem}
                  </th>
                  <th scope="col" className="w-[26%]">
                    {t.inbox.tableCols.status}
                  </th>
                  <th scope="col" className="w-[15%]">
                    {t.inbox.tableCols.risk} &amp; Checklist
                  </th>
                  <th scope="col" className="w-[19%]">
                    {locale === "en" ? "Audit Trail" : "Riwayat Audit"}
                  </th>
                  <th scope="col" className="w-[12%] text-right">
                    {t.inbox.tableCols.action}
                  </th>
                </tr>
              </thead>
              <tbody>
                {paginatedItems.map((item) => {
                  const style = STATUS_STYLE[item.status] ?? {
                    tone: "neutral" as const,
                    group: "awal" as const,
                  };
                  const statusLabel = t.statuses.case[item.status] ?? item.status;
                  const checklistReady =
                    item.checklistTotal > 0 &&
                    item.checklistDone >= item.checklistTotal;
                  const checklistPct =
                    item.checklistTotal > 0
                      ? Math.min(
                          100,
                          Math.round(
                            (item.checklistDone / item.checklistTotal) * 100,
                          ),
                        )
                      : 0;
                  const miniStages = getMiniStages(item, t.inbox.stageStepShort);

                  return (
                    <tr key={item.id}>
                      {/* Kolom 1: Judul, cuplikan, dan platform */}
                      <th
                        scope="row"
                        data-label={t.inbox.tableCols.caseItem}
                        className="font-normal"
                      >
                        {isDeletedTab ? (
                          <p className="line-clamp-1 font-medium text-[var(--text-primary)]">
                            {item.title}
                          </p>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              void openCaseDetail(item.id, item.title)
                            }
                            className="line-clamp-1 w-full text-left font-medium text-[var(--text-primary)] hover:text-[var(--accent)] hover:underline cursor-pointer"
                            title={item.title}
                          >
                            {item.title}
                          </button>
                        )}
                        <p className="mt-1 line-clamp-2 break-words text-xs leading-5 text-[var(--text-secondary)]">
                          {item.redactedText}
                        </p>
                        <div className="mt-2 flex flex-wrap items-center gap-1.5">
                          <Badge tone="neutral" className="text-[11px]">
                            {t.platforms[item.sourcePlatform] ??
                              item.sourcePlatform}
                          </Badge>
                        </div>
                      </th>

                      {/* Kolom 2: Pipeline 4 tahap satu baris (tanpa wrap & tanpa dash gantung) */}
                      <td data-label={t.inbox.tableCols.status}>
                        <div className="space-y-2">
                          <div className="inline-flex max-w-full flex-nowrap items-center gap-1 overflow-x-auto rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-page)] p-1">
                            {miniStages.map((stage) => {
                              const pill = (
                                <span
                                  className={cn(
                                    "inline-flex h-6 shrink-0 items-center gap-1 rounded-[5px] px-1.5 text-[11px] font-medium whitespace-nowrap",
                                    stage.state === "done"
                                      ? "bg-[var(--positive-tint)] text-[var(--positive)]"
                                      : stage.state === "attention"
                                        ? "bg-[var(--danger-tint)] text-[var(--danger)]"
                                        : stage.state === "current"
                                          ? "bg-[var(--accent-tint)] text-[var(--accent)]"
                                          : "text-[var(--text-muted)]",
                                  )}
                                >
                                  {stage.state === "done" ? (
                                    <Check
                                      size={10}
                                      strokeWidth={2.2}
                                      aria-hidden="true"
                                    />
                                  ) : null}
                                  <span>{stage.label}</span>
                                </span>
                              );

                              if (isDeletedTab) {
                                return <div key={stage.step}>{pill}</div>;
                              }

                              return (
                                <button
                                  key={stage.step}
                                  type="button"
                                  title={`${stage.label} — ${item.title}`}
                                  aria-label={`${stage.label} — ${item.title}`}
                                  onClick={() =>
                                    void openCaseDetail(
                                      item.id,
                                      item.title,
                                      stage.step,
                                    )
                                  }
                                  className="shrink-0 rounded-[5px] transition-[opacity] duration-150 ease-[var(--ease-ui)] hover:opacity-80 cursor-pointer"
                                >
                                  {pill}
                                </button>
                              );
                            })}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            {isDeletedTab ? (
                              <Badge tone="danger">
                                {locale === "en" ? "Deleted" : "Dihapus"}
                              </Badge>
                            ) : (
                              <Badge tone={style.tone}>{statusLabel}</Badge>
                            )}
                            {item.assignedReviewerName ? (
                              <Badge tone="accent" className="text-[11px]">
                                <UserCheck size={11} strokeWidth={1.75} aria-hidden="true" />
                                <span className="truncate max-w-[140px]">
                                  {item.assignedReviewerName}
                                </span>
                              </Badge>
                            ) : null}
                          </div>
                        </div>
                      </td>

                      {/* Kolom 3: Risiko & progres checklist */}
                      <td data-label={`${t.inbox.tableCols.risk} & Checklist`}>
                        <div className="space-y-2">
                          <div className="flex flex-wrap items-center gap-1">
                            {item.riskLevel ? (
                              <>
                                {(() => {
                                  const riskMeta = resolveAnalysisParameterDisplay(
                                    analysisParameters,
                                    "risk_level",
                                    item.riskLevel,
                                    locale,
                                    t.statuses.risk[item.riskLevel] ??
                                      item.riskLevel,
                                    RISK_TONE[item.riskLevel] ?? "positive",
                                  );
                                  return (
                                    <Badge tone={riskMeta.tone}>
                                      {riskMeta.label}
                                    </Badge>
                                  );
                                })()}
                                {item.nveIndication ? (
                                  <Badge tone="danger">
                                    {t.inbox.nveShortBadge}
                                  </Badge>
                                ) : null}
                              </>
                            ) : (
                              <span className="text-xs text-[var(--text-muted)]">
                                {t.inbox.pendingAnalysisShort}
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-2">
                            <div className="h-1.5 w-14 overflow-hidden rounded-full bg-[var(--bg-raised)]">
                              <div
                                className={cn(
                                  "h-full rounded-full",
                                  checklistReady
                                    ? "bg-[var(--positive)]"
                                    : "bg-[var(--accent)]",
                                )}
                                style={{ width: `${checklistPct}%` }}
                              />
                            </div>
                            <span
                              className={cn(
                                "font-mono-ui text-[11px] font-medium",
                                checklistReady
                                  ? "text-[var(--positive)]"
                                  : "text-[var(--text-secondary)]",
                              )}
                            >
                              {item.checklistDone}/{item.checklistTotal}
                            </span>
                          </div>
                        </div>
                      </td>

                      {/* Kolom 4: Informasi Audit (createdAt, createdBy, updatedAt, updatedBy) */}
                      <td data-label={locale === "en" ? "Audit Trail" : "Riwayat Audit"}>
                        <div className="space-y-1.5 text-[11px] leading-4">
                          <div className="min-w-0">
                            <span className="text-[var(--text-muted)]">
                              {locale === "en" ? "Created" : "Dibuat"}:{" "}
                            </span>
                            <span className="font-mono-ui text-[var(--text-secondary)]">
                              {formatShortDate(item.createdAt)}
                            </span>
                            <p className="truncate text-[var(--text-primary)]">
                              {item.createdByName}
                            </p>
                          </div>
                          {isDeletedTab && item.deletedAt ? (
                            <div className="min-w-0 border-t border-[var(--border-hairline)] pt-1">
                              <span className="text-[var(--danger)]">
                                {locale === "en" ? "Deleted" : "Dihapus"}:{" "}
                              </span>
                              <span className="font-mono-ui text-[var(--text-secondary)]">
                                {formatShortDate(item.deletedAt)}
                              </span>
                              <p className="truncate text-[var(--text-primary)]">
                                {item.deletedByName || "Staf LSM"}
                              </p>
                            </div>
                          ) : (
                            <div className="min-w-0 border-t border-[var(--border-hairline)] pt-1">
                              <span className="text-[var(--text-muted)]">
                                {locale === "en" ? "Updated" : "Diubah"}:{" "}
                              </span>
                              <span className="font-mono-ui text-[var(--text-secondary)]">
                                {formatShortDate(item.updatedAt)}
                              </span>
                              <p className="truncate text-[var(--text-primary)]">
                                {item.updatedByName}
                              </p>
                            </div>
                          )}
                        </div>
                      </td>

                      {/* Kolom 5: Tindakan + Soft Delete / Restore */}
                      <td
                        data-label={t.inbox.tableCols.action}
                        className="whitespace-nowrap text-right"
                      >
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {isDeletedTab ? (
                            item.canRestore ? (
                              <Button
                                size="sm"
                                disabled={restoringId === item.id}
                                onClick={() => void handleRestoreCase(item)}
                              >
                                <ArchiveRestore
                                  size={13}
                                  strokeWidth={1.5}
                                  aria-hidden="true"
                                />
                                <span>
                                  {locale === "en" ? "Restore" : "Pulihkan"}
                                </span>
                              </Button>
                            ) : null
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  void openCaseDetail(item.id, item.title)
                                }
                                className="inline-flex h-8 items-center gap-1 rounded-[7px] border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2.5 text-xs font-medium text-[var(--text-primary)] transition-[color,background-color,border-color] duration-150 ease-[var(--ease-ui)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-raised)] cursor-pointer"
                              >
                                <span>{locale === "en" ? "Open" : "Detail"}</span>
                                <ArrowRight
                                  size={12}
                                  strokeWidth={1.5}
                                  aria-hidden="true"
                                />
                              </button>

                              {item.canDelete ? (
                                <button
                                  type="button"
                                  aria-label={
                                    locale === "en"
                                      ? `Delete ${item.title}`
                                      : `Hapus ${item.title}`
                                  }
                                  title={
                                    locale === "en"
                                      ? "Move to archive"
                                      : "Hapus ke arsip"
                                  }
                                  onClick={() => {
                                    setDeleteReason("");
                                    setDeleteTarget(item);
                                  }}
                                  className="inline-flex h-8 w-8 items-center justify-center rounded-[7px] border border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-muted)] transition-[color,background-color,border-color] duration-150 ease-[var(--ease-ui)] hover:border-[var(--danger)] hover:bg-[var(--danger-tint)] hover:text-[var(--danger)] cursor-pointer"
                                >
                                  <Trash2
                                    size={13}
                                    strokeWidth={1.5}
                                    aria-hidden="true"
                                  />
                                </button>
                              ) : null}
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Bilah paginasi */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-hairline)] bg-[var(--bg-page)]/50 px-4 py-3">
            <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--text-muted)]">
              <span className="font-mono-ui">
                {locale === "en"
                  ? `Showing ${pageStartIdx + 1}–${Math.min(pageStartIdx + pageSize, filtered.length)} of ${filtered.length}`
                  : `Menampilkan ${pageStartIdx + 1}–${Math.min(pageStartIdx + pageSize, filtered.length)} dari ${filtered.length}`}
              </span>
              <div className="inline-flex items-center gap-1.5">
                <span id="inbox-per-page-label">
                  {locale === "en" ? "Per page" : "Per halaman"}
                </span>
                <SelectBox
                  ariaLabelledBy="inbox-per-page-label"
                  size="sm"
                  className="w-24"
                  buttonClassName="font-mono-ui text-xs tabular-nums"
                  value={String(pageSize)}
                  onChange={(val) => {
                    setPageSize(Number(val));
                    setCurrentPage(1);
                  }}
                  options={[
                    { value: "10", label: "10" },
                    { value: "20", label: "20" },
                    { value: "50", label: "50" },
                  ]}
                />
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                aria-label={t.common.previous}
                className="inline-flex h-8 w-8 items-center justify-center rounded-[7px] border border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft size={14} strokeWidth={1.5} aria-hidden="true" />
              </button>
              <span className="px-2 font-mono-ui text-xs text-[var(--text-primary)]">
                {safePage} / {totalPages}
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() =>
                  setCurrentPage((p) => Math.min(totalPages, p + 1))
                }
                aria-label={t.common.next}
                className="inline-flex h-8 w-8 items-center justify-center rounded-[7px] border border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] disabled:opacity-40 cursor-pointer"
              >
                <ChevronRight size={14} strokeWidth={1.5} aria-hidden="true" />
              </button>
            </div>
          </div>
        </Card>
      )}

      {/* Popup Dialog Form: Kasus Baru */}
      <ModalDialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        title={t.inbox.modalTitle}
        description={t.inbox.modalDesc}
        size="lg"
      >
        <form onSubmit={handleCreateCase} className="space-y-4">
          <PrivacyNotice />

          {errorMessage ? (
            <div
              role="alert"
              className="rounded-[8px] border border-[var(--danger)] bg-[var(--danger-tint)] px-3 py-2.5 text-sm text-[var(--danger)]"
            >
              {errorMessage}
            </div>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5 sm:col-span-2">
              <label
                htmlFor="modal-case-title"
                className="block text-sm font-medium text-[var(--text-primary)]"
              >
                {t.inbox.caseTitleLabel}
              </label>
              <input
                id="modal-case-title"
                type="text"
                autoFocus
                required
                minLength={3}
                maxLength={160}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={t.inbox.caseTitlePlaceholder}
                className="ui-input"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="modal-case-platform"
                className="block text-sm font-medium text-[var(--text-primary)]"
              >
                {t.inbox.sourcePlatformLabel}
              </label>
              <SelectBox
                id="modal-case-platform"
                value={sourcePlatform}
                searchable="auto"
                onChange={setSourcePlatform}
                options={[
                  { value: "instagram", label: t.platforms.instagram },
                  { value: "tiktok", label: t.platforms.tiktok },
                  { value: "facebook", label: t.platforms.facebook },
                  { value: "x", label: t.platforms.x },
                  { value: "whatsapp", label: t.platforms.whatsapp },
                  { value: "lainnya", label: t.platforms.lainnya },
                ]}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="modal-case-raw"
              className="block text-sm font-medium text-[var(--text-primary)]"
            >
              {t.inbox.rawTextLabel}
            </label>
            <p className="text-xs text-[var(--text-muted)]">
              {t.inbox.rawTextHelper}
            </p>
            <textarea
              id="modal-case-raw"
              rows={7}
              required
              minLength={10}
              maxLength={8000}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder={t.inbox.rawTextPlaceholder}
              className="ui-textarea"
            />
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--border-hairline)] pt-4">
            <Button
              variant="secondary"
              onClick={() => setDialogOpen(false)}
              disabled={submitting}
            >
              {t.common.cancel}
            </Button>
            <Button type="submit" disabled={submitting}>
              <span>
                {submitting ? t.inbox.submittingBtn : t.inbox.submitBtn}
              </span>
              <ArrowRight size={15} strokeWidth={1.5} aria-hidden="true" />
            </Button>
          </div>
        </form>
      </ModalDialog>

      {/* Popup Dialog Konfirmasi Hapus Kasus (Soft Delete) */}
      <ModalDialog
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        title={locale === "en" ? "Archive / delete case?" : "Hapus kasus ke arsip?"}
        description={
          deleteTarget
            ? locale === "en"
              ? `"${deleteTarget.title}" will be soft-deleted and hidden from active lists and MEL counts. Authorized admins or creators can restore it.`
              : `"${deleteTarget.title}" akan di-soft-delete dan disembunyikan dari daftar aktif serta hitungan MEL. Riwayat audit tetap terjaga dan dapat dipulihkan dari tab Arsip terhapus.`
            : undefined
        }
        size="sm"
      >
        <form onSubmit={handleConfirmDeleteCase} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="case-delete-reason"
              className="block text-sm font-medium text-[var(--text-primary)]"
            >
              {locale === "en"
                ? "Reason (optional)"
                : "Alasan penghapusan (opsional)"}
            </label>
            <textarea
              id="case-delete-reason"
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
              onClick={() => setDeleteTarget(null)}
              disabled={deleting}
            >
              {t.common.cancel}
            </Button>
            <Button
              type="submit"
              disabled={deleting}
              className="bg-[var(--danger)] text-white hover:opacity-90"
            >
              <Trash2 size={14} strokeWidth={1.5} aria-hidden="true" />
              <span>
                {deleting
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

      {/* Popup Dialog Interaktif: Detail & Alur Kerja 4 Tahap */}
      <ModalDialog
        open={detailOpen}
        onClose={closeCaseDetail}
        title={detailData?.caseItem.title || detailTitle}
        size="full"
        headerActions={
          detailCaseId ? (
            <Link
              href={`/kasus/${detailCaseId}`}
              className="inline-flex h-9 items-center gap-1.5 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-page)] px-3 text-xs font-medium text-[var(--text-secondary)] transition-[color,background-color,border-color] duration-150 ease-[var(--ease-ui)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
            >
              <ExternalLink size={14} strokeWidth={1.5} aria-hidden="true" />
              <span className="hidden sm:inline">
                {t.inbox.openFullPageBtn}
              </span>
            </Link>
          ) : undefined
        }
      >
        {detailLoading ? (
          <div className="flex min-h-[260px] flex-col items-center justify-center gap-3 text-sm text-[var(--text-secondary)]">
            <Loader2
              size={22}
              strokeWidth={1.5}
              className="animate-spin text-[var(--accent)]"
              aria-hidden="true"
            />
            <span>{t.inbox.loadingWorkspace}</span>
          </div>
        ) : detailError ? (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-[10px] border border-[var(--danger)] bg-[var(--danger-tint)] px-4 py-3 text-sm text-[var(--danger)]"
          >
            <AlertTriangle
              size={18}
              strokeWidth={1.5}
              className="mt-0.5 shrink-0"
              aria-hidden="true"
            />
            <span>{detailError}</span>
          </div>
        ) : detailData ? (
          <CaseWorkspace
            key={`${detailData.caseItem.id}-${detailInitialStep ?? "auto"}`}
            initialData={detailData}
            userRole={userRole}
            embedded
            initialStep={detailInitialStep}
            onCaseUpdated={refreshCaseLists}
            onCaseDeleted={closeCaseDetail}
          />
        ) : null}
      </ModalDialog>
    </div>
  );
}
