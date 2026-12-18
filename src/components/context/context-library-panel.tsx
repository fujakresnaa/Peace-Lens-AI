"use client";

import {
  ArchiveRestore,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Database,
  Download,
  Eye,
  FileText,
  FileUp,
  Loader2,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  X,
} from "lucide-react";
import { useMemo, useState, type DragEvent, type FormEvent, type ReactNode } from "react";
import type { AppRole } from "@/lib/session";
import { useI18n } from "@/components/layout/i18n-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ModalDialog } from "@/components/ui/modal-dialog";
import { SelectBox } from "@/components/ui/select-box";
import { cn, formatWibDate } from "@/lib/utils";

export interface ContextDocRow {
  id: string;
  organizationId: string;
  title: string;
  source: string;
  validatorName: string | null;
  validatedAt: string | Date | null;
  status: "draft" | "validated";
  mimeType: string;
  fileExt?: string;
  chunkCount?: number;
  indexedAt?: string | Date | null;
  uploadedBy?: string;
  uploadedByName?: string;
  deletedAt?: string | Date | null;
  deletedByName?: string | null;
  canDelete?: boolean;
  canRestore?: boolean;
  createdAt: string | Date;
}

interface PreviewPayload {
  id: string;
  title: string;
  source: string;
  status: "draft" | "validated";
  ext: string;
  mimeType: string;
  sizeBytes: number;
  previewMode: "pdf" | "csv" | "markdown" | "docx" | "text";
  extractedText: string;
  truncated: boolean;
  reconstructedFromChunks?: boolean;
  csvData?: {
    headers: string[];
    rows: string[][];
    truncated: boolean;
  };
  inlineUrl: string;
  downloadUrl: string;
}

type FilterStatus = "all" | "validated" | "draft" | "deleted";
type OwnershipFilter = "all" | "own" | "coalition";
type SortOrder = "newest" | "oldest" | "chunks_desc" | "title_asc";

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function renderSafeMarkdownBlocks(content: string): ReactNode[] {
  const lines = content.split(/\r?\n/);
  const blocks: ReactNode[] = [];
  let listItems: string[] = [];

  const flushList = (keyBase: number) => {
    if (listItems.length === 0) return;
    blocks.push(
      <ul
        key={`ul-${keyBase}`}
        className="list-disc space-y-1 pl-5 text-sm leading-6 text-[var(--text-secondary)]"
      >
        {listItems.map((item, idx) => (
          <li key={idx}>{item}</li>
        ))}
      </ul>,
    );
    listItems = [];
  };

  lines.forEach((rawLine, idx) => {
    const line = rawLine.trim();
    if (!line) {
      flushList(idx);
      return;
    }
    if (line.startsWith("- ") || line.startsWith("* ")) {
      listItems.push(line.slice(2));
      return;
    }
    flushList(idx);
    if (line.startsWith("# ")) {
      blocks.push(
        <h2
          key={idx}
          className="pt-2 text-lg font-medium text-[var(--text-primary)]"
        >
          {line.slice(2)}
        </h2>,
      );
    } else if (line.startsWith("## ")) {
      blocks.push(
        <h3
          key={idx}
          className="pt-1.5 text-base font-medium text-[var(--text-primary)]"
        >
          {line.slice(3)}
        </h3>,
      );
    } else if (line.startsWith("### ")) {
      blocks.push(
        <h4
          key={idx}
          className="pt-1 text-sm font-medium text-[var(--text-primary)]"
        >
          {line.slice(4)}
        </h4>,
      );
    } else {
      blocks.push(
        <p key={idx} className="text-sm leading-6 text-[var(--text-secondary)]">
          {line}
        </p>,
      );
    }
  });
  flushList(lines.length);
  return blocks;
}

export function ContextLibraryPanel({
  initialDocuments,
  initialDeletedDocuments = [],
  userRole,
  userName,
  userOrganizationId,
}: {
  initialDocuments: ContextDocRow[];
  initialDeletedDocuments?: ContextDocRow[];
  userRole: AppRole;
  userName: string;
  userOrganizationId: string;
}) {
  const { locale, t } = useI18n();
  const [documents, setDocuments] = useState<ContextDocRow[]>(initialDocuments);
  const [deletedDocuments, setDeletedDocuments] = useState<ContextDocRow[]>(
    initialDeletedDocuments,
  );

  // Filter & sort states (single unified filter bar)
  const [filterStatus, setFilterStatus] = useState<FilterStatus>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [showFilters, setShowFilters] = useState(false);
  const [extFilter, setExtFilter] = useState("all");
  const [ownershipFilter, setOwnershipFilter] = useState<OwnershipFilter>("all");
  const [uploaderFilter, setUploaderFilter] = useState("all");
  const [sortOrder, setSortOrder] = useState<SortOrder>("newest");
  const [pageSize, setPageSize] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);

  // Upload dialog states
  const [uploadOpen, setUploadOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [source, setSource] = useState("");
  const [validatorName, setValidatorName] = useState("");
  const [textContent, setTextContent] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [busyDocId, setBusyDocId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    tone: "positive" | "danger";
    text: string;
  } | null>(null);

  // Preview dialog states
  const [previewDoc, setPreviewDoc] = useState<ContextDocRow | null>(null);
  const [previewData, setPreviewData] = useState<PreviewPayload | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [previewTab, setPreviewTab] = useState<"native" | "extracted">("native");

  // Delete confirmation modal states
  const [deleteTarget, setDeleteTarget] = useState<ContextDocRow | null>(null);
  const [deleteReason, setDeleteReason] = useState("");
  const [deleting, setDeleting] = useState(false);

  const canValidate = userRole === "admin" || userRole === "reviewer";
  const validatedCount = documents.filter((d) => d.status === "validated").length;
  const draftCount = documents.filter((d) => d.status === "draft").length;
  const validatedChunksCount = useMemo(
    () =>
      documents
        .filter((d) => d.status === "validated")
        .reduce((sum, d) => sum + (d.chunkCount ?? 0), 0),
    [documents],
  );
  const validatedPct =
    documents.length > 0
      ? Math.round((validatedCount / documents.length) * 100)
      : 0;
  const isDeletedTab = filterStatus === "deleted";

  const uploaderOptions = useMemo(() => {
    const names = new Set<string>();
    for (const d of [...documents, ...deletedDocuments]) {
      if (d.uploadedByName?.trim()) {
        names.add(d.uploadedByName.trim());
      }
    }
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [documents, deletedDocuments]);

  const filteredDocs = useMemo(() => {
    const base = isDeletedTab
      ? deletedDocuments
      : documents.filter((d) =>
          filterStatus === "all" ? true : d.status === filterStatus,
        );

    const matched = base.filter((doc) => {
      const ext = (doc.fileExt || ".txt").toLowerCase();
      if (extFilter !== "all" && ext !== extFilter) return false;
      if (ownershipFilter === "own" && doc.organizationId !== userOrganizationId) {
        return false;
      }
      if (
        ownershipFilter === "coalition" &&
        doc.organizationId === userOrganizationId
      ) {
        return false;
      }
      if (
        uploaderFilter !== "all" &&
        (doc.uploadedByName ?? "") !== uploaderFilter
      ) {
        return false;
      }
      const q = searchQuery.trim().toLowerCase();
      if (!q) return true;
      return (
        doc.title.toLowerCase().includes(q) ||
        doc.source.toLowerCase().includes(q) ||
        (doc.validatorName ?? "").toLowerCase().includes(q) ||
        (doc.uploadedByName ?? "").toLowerCase().includes(q)
      );
    });

    return [...matched].sort((a, b) => {
      if (sortOrder === "title_asc") {
        return a.title.localeCompare(b.title);
      }
      if (sortOrder === "chunks_desc") {
        return (b.chunkCount ?? 0) - (a.chunkCount ?? 0);
      }
      const timeA = new Date(
        isDeletedTab ? a.deletedAt || a.createdAt : a.validatedAt || a.createdAt,
      ).getTime();
      const timeB = new Date(
        isDeletedTab ? b.deletedAt || b.createdAt : b.validatedAt || b.createdAt,
      ).getTime();
      return sortOrder === "oldest" ? timeA - timeB : timeB - timeA;
    });
  }, [
    deletedDocuments,
    documents,
    extFilter,
    filterStatus,
    isDeletedTab,
    ownershipFilter,
    searchQuery,
    sortOrder,
    uploaderFilter,
    userOrganizationId,
  ]);

  const activeFilterCount =
    (extFilter !== "all" ? 1 : 0) +
    (ownershipFilter !== "all" ? 1 : 0) +
    (uploaderFilter !== "all" ? 1 : 0);

  const activeFilterChips = useMemo(() => {
    const chips: Array<{ key: string; label: string; onClear: () => void }> = [];
    if (extFilter !== "all") {
      chips.push({
        key: "ext",
        label: `${locale === "en" ? "Format" : "Format"}: ${extFilter.toUpperCase()}`,
        onClear: () => {
          setExtFilter("all");
          setCurrentPage(1);
        },
      });
    }
    if (ownershipFilter !== "all") {
      chips.push({
        key: "ownership",
        label:
          ownershipFilter === "own"
            ? locale === "en"
              ? "Scope: My NGO"
              : "Cakupan: Milik LSM"
            : locale === "en"
              ? "Scope: Other NGOs"
              : "Cakupan: Lintas LSM",
        onClear: () => {
          setOwnershipFilter("all");
          setCurrentPage(1);
        },
      });
    }
    if (uploaderFilter !== "all") {
      chips.push({
        key: "uploader",
        label: `${locale === "en" ? "Uploader" : "Pengunggah"}: ${uploaderFilter}`,
        onClear: () => {
          setUploaderFilter("all");
          setCurrentPage(1);
        },
      });
    }
    if (searchQuery.trim()) {
      chips.push({
        key: "search",
        label: `${locale === "en" ? "Query" : "Kata kunci"}: "${searchQuery.trim()}"`,
        onClear: () => {
          setSearchQuery("");
          setCurrentPage(1);
        },
      });
    }
    return chips;
  }, [extFilter, locale, ownershipFilter, searchQuery, uploaderFilter]);

  function resetAllFilters() {
    setExtFilter("all");
    setOwnershipFilter("all");
    setUploaderFilter("all");
    setSearchQuery("");
    setSortOrder("newest");
    setCurrentPage(1);
  }

  const totalPages = Math.max(1, Math.ceil(filteredDocs.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const pageStartIdx = (safePage - 1) * pageSize;
  const paginatedDocs = filteredDocs.slice(pageStartIdx, pageStartIdx + pageSize);

  async function refreshList() {
    const [activeRes, deletedRes] = await Promise.all([
      fetch("/api/context-documents", { cache: "no-store" }),
      fetch("/api/context-documents?onlyDeleted=1", { cache: "no-store" }),
    ]);
    if (activeRes.ok) {
      const payload = await activeRes.json();
      setDocuments(payload.documents ?? []);
    }
    if (deletedRes.ok) {
      const payload = await deletedRes.json();
      setDeletedDocuments(payload.documents ?? []);
    }
  }

  async function handleOpenPreview(doc: ContextDocRow) {
    setPreviewDoc(doc);
    setPreviewData(null);
    setPreviewError(null);
    setPreviewTab("native");
    setPreviewLoading(true);
    try {
      const res = await fetch(`/api/context-documents/${doc.id}/preview`, {
        cache: "no-store",
      });
      const payload = await res.json();
      if (!res.ok) {
        setPreviewError(payload.error || t.common.unknownError);
        return;
      }
      setPreviewData(payload as PreviewPayload);
    } catch {
      setPreviewError(t.common.networkError);
    } finally {
      setPreviewLoading(false);
    }
  }

  function handleFileDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragOver(false);
    const file = event.dataTransfer.files?.[0];
    if (file) {
      setSelectedFile(file);
    }
  }

  async function handleUpload(event: FormEvent) {
    event.preventDefault();
    setFeedback(null);
    setSubmitting(true);

    try {
      const formData = new FormData();
      formData.append("title", title);
      formData.append("source", source);
      if (validatorName.trim()) {
        formData.append("validatorName", validatorName);
      }
      if (selectedFile) {
        formData.append("file", selectedFile);
      }
      if (textContent.trim()) {
        formData.append("textContent", textContent);
      }

      const res = await fetch("/api/context-documents", {
        method: "POST",
        body: formData,
      });
      const payload = await res.json();
      if (!res.ok) {
        setFeedback({
          tone: "danger",
          text: payload.error || t.common.unknownError,
        });
        return;
      }

      setTitle("");
      setSource("");
      setValidatorName("");
      setTextContent("");
      setSelectedFile(null);
      setUploadOpen(false);
      await refreshList();
      setFeedback({
        tone: "positive",
        text:
          locale === "en"
            ? "Document uploaded as Draft."
            : "Dokumen diunggah sebagai Draf.",
      });
    } catch {
      setFeedback({
        tone: "danger",
        text: t.common.networkError,
      });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleToggleValidation(
    doc: ContextDocRow,
    targetStatus: "draft" | "validated",
  ) {
    setFeedback(null);
    setBusyDocId(doc.id);

    try {
      const res = await fetch(`/api/context-documents/${doc.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: targetStatus,
          validatorName: doc.validatorName || userName,
        }),
      });
      const payload = await res.json();
      if (!res.ok) {
        setFeedback({
          tone: "danger",
          text: payload.error || t.common.unknownError,
        });
        return;
      }

      await refreshList();
      if (previewDoc?.id === doc.id) {
        setPreviewDoc((prev) =>
          prev
            ? {
                ...prev,
                status: targetStatus,
                validatorName: prev.validatorName || userName,
              }
            : null,
        );
        setPreviewData((prev) =>
          prev ? { ...prev, status: targetStatus } : null,
        );
      }
      setFeedback({
        tone: "positive",
        text:
          payload.ragMessage ||
          (targetStatus === "validated"
            ? t.statuses.doc.validated
            : t.statuses.doc.draft),
      });
    } catch {
      setFeedback({
        tone: "danger",
        text: t.common.networkError,
      });
    } finally {
      setBusyDocId(null);
    }
  }

  async function handleConfirmDelete(event: FormEvent) {
    event.preventDefault();
    if (!deleteTarget) return;
    setFeedback(null);
    setDeleting(true);
    try {
      const res = await fetch(`/api/context-documents/${deleteTarget.id}`, {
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
      await refreshList();
      setFeedback({
        tone: "positive",
        text:
          locale === "en"
            ? "Document moved to deleted archive and removed from RAG index."
            : "Dokumen dipindahkan ke arsip terhapus dan dikeluarkan dari indeks RAG.",
      });
    } catch {
      setFeedback({ tone: "danger", text: t.common.networkError });
    } finally {
      setDeleting(false);
    }
  }

  async function handleRestore(doc: ContextDocRow) {
    setFeedback(null);
    setBusyDocId(doc.id);
    try {
      const res = await fetch(`/api/context-documents/${doc.id}/restore`, {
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
      await refreshList();
      setFeedback({
        tone: "positive",
        text:
          locale === "en"
            ? "Document restored as Draft. Re-validate before using in RAG."
            : "Dokumen dipulihkan sebagai Draf. Validasi ulang sebelum digunakan di RAG.",
      });
    } catch {
      setFeedback({ tone: "danger", text: t.common.networkError });
    } finally {
      setBusyDocId(null);
    }
  }

  const formatDate = (value: string | Date) => formatWibDate(value, locale);

  return (
    <div className="space-y-6">
      {/* Header halaman */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-medium tracking-tight text-[var(--text-primary)] sm:text-[28px]">
            {t.pustaka.pageTitle}
          </h1>
          <p className="max-w-3xl text-sm leading-6 text-[var(--text-secondary)]">
            {t.pustaka.pageDesc}
          </p>
        </div>

        <Button
          onClick={() => {
            setFeedback(null);
            setUploadOpen(true);
          }}
        >
          <Plus size={15} strokeWidth={1.5} aria-hidden="true" />
          <span>{t.pustaka.uploadBtn}</span>
        </Button>
      </div>

      {/* Ringkasan Kesiapan RAG (layout asimetris: kartu kesiapan utama + 3 metrik ringkas) */}
      <div className="grid gap-4 lg:grid-cols-12">
        <div className="rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-5 shadow-[var(--shadow-subtle)] lg:col-span-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-[var(--text-muted)]">
                {t.pustaka.stats.validatedDocs}
              </p>
              <div className="mt-2 flex items-baseline gap-2.5">
                <span className="font-mono-ui text-3xl font-medium tabular-nums text-[var(--positive)]">
                  {validatedCount}
                </span>
                <span className="font-mono-ui text-xs tabular-nums text-[var(--text-muted)]">
                  / {documents.length}{" "}
                  {locale === "en" ? "active docs" : "dokumen aktif"} ({validatedPct}
                  %)
                </span>
              </div>
            </div>
            <Badge tone={validatedCount > 0 ? "positive" : "warning"}>
              <ShieldCheck size={12} strokeWidth={1.5} aria-hidden="true" />
              <span>
                {validatedCount > 0
                  ? locale === "en"
                    ? "RAG Active"
                    : "RAG Aktif"
                  : locale === "en"
                    ? "Empty Index"
                    : "Indeks Kosong"}
              </span>
            </Badge>
          </div>

          <div
            role="progressbar"
            aria-valuenow={validatedPct}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={t.pustaka.stats.validatedDocs}
            className="mt-4 h-2 w-full overflow-hidden rounded-[4px] bg-[var(--bg-raised)]"
          >
            <div
              className="h-full rounded-[4px] bg-[var(--positive)] transition-[width] duration-200 ease-[var(--ease-ui)]"
              style={{ width: `${validatedPct}%` }}
            />
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
            <span>
              {locale === "en" ? "Upload Draft" : "Unggah Draf"}
            </span>
            <ArrowRight size={12} strokeWidth={1.5} aria-hidden="true" />
            <span>
              {locale === "en" ? "Reviewer Validation" : "Validasi Reviewer"}
            </span>
            <ArrowRight size={12} strokeWidth={1.5} aria-hidden="true" />
            <span className="text-[var(--text-primary)]">
              {locale === "en" ? "AI Draft Citations" : "Rujukan Draf AI"}
            </span>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-3 lg:col-span-7">
          <div className="flex flex-col justify-between rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-5 shadow-[var(--shadow-subtle)]">
            <p className="text-xs font-medium text-[var(--text-muted)]">
              {t.pustaka.stats.totalChunks}
            </p>
            <div className="mt-2">
              <p className="font-mono-ui text-3xl font-medium tabular-nums text-[var(--text-primary)]">
                {validatedChunksCount}
              </p>
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                {locale === "en"
                  ? "Searchable vector segments"
                  : "Segmen vektor aktif RAG"}
              </p>
            </div>
          </div>

          <div className="flex flex-col justify-between rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-5 shadow-[var(--shadow-subtle)]">
            <p className="text-xs font-medium text-[var(--text-muted)]">
              {t.pustaka.stats.draftDocs}
            </p>
            <div className="mt-2">
              <p className="font-mono-ui text-3xl font-medium tabular-nums text-[var(--warning)]">
                {draftCount}
              </p>
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                {locale === "en"
                  ? "Excluded until validated"
                  : "Menunggu validasi reviewer"}
              </p>
            </div>
          </div>

          <div className="flex flex-col justify-between rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-5 shadow-[var(--shadow-subtle)]">
            <p className="text-xs font-medium text-[var(--text-muted)]">
              {t.pustaka.stats.totalDocs}
            </p>
            <div className="mt-2">
              <p className="font-mono-ui text-3xl font-medium tabular-nums text-[var(--text-primary)]">
                {documents.length}
              </p>
              <p className="mt-1 text-xs tabular-nums text-[var(--text-muted)]">
                {deletedDocuments.length}{" "}
                {locale === "en" ? "in deleted archive" : "di arsip terhapus"}
              </p>
            </div>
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

      {/* Toolbar tunggal: tab status + pencarian + urutkan + filter lanjutan */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            role="tablist"
            aria-label={t.pustaka.tableCols.status}
            className="flex max-w-full gap-1 overflow-x-auto rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-1"
          >
            {(
              [
                {
                  id: "all",
                  label: `${t.pustaka.tabs.all} (${documents.length})`,
                },
                {
                  id: "validated",
                  label: `${t.pustaka.tabs.validated} (${validatedCount})`,
                },
                {
                  id: "draft",
                  label: `${t.pustaka.tabs.draft} (${draftCount})`,
                },
                {
                  id: "deleted",
                  label: `${locale === "en" ? "Deleted archive" : "Arsip terhapus"} (${deletedDocuments.length})`,
                },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={filterStatus === tab.id}
                onClick={() => {
                  setFilterStatus(tab.id);
                  setCurrentPage(1);
                }}
                className={
                  filterStatus === tab.id
                    ? "min-h-9 shrink-0 rounded-[7px] bg-[var(--bg-raised)] px-3 text-xs font-medium tabular-nums text-[var(--text-primary)] cursor-pointer"
                    : "min-h-9 shrink-0 rounded-[7px] px-3 text-xs font-medium tabular-nums text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                }
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex w-full flex-wrap items-center gap-2 lg:w-auto">
            <div className="relative min-w-0 flex-1 sm:w-64 lg:flex-none">
              <Search
                size={15}
                strokeWidth={1.5}
                className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[var(--text-muted)]"
                aria-hidden="true"
              />
              <input
                type="search"
                aria-label={t.common.search}
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder={
                  locale === "en" ? "Search documents" : "Cari dokumen rujukan"
                }
                className="ui-input pl-9"
              />
            </div>

            <SelectBox
              ariaLabel={locale === "en" ? "Sort documents" : "Urutkan dokumen"}
              value={sortOrder}
              onChange={(val) => {
                setSortOrder(val as SortOrder);
                setCurrentPage(1);
              }}
              className="w-full sm:w-auto sm:min-w-[168px]"
              options={[
                {
                  value: "newest",
                  label: locale === "en" ? "Newest updated" : "Terbaru",
                },
                {
                  value: "oldest",
                  label: locale === "en" ? "Oldest updated" : "Terlama",
                },
                {
                  value: "chunks_desc",
                  label:
                    locale === "en" ? "Most RAG chunks" : "Chunks terbanyak",
                },
                {
                  value: "title_asc",
                  label: locale === "en" ? "Title A–Z" : "Judul A–Z",
                },
              ]}
            />

            <Button
              type="button"
              variant={
                showFilters || activeFilterCount > 0 ? "primary" : "secondary"
              }
              size="sm"
              onClick={() => setShowFilters((v) => !v)}
            >
              <SlidersHorizontal size={14} strokeWidth={1.5} aria-hidden="true" />
              <span>{locale === "en" ? "Filters" : "Filter"}</span>
              {activeFilterCount > 0 ? (
                <span className="font-mono-ui tabular-nums">
                  ({activeFilterCount})
                </span>
              ) : null}
            </Button>
          </div>
        </div>

        {/* Panel filter lanjutan yang dapat dilipat */}
        {showFilters ? (
          <Card>
            <CardContent className="grid gap-4 py-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <label
                  htmlFor="filter-ext"
                  className="block text-xs font-medium text-[var(--text-secondary)]"
                >
                  {locale === "en" ? "File format" : "Format berkas"}
                </label>
                <SelectBox
                  id="filter-ext"
                  value={extFilter}
                  onChange={(val) => {
                    setExtFilter(val);
                    setCurrentPage(1);
                  }}
                  options={[
                    { value: "all", label: t.common.filterAll },
                    { value: ".pdf", label: "PDF" },
                    { value: ".docx", label: "DOCX" },
                    { value: ".md", label: "Markdown (.md)" },
                    { value: ".csv", label: "CSV" },
                    { value: ".txt", label: "Plain text (.txt)" },
                  ]}
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="filter-ownership"
                  className="block text-xs font-medium text-[var(--text-secondary)]"
                >
                  {locale === "en" ? "Library scope" : "Cakupan pustaka"}
                </label>
                <SelectBox
                  id="filter-ownership"
                  value={ownershipFilter}
                  onChange={(val) => {
                    setOwnershipFilter(val as OwnershipFilter);
                    setCurrentPage(1);
                  }}
                  options={[
                    {
                      value: "all",
                      label:
                        locale === "en"
                          ? "All (Coalition + My NGO)"
                          : "Semua (Koalisi + LSM Saya)",
                    },
                    {
                      value: "own",
                      label:
                        locale === "en"
                          ? "My NGO uploads"
                          : "Unggahan LSM saya",
                    },
                    {
                      value: "coalition",
                      label:
                        locale === "en"
                          ? "Shared by partner NGOs"
                          : "Dibagikan LSM mitra",
                    },
                  ]}
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="filter-uploader"
                  className="block text-xs font-medium text-[var(--text-secondary)]"
                >
                  {locale === "en" ? "Uploaded by" : "Diunggah oleh"}
                </label>
                <SelectBox
                  id="filter-uploader"
                  value={uploaderFilter}
                  searchable="auto"
                  searchThreshold={5}
                  onChange={(val) => {
                    setUploaderFilter(val);
                    setCurrentPage(1);
                  }}
                  options={[
                    { value: "all", label: t.common.filterAll },
                    ...uploaderOptions.map((name) => ({
                      value: name,
                      label: name,
                    })),
                  ]}
                />
              </div>
            </CardContent>
          </Card>
        ) : null}

        {activeFilterChips.length > 0 ? (
          <div className="flex flex-wrap items-center gap-2">
            {activeFilterChips.map((chip) => (
              <button
                key={chip.key}
                type="button"
                onClick={chip.onClear}
                className="inline-flex min-h-7 items-center gap-1.5 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2.5 text-xs text-[var(--text-secondary)] transition-[color,border-color] duration-150 hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <span>{chip.label}</span>
                <X size={12} strokeWidth={1.5} aria-hidden="true" />
              </button>
            ))}
            <button
              type="button"
              onClick={resetAllFilters}
              className="text-xs font-medium text-[var(--accent)] hover:underline cursor-pointer"
            >
              {locale === "en" ? "Reset all" : "Reset filter"}
            </button>
          </div>
        ) : null}
      </div>

      {/* Tabel Dokumen Pustaka Konteks */}
      {filteredDocs.length === 0 ? (
        <Card>
          <CardContent className="flex flex-wrap items-center justify-between gap-4 py-10">
            <div className="flex items-center gap-3 text-sm text-[var(--text-secondary)]">
              <BookOpen size={16} strokeWidth={1.5} aria-hidden="true" />
              <span>
                {isDeletedTab
                  ? locale === "en"
                    ? "No deleted documents in archive"
                    : "Belum ada dokumen di arsip terhapus"
                  : t.pustaka.emptyText}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {activeFilterChips.length > 0 ? (
                <Button variant="secondary" onClick={resetAllFilters}>
                  <span>{locale === "en" ? "Reset filters" : "Reset filter"}</span>
                </Button>
              ) : null}
              {!isDeletedTab ? (
                <Button
                  variant={activeFilterChips.length > 0 ? "primary" : "secondary"}
                  onClick={() => setUploadOpen(true)}
                >
                  <Plus size={15} strokeWidth={1.5} aria-hidden="true" />
                  <span>{t.pustaka.uploadBtn}</span>
                </Button>
              ) : null}
            </div>
          </CardContent>
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <div
            tabIndex={0}
            role="region"
            aria-label={t.pustaka.pageTitle}
            className="data-table-wrapper"
          >
            <table className="data-table data-table-responsive sm:min-w-[900px]">
              <caption className="visually-hidden">
                {t.pustaka.pageTitle}
              </caption>
              <thead>
                <tr>
                  <th scope="col">{t.pustaka.tableCols.title}</th>
                  <th scope="col">{t.pustaka.tableCols.org}</th>
                  <th scope="col">Validator</th>
                  <th scope="col">{t.pustaka.tableCols.status}</th>
                  <th scope="col" className="text-right">
                    {t.pustaka.tableCols.chunks}
                  </th>
                  <th scope="col" className="text-right">
                    {isDeletedTab
                      ? locale === "en"
                        ? "Deleted"
                        : "Dihapus"
                      : t.pustaka.tableCols.updated}
                  </th>
                  <th scope="col" className="text-right">
                    {t.pustaka.tableCols.action}
                  </th>
                </tr>
              </thead>
              <tbody>
                {paginatedDocs.map((doc) => {
                  const isOwnOrg = doc.organizationId === userOrganizationId;
                  const extLabel = (doc.fileExt || ".txt")
                    .replace(/^\./, "")
                    .toUpperCase();
                  return (
                    <tr key={doc.id}>
                      <th
                        scope="row"
                        data-label={t.pustaka.tableCols.title}
                        className="font-normal"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex h-5 items-center rounded-[5px] border border-[var(--border-hairline)] bg-[var(--bg-page)] px-1.5 font-mono-ui text-[10px] font-medium text-[var(--text-secondary)]">
                            {extLabel}
                          </span>
                          <button
                            type="button"
                            onClick={() => void handleOpenPreview(doc)}
                            className="text-left font-medium text-[var(--text-primary)] hover:text-[var(--accent)] hover:underline cursor-pointer"
                          >
                            {doc.title}
                          </button>
                          {!isOwnOrg && !isDeletedTab ? (
                            <Badge tone="neutral" className="text-[11px]">
                              {locale === "en" ? "Partner NGO" : "Lintas LSM"}
                            </Badge>
                          ) : null}
                        </div>
                        <p className="mt-1 text-xs text-[var(--text-muted)]">
                          {formatDate(doc.createdAt)} ·{" "}
                          {doc.uploadedByName || "Staf LSM"}
                        </p>
                      </th>
                      <td
                        data-label={t.pustaka.tableCols.org}
                        className="text-sm text-[var(--text-secondary)]"
                      >
                        {doc.source}
                      </td>
                      <td
                        data-label="Validator"
                        className="text-sm text-[var(--text-secondary)]"
                      >
                        {doc.validatorName || t.common.none}
                      </td>
                      <td
                        data-label={t.pustaka.tableCols.status}
                        className="whitespace-nowrap"
                      >
                        {isDeletedTab ? (
                          <Badge tone="danger">
                            {locale === "en" ? "Deleted" : "Dihapus"}
                          </Badge>
                        ) : (
                          <Badge
                            tone={
                              doc.status === "validated"
                                ? "positive"
                                : "warning"
                            }
                          >
                            {t.statuses.doc[doc.status] ?? doc.status}
                          </Badge>
                        )}
                      </td>
                      <td
                        data-label={t.pustaka.tableCols.chunks}
                        className="whitespace-nowrap text-right font-mono-ui text-xs tabular-nums text-[var(--text-secondary)]"
                      >
                        {doc.status === "validated" || (doc.chunkCount ?? 0) > 0
                          ? doc.chunkCount ?? 0
                          : "—"}
                      </td>
                      <td
                        data-label={
                          isDeletedTab
                            ? locale === "en"
                              ? "Deleted"
                              : "Dihapus"
                            : t.pustaka.tableCols.updated
                        }
                        className="whitespace-nowrap text-right text-xs text-[var(--text-muted)]"
                      >
                        <div className="font-mono-ui tabular-nums">
                          {formatDate(
                            isDeletedTab
                              ? doc.deletedAt || doc.createdAt
                              : doc.validatedAt || doc.createdAt,
                          )}
                        </div>
                        {isDeletedTab && doc.deletedByName ? (
                          <div className="mt-0.5 text-[11px]">
                            {doc.deletedByName}
                          </div>
                        ) : null}
                      </td>
                      <td
                        data-label={t.pustaka.tableCols.action}
                        className="whitespace-nowrap text-right"
                      >
                        <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => void handleOpenPreview(doc)}
                          >
                            <Eye size={14} strokeWidth={1.5} aria-hidden="true" />
                            <span>
                              {locale === "en" ? "Preview" : "Pratinjau"}
                            </span>
                          </Button>

                          <a
                            href={`/api/context-documents/${doc.id}/download`}
                            aria-label={locale === "en" ? "Download" : "Unduh"}
                            title={locale === "en" ? "Download" : "Unduh"}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-secondary)] transition-[color,border-color] duration-150 ease-[var(--ease-ui)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                          >
                            <Download size={14} strokeWidth={1.5} aria-hidden="true" />
                          </a>

                          {isDeletedTab ? (
                            doc.canRestore ? (
                              <Button
                                size="sm"
                                disabled={busyDocId === doc.id}
                                onClick={() => void handleRestore(doc)}
                              >
                                <ArchiveRestore
                                  size={14}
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
                              {canValidate && isOwnOrg ? (
                                doc.status === "draft" ? (
                                  <Button
                                    size="sm"
                                    disabled={busyDocId === doc.id}
                                    onClick={() =>
                                      void handleToggleValidation(
                                        doc,
                                        "validated",
                                      )
                                    }
                                  >
                                    <CheckCircle2
                                      size={14}
                                      strokeWidth={1.5}
                                      aria-hidden="true"
                                    />
                                    <span>
                                      {busyDocId === doc.id
                                        ? t.pustaka.validatingBtn
                                        : t.pustaka.validateBtn}
                                    </span>
                                  </Button>
                                ) : (
                                  <Button
                                    size="sm"
                                    variant="secondary"
                                    disabled={busyDocId === doc.id}
                                    onClick={() =>
                                      void handleToggleValidation(doc, "draft")
                                    }
                                  >
                                    <RotateCcw
                                      size={14}
                                      strokeWidth={1.5}
                                      aria-hidden="true"
                                    />
                                    <span>{t.pustaka.draftRevertBtn}</span>
                                  </Button>
                                )
                              ) : null}

                              {doc.canDelete ? (
                                <button
                                  type="button"
                                  aria-label={
                                    locale === "en"
                                      ? `Delete ${doc.title}`
                                      : `Hapus ${doc.title}`
                                  }
                                  title={
                                    locale === "en" ? "Delete" : "Hapus"
                                  }
                                  onClick={() => {
                                    setDeleteReason("");
                                    setDeleteTarget(doc);
                                  }}
                                  className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-muted)] transition-[color,background-color,border-color] duration-150 ease-[var(--ease-ui)] hover:border-[var(--danger)] hover:bg-[var(--danger-tint)] hover:text-[var(--danger)] cursor-pointer"
                                >
                                  <Trash2
                                    size={14}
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

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-hairline)] bg-[var(--bg-page)]/50 px-4 py-3">
            <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--text-muted)]">
              <span className="font-mono-ui tabular-nums">
                {locale === "en"
                  ? `Showing ${pageStartIdx + 1}–${Math.min(pageStartIdx + pageSize, filteredDocs.length)} of ${filteredDocs.length}`
                  : `Menampilkan ${pageStartIdx + 1}–${Math.min(pageStartIdx + pageSize, filteredDocs.length)} dari ${filteredDocs.length}`}
              </span>
              <SelectBox
                ariaLabel={locale === "en" ? "Rows per page" : "Per halaman"}
                size="sm"
                className="w-auto min-w-[116px]"
                buttonClassName="font-mono-ui text-xs tabular-nums"
                value={String(pageSize)}
                onChange={(val) => {
                  setPageSize(Number(val));
                  setCurrentPage(1);
                }}
                options={[
                  { value: "10", label: "10 / hal" },
                  { value: "20", label: "20 / hal" },
                  { value: "50", label: "50 / hal" },
                ]}
              />
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                aria-label={t.common.previous}
                className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft size={14} strokeWidth={1.5} aria-hidden="true" />
              </button>
              <span className="px-2 font-mono-ui text-xs tabular-nums text-[var(--text-primary)]">
                {safePage} / {totalPages}
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                aria-label={t.common.next}
                className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] disabled:opacity-40 cursor-pointer"
              >
                <ChevronRight size={14} strokeWidth={1.5} aria-hidden="true" />
              </button>
            </div>
          </div>
        </Card>
      )}

      {/* Popup Dialog Preview Dokumen RAG sesuai Ekstensi */}
      <ModalDialog
        open={previewDoc !== null}
        onClose={() => {
          setPreviewDoc(null);
          setPreviewData(null);
          setPreviewError(null);
        }}
        title={previewData?.title || previewDoc?.title || "Pratinjau Dokumen"}
        description={
          previewData
            ? `${previewData.source} · ${previewData.ext.toUpperCase()} · ${formatBytes(previewData.sizeBytes)}`
            : undefined
        }
        size="full"
        headerActions={
          previewData ? (
            <div className="flex flex-wrap items-center gap-2">
              {previewDoc &&
              canValidate &&
              previewDoc.organizationId === userOrganizationId &&
              previewData.status === "draft" ? (
                <Button
                  size="sm"
                  disabled={busyDocId === previewDoc.id}
                  onClick={() =>
                    void handleToggleValidation(previewDoc, "validated")
                  }
                >
                  <CheckCircle2 size={14} strokeWidth={1.5} aria-hidden="true" />
                  <span>
                    {busyDocId === previewDoc.id
                      ? t.pustaka.validatingBtn
                      : t.pustaka.validateBtn}
                  </span>
                </Button>
              ) : null}
              <a
                href={previewData.downloadUrl}
                className="inline-flex h-9 items-center gap-1.5 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-page)] px-3 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)]"
              >
                <Download size={14} strokeWidth={1.5} aria-hidden="true" />
                <span>{locale === "en" ? "Download" : "Unduh"}</span>
              </a>
            </div>
          ) : undefined
        }
      >
        {previewLoading ? (
          <div className="flex min-h-[260px] flex-col items-center justify-center gap-3 text-sm text-[var(--text-secondary)]">
            <Loader2
              size={22}
              strokeWidth={1.5}
              className="animate-spin text-[var(--accent)]"
              aria-hidden="true"
            />
            <span>
              {locale === "en"
                ? "Preparing file preview"
                : "Menyiapkan pratinjau dokumen"}
            </span>
          </div>
        ) : previewError ? (
          <div
            role="alert"
            className="rounded-[10px] border border-[var(--danger)] bg-[var(--danger-tint)] px-4 py-3 text-sm text-[var(--danger)]"
          >
            {previewError}
          </div>
        ) : previewData ? (
          <div className="space-y-4">
            {/* Strip Metadata Dokumen */}
            {previewDoc ? (
              <div className="grid gap-3 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-page)] p-3 text-xs sm:grid-cols-4">
                <div>
                  <span className="block text-[var(--text-muted)]">
                    {locale === "en" ? "Uploaded by" : "Diunggah oleh"}
                  </span>
                  <span className="mt-0.5 block font-medium text-[var(--text-primary)]">
                    {previewDoc.uploadedByName || "Staf LSM"}
                  </span>
                </div>
                <div>
                  <span className="block text-[var(--text-muted)]">Validator</span>
                  <span className="mt-0.5 block font-medium text-[var(--text-primary)]">
                    {previewDoc.validatorName || t.common.none}
                  </span>
                </div>
                <div>
                  <span className="block text-[var(--text-muted)]">
                    {t.pustaka.tableCols.chunks}
                  </span>
                  <span className="mt-0.5 inline-flex items-center gap-1.5 font-mono-ui font-medium tabular-nums text-[var(--text-primary)]">
                    <Database size={12} strokeWidth={1.5} aria-hidden="true" />
                    <span>{previewDoc.chunkCount ?? 0}</span>
                  </span>
                </div>
                <div>
                  <span className="block text-[var(--text-muted)]">
                    {locale === "en" ? "Indexed at" : "Diindeks RAG"}
                  </span>
                  <span className="mt-0.5 block font-mono-ui tabular-nums text-[var(--text-primary)]">
                    {previewDoc.indexedAt
                      ? formatDate(previewDoc.indexedAt)
                      : t.common.none}
                  </span>
                </div>
              </div>
            ) : null}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="neutral" className="font-mono-ui">
                  {previewData.ext.toUpperCase()}
                </Badge>
                <Badge
                  tone={
                    previewData.status === "validated" ? "positive" : "warning"
                  }
                >
                  {t.statuses.doc[previewData.status] ?? previewData.status}
                </Badge>
                {previewData.reconstructedFromChunks ? (
                  <Badge tone="warning">
                    {locale === "en"
                      ? "Reconstructed from RAG index"
                      : "Direkonstruksi dari indeks RAG"}
                  </Badge>
                ) : null}
                {previewData.truncated ? (
                  <Badge tone="warning">
                    {locale === "en" ? "Preview truncated" : "Pratinjau dipotong"}
                  </Badge>
                ) : null}
              </div>

              {previewData.previewMode === "pdf" ||
              previewData.previewMode === "csv" ||
              previewData.previewMode === "markdown" ? (
                <div className="flex gap-1 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-page)] p-0.5">
                  <button
                    type="button"
                    onClick={() => setPreviewTab("native")}
                    className={
                      previewTab === "native"
                        ? "rounded-[6px] bg-[var(--bg-raised)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] cursor-pointer"
                        : "rounded-[6px] px-3 py-1.5 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                    }
                  >
                    {previewData.previewMode === "pdf"
                      ? locale === "en"
                        ? "PDF view"
                        : "Tampilan PDF"
                      : previewData.previewMode === "csv"
                        ? locale === "en"
                          ? "Table view"
                          : "Tampilan tabel"
                        : locale === "en"
                          ? "Formatted"
                          : "Terformat"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewTab("extracted")}
                    className={
                      previewTab === "extracted"
                        ? "rounded-[6px] bg-[var(--bg-raised)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] cursor-pointer"
                        : "rounded-[6px] px-3 py-1.5 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                    }
                  >
                    {locale === "en" ? "Raw / RAG text" : "Teks mentah / RAG"}
                  </button>
                </div>
              ) : null}
            </div>

            {previewData.previewMode === "pdf" && previewTab === "native" ? (
              <div className="overflow-hidden rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-page)]">
                <iframe
                  title={`Pratinjau PDF ${previewData.title}`}
                  src={previewData.inlineUrl}
                  className="h-[68dvh] w-full border-0"
                />
              </div>
            ) : previewData.previewMode === "csv" &&
              previewTab === "native" &&
              previewData.csvData ? (
              <div className="space-y-2">
                <div className="data-table-wrapper max-h-[60dvh] rounded-[10px] border border-[var(--border-hairline)]">
                  <table className="data-table">
                    <thead>
                      <tr>
                        {previewData.csvData.headers.map((h, idx) => (
                          <th key={idx} scope="col" className="whitespace-nowrap">
                            {h || `Col ${idx + 1}`}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {previewData.csvData.rows.map((r, rIdx) => (
                        <tr key={rIdx}>
                          {previewData.csvData!.headers.map((_, cIdx) => (
                            <td
                              key={cIdx}
                              className="text-xs text-[var(--text-secondary)]"
                            >
                              {r[cIdx] ?? ""}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {previewData.csvData.truncated ? (
                  <p className="text-xs text-[var(--text-muted)]">
                    {locale === "en"
                      ? "Showing first 100 rows. Download file for complete CSV."
                      : "Menampilkan 100 baris pertama. Unduh berkas untuk CSV lengkap."}
                  </p>
                ) : null}
              </div>
            ) : previewData.previewMode === "markdown" &&
              previewTab === "native" ? (
              <div className="max-h-[64dvh] space-y-2 overflow-y-auto rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-page)] p-5">
                {renderSafeMarkdownBlocks(previewData.extractedText)}
              </div>
            ) : (
              <div className="space-y-2">
                {previewData.previewMode === "docx" ? (
                  <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
                    <FileText size={14} strokeWidth={1.5} aria-hidden="true" />
                    <span>
                      {locale === "en"
                        ? "Extracted plain text from .docx used by RAG indexing"
                        : "Teks yang diekstrak dari berkas .docx untuk kebutuhan indeks RAG"}
                    </span>
                  </div>
                ) : null}
                <pre className="max-h-[64dvh] overflow-auto whitespace-pre-wrap break-words rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-page)] p-4 font-mono-ui text-xs leading-6 text-[var(--text-primary)]">
                  {previewData.extractedText ||
                    (locale === "en"
                      ? "(No readable text extracted from this file)"
                      : "(Tidak ada teks terbaca yang dapat diekstrak dari berkas ini)")}
                </pre>
              </div>
            )}
          </div>
        ) : null}
      </ModalDialog>

      {/* Popup Dialog Konfirmasi Hapus Dokumen (Soft Delete) */}
      <ModalDialog
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        title={
          locale === "en" ? "Delete document?" : "Hapus dokumen pustaka?"
        }
        description={
          deleteTarget
            ? locale === "en"
              ? `"${deleteTarget.title}" will be moved to the deleted archive and immediately removed from RAG indexing.`
              : `"${deleteTarget.title}" akan dipindahkan ke arsip terhapus dan langsung dikeluarkan dari indeks RAG.`
            : undefined
        }
        size="sm"
      >
        <form onSubmit={handleConfirmDelete} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="ctx-delete-reason"
              className="block text-sm font-medium text-[var(--text-primary)]"
            >
              {locale === "en"
                ? "Reason (optional)"
                : "Alasan penghapusan (opsional)"}
            </label>
            <textarea
              id="ctx-delete-reason"
              rows={3}
              maxLength={400}
              value={deleteReason}
              onChange={(e) => setDeleteReason(e.target.value)}
              placeholder={
                locale === "en"
                  ? "Outdated reference or duplicate upload"
                  : "Misal: dokumen kedaluwarsa atau duplikat"
              }
              className="ui-textarea"
            />
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--border-hairline)] pt-4">
            <Button
              type="button"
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
                    ? "Deleting"
                    : "Menghapus"
                  : locale === "en"
                    ? "Delete document"
                    : "Hapus dokumen"}
              </span>
            </Button>
          </div>
        </form>
      </ModalDialog>

      {/* Popup Dialog Form: Unggah Dokumen Rujukan */}
      <ModalDialog
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        title={t.pustaka.modalTitle}
        description={t.pustaka.modalDesc}
        size="lg"
      >
        <form onSubmit={handleUpload} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="ctx-title"
              className="block text-sm font-medium text-[var(--text-primary)]"
            >
              {t.pustaka.docTitleLabel}
            </label>
            <input
              id="ctx-title"
              type="text"
              autoFocus
              required
              minLength={3}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={t.pustaka.docTitlePlaceholder}
              className="ui-input"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="ctx-source"
                className="block text-sm font-medium text-[var(--text-primary)]"
              >
                {t.pustaka.tableCols.org}
              </label>
              <input
                id="ctx-source"
                type="text"
                required
                minLength={2}
                value={source}
                onChange={(e) => setSource(e.target.value)}
                placeholder="FKUB Cirebon / Kemenag"
                className="ui-input"
              />
            </div>
            <div className="space-y-1.5">
              <label
                htmlFor="ctx-validator"
                className="block text-sm font-medium text-[var(--text-primary)]"
              >
                Validator ({t.common.optional})
              </label>
              <input
                id="ctx-validator"
                type="text"
                value={validatorName}
                onChange={(e) => setValidatorName(e.target.value)}
                placeholder={t.common.optional}
                className="ui-input"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="block text-sm font-medium text-[var(--text-primary)]">
              {locale === "en"
                ? "Document file (.txt, .md, .pdf, .docx, .csv — max 10 MB)"
                : "Berkas dokumen (.txt, .md, .pdf, .docx, .csv — maks. 10 MB)"}
            </span>
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={handleFileDrop}
              className={cn(
                "flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-dashed px-4 py-3 text-sm transition-[border-color,background-color] duration-150",
                dragOver
                  ? "border-[var(--accent)] bg-[var(--accent-tint)]"
                  : "border-[var(--border-strong)] bg-[var(--bg-page)] hover:border-[var(--accent)]",
              )}
            >
              <label
                htmlFor="ctx-file"
                className="flex min-w-0 flex-1 items-center gap-3 cursor-pointer"
              >
                <FileUp
                  size={16}
                  strokeWidth={1.5}
                  className="shrink-0 text-[var(--text-muted)]"
                  aria-hidden="true"
                />
                {selectedFile ? (
                  <div className="min-w-0">
                    <p className="truncate font-medium text-[var(--text-primary)]">
                      {selectedFile.name}
                    </p>
                    <p className="font-mono-ui text-xs tabular-nums text-[var(--text-muted)]">
                      {formatBytes(selectedFile.size)}
                    </p>
                  </div>
                ) : (
                  <span className="text-[var(--text-secondary)]">
                    {locale === "en"
                      ? "Choose a file or drop it here"
                      : "Pilih berkas atau seret ke sini"}
                  </span>
                )}
              </label>
              {selectedFile ? (
                <button
                  type="button"
                  onClick={() => setSelectedFile(null)}
                  aria-label={
                    locale === "en" ? "Clear selected file" : "Hapus berkas dipilih"
                  }
                  className="inline-flex h-7 w-7 items-center justify-center rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:text-[var(--danger)] cursor-pointer"
                >
                  <X size={13} strokeWidth={1.5} aria-hidden="true" />
                </button>
              ) : (
                <label
                  htmlFor="ctx-file"
                  className="rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)] cursor-pointer"
                >
                  {locale === "en" ? "Browse" : "Pilih berkas"}
                </label>
              )}
              <input
                id="ctx-file"
                type="file"
                accept=".txt,.md,.pdf,.docx,.csv"
                onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
                className="sr-only"
              />
            </div>
            <p className="text-xs leading-5 text-[var(--text-muted)]">
              {t.pustaka.fileExtractNote}
            </p>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="ctx-text"
              className="block text-sm font-medium text-[var(--text-primary)]"
            >
              {t.pustaka.docContentLabel}
            </label>
            <textarea
              id="ctx-text"
              rows={5}
              value={textContent}
              onChange={(e) => setTextContent(e.target.value)}
              placeholder={t.pustaka.docContentPlaceholder}
              className="ui-textarea"
            />
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--border-hairline)] pt-4">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setUploadOpen(false)}
              disabled={submitting}
            >
              {t.common.cancel}
            </Button>
            <Button type="submit" disabled={submitting}>
              <FileUp size={15} strokeWidth={1.5} aria-hidden="true" />
              <span>
                {submitting ? t.pustaka.submittingBtn : t.pustaka.submitBtn}
              </span>
            </Button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
