"use client";

import Link from "next/link";
import {
  BarChart3,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  Heart,
  Link2,
  MessageSquare,
  Plus,
  Search,
  Send,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import type { MelOrgSummaryRow } from "@/lib/mel-service";
import { PublicationThumbnail } from "@/components/cases/publication-thumbnail";
import { useI18n } from "@/components/layout/i18n-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { ModalDialog } from "@/components/ui/modal-dialog";
import { SelectBox } from "@/components/ui/select-box";
import { cn, formatInteger, formatWibDate } from "@/lib/utils";

export interface MelPublicationRow {
  id: string;
  caseId: string;
  caseTitle: string;
  platform: string;
  publishedUrl: string;
  previewTitle: string;
  thumbnailUrl: string | null;
  metadataStatus: string;
  reachCount: number;
  likesCount: number;
  commentsCount: number;
  engagementCount: number;
  publishedAt: string | Date;
}

export interface MelPlatformStat {
  platform: string;
  count: number;
  reachCount: number;
  likesCount: number;
  commentsCount: number;
}

export interface MelSurveyRow {
  id: string;
  organizationId: string;
  organizationName: string;
  respondentName?: string | null;
  caseId: string | null;
  caseTitle?: string | null;
  rating: number;
  easeScore: number;
  feedback: string;
  createdAt: string | Date;
}

interface MelDashboardProps {
  initialData: {
    orgSummaries: MelOrgSummaryRow[];
    recentSurveys: MelSurveyRow[];
    orgCases: Array<{ id: string; title: string; status: string }>;
    recentPublications?: MelPublicationRow[];
    platformBreakdown?: MelPlatformStat[];
    totals: {
      totalCases: number;
      totalDrafts: number;
      totalChecklistChecks: number;
      totalReadyOrPublished: number;
      totalPublished: number;
      totalReach: number;
      orgLikes?: number;
      orgComments?: number;
      orgEngagement?: number;
      surveyCount: number;
      satisfactionPct: number | null;
      avgEasePct?: number | null;
      ngoMeetingTargetCount: number;
      totalNgos: number;
    };
  };
  userRole: string;
}

type DetailTab = "orgs" | "publications" | "surveys";
type OrgSortOrder = "ready_desc" | "reach_desc" | "cases_desc" | "name_asc";

const CONTENT_GOAL = 10;
const PER_NGO_GOAL = 2;
const SATISFACTION_GOAL_PCT = 80;

export function MelDashboardPanel({ initialData, userRole }: MelDashboardProps) {
  const { locale, t } = useI18n();
  const [data, setData] = useState(initialData);
  const [detailTab, setDetailTab] = useState<DetailTab>("orgs");

  // CSV export dropdown
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const exportMenuRef = useRef<HTMLDivElement>(null);

  // Table filter & pagination states
  const [orgSort, setOrgSort] = useState<OrgSortOrder>("ready_desc");
  const [pubPlatformFilter, setPubPlatformFilter] = useState("all");
  const [surveySearch, setSurveySearch] = useState("");
  const [surveyOrgFilter, setSurveyOrgFilter] = useState("all");
  const [surveyRatingFilter, setSurveyRatingFilter] = useState<
    "all" | "high" | "low"
  >("all");
  const [surveyPage, setSurveyPage] = useState(1);
  const surveyPageSize = 10;

  // Survey modal state
  const [surveyOpen, setSurveyOpen] = useState(false);
  const [caseId, setCaseId] = useState("");
  const [rating, setRating] = useState(5);
  const [easeScore, setEaseScore] = useState(5);
  const [feedbackText, setFeedbackText] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [banner, setBanner] = useState<{
    tone: "positive" | "danger";
    text: string;
  } | null>(null);

  useEffect(() => {
    if (!exportMenuOpen) return;
    function onDocClick(event: MouseEvent) {
      if (
        exportMenuRef.current &&
        !exportMenuRef.current.contains(event.target as Node)
      ) {
        setExportMenuOpen(false);
      }
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setExportMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [exportMenuOpen]);

  async function refreshMel() {
    const res = await fetch("/api/mel", { cache: "no-store" });
    if (res.ok) {
      setData(await res.json());
    }
  }

  async function handleSurveySubmit(event: FormEvent) {
    event.preventDefault();
    setBanner(null);
    setSubmitting(true);

    try {
      const res = await fetch("/api/mel/surveys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          caseId,
          rating,
          easeScore,
          feedback: feedbackText,
        }),
      });
      const payload = await res.json();
      if (!res.ok) {
        setBanner({
          tone: "danger",
          text: payload.error || t.common.unknownError,
        });
        return;
      }

      setFeedbackText("");
      setCaseId("");
      setRating(5);
      setEaseScore(5);
      setSurveyOpen(false);
      await refreshMel();
      setBanner({
        tone: "positive",
        text:
          locale === "en"
            ? "Satisfaction survey recorded for MEL tracking."
            : "Survei kepuasan tersimpan untuk laporan MEL.",
      });
    } catch {
      setBanner({ tone: "danger", text: t.common.networkError });
    } finally {
      setSubmitting(false);
    }
  }

  const fmtNum = (n: number) => formatInteger(n, locale);
  const fmtDate = (d: string | Date) => formatWibDate(d, locale);

  const recentPublications = useMemo(
    () => data.recentPublications ?? [],
    [data.recentPublications],
  );
  const platformBreakdown = useMemo(
    () => data.platformBreakdown ?? [],
    [data.platformBreakdown],
  );

  const chartMaxScale = useMemo(() => {
    const maxVal = Math.max(
      0,
      ...data.orgSummaries.map((r) => r.readyOrPublishedCount),
    );
    return Math.max(4, maxVal);
  }, [data.orgSummaries]);

  const targetTickPct = Math.round((PER_NGO_GOAL / chartMaxScale) * 100);
  const contentGoalPct = Math.min(
    100,
    Math.round((data.totals.totalReadyOrPublished / CONTENT_GOAL) * 100),
  );
  const satisfactionPct = data.totals.satisfactionPct;
  const bothGoalsMet =
    data.totals.totalReadyOrPublished >= CONTENT_GOAL &&
    (satisfactionPct ?? 0) >= SATISFACTION_GOAL_PCT;

  const sortedOrgs = useMemo(() => {
    return [...data.orgSummaries].sort((a, b) => {
      if (orgSort === "name_asc") {
        return a.organizationName.localeCompare(b.organizationName);
      }
      if (orgSort === "reach_desc") {
        return b.totalReach - a.totalReach || b.publishedCount - a.publishedCount;
      }
      if (orgSort === "cases_desc") {
        return b.caseCount - a.caseCount || b.draftCount - a.draftCount;
      }
      return (
        b.readyOrPublishedCount - a.readyOrPublishedCount ||
        b.publishedCount - a.publishedCount ||
        a.organizationName.localeCompare(b.organizationName)
      );
    });
  }, [data.orgSummaries, orgSort]);

  const filteredPublications = useMemo(() => {
    if (pubPlatformFilter === "all") return recentPublications;
    return recentPublications.filter((p) => p.platform === pubPlatformFilter);
  }, [pubPlatformFilter, recentPublications]);

  const surveyOrgOptions = useMemo(() => {
    const names = new Set<string>();
    for (const s of data.recentSurveys) {
      if (s.organizationName) names.add(s.organizationName);
    }
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [data.recentSurveys]);

  const filteredSurveys = useMemo(() => {
    return data.recentSurveys.filter((s) => {
      if (surveyOrgFilter !== "all" && s.organizationName !== surveyOrgFilter) {
        return false;
      }
      if (surveyRatingFilter === "high" && s.rating < 4) return false;
      if (surveyRatingFilter === "low" && s.rating > 3) return false;
      const q = surveySearch.trim().toLowerCase();
      if (!q) return true;
      return (
        s.organizationName.toLowerCase().includes(q) ||
        (s.respondentName ?? "").toLowerCase().includes(q) ||
        (s.feedback ?? "").toLowerCase().includes(q) ||
        (s.caseTitle ?? "").toLowerCase().includes(q)
      );
    });
  }, [data.recentSurveys, surveyOrgFilter, surveyRatingFilter, surveySearch]);

  const totalSurveyPages = Math.max(
    1,
    Math.ceil(filteredSurveys.length / surveyPageSize),
  );
  const safeSurveyPage = Math.min(surveyPage, totalSurveyPages);
  const paginatedSurveys = filteredSurveys.slice(
    (safeSurveyPage - 1) * surveyPageSize,
    safeSurveyPage * surveyPageSize,
  );

  const maxPlatformCount = Math.max(
    1,
    ...platformBreakdown.map((p) => p.count),
  );

  return (
    <div className="space-y-6">
      {/* Header halaman dengan 1 aksi utama & 1 menu ekspor sekunder */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-medium tracking-tight text-[var(--text-primary)] sm:text-[28px]">
            {t.mel.pageTitle}
          </h1>
          <p className="max-w-3xl text-sm leading-6 text-[var(--text-secondary)]">
            {t.mel.pageDesc}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            onClick={() => {
              setBanner(null);
              setSurveyOpen(true);
            }}
          >
            <Plus size={15} strokeWidth={1.5} aria-hidden="true" />
            <span>{t.mel.surveyBtn}</span>
          </Button>

          <div ref={exportMenuRef} className="relative">
            <Button
              type="button"
              variant="secondary"
              aria-expanded={exportMenuOpen}
              aria-haspopup="menu"
              onClick={() => setExportMenuOpen((v) => !v)}
            >
              <Download size={15} strokeWidth={1.5} aria-hidden="true" />
              <span>{t.mel.exportCsvBtn}</span>
              <ChevronDown size={14} strokeWidth={1.5} aria-hidden="true" />
            </Button>

            {exportMenuOpen ? (
              <div
                role="menu"
                className="absolute right-0 z-20 mt-2 w-60 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-1.5 shadow-lg"
              >
                <a
                  role="menuitem"
                  href="/api/mel/export?type=summary"
                  onClick={() => setExportMenuOpen(false)}
                  className="flex items-center justify-between rounded-[7px] px-3 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-raised)]"
                >
                  <span>
                    {locale === "en"
                      ? "Coalition summary by NGO"
                      : "Rekap kinerja per LSM"}
                  </span>
                  <span className="font-mono-ui text-[10px] text-[var(--text-muted)]">
                    .csv
                  </span>
                </a>
                <a
                  role="menuitem"
                  href="/api/mel/export?type=cases"
                  onClick={() => setExportMenuOpen(false)}
                  className="flex items-center justify-between rounded-[7px] px-3 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-raised)]"
                >
                  <span>
                    {locale === "en"
                      ? "Cases & publication logs"
                      : "Detail kasus & publikasi"}
                  </span>
                  <span className="font-mono-ui text-[10px] text-[var(--text-muted)]">
                    .csv
                  </span>
                </a>
                <a
                  role="menuitem"
                  href="/api/mel/export?type=surveys"
                  onClick={() => setExportMenuOpen(false)}
                  className="flex items-center justify-between rounded-[7px] px-3 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-raised)]"
                >
                  <span>
                    {locale === "en"
                      ? "Satisfaction survey rows"
                      : "Riwayat survei kepuasan"}
                  </span>
                  <span className="font-mono-ui text-[10px] text-[var(--text-muted)]">
                    .csv
                  </span>
                </a>
              </div>
            ) : null}
          </div>
        </div>
      </div>

      {banner ? (
        <div
          role={banner.tone === "danger" ? "alert" : "status"}
          className={
            banner.tone === "danger"
              ? "rounded-[8px] border border-[var(--danger)] bg-[var(--danger-tint)] px-4 py-3 text-sm text-[var(--danger)]"
              : "rounded-[8px] border border-[var(--positive)] bg-[var(--positive-tint)] px-4 py-3 text-sm text-[var(--positive)]"
          }
        >
          {banner.text}
        </div>
      ) : null}

      {/* Ringkasan Capaian Indikator Keberhasilan (grid asimetris: Scorecard Target + 4 KPI ringkas) */}
      <div className="grid gap-4 lg:grid-cols-12">
        {/* Kartu Lead: Scorecard Target Pilot Proyek */}
        <div className="flex flex-col justify-between rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-5 shadow-[var(--shadow-subtle)] lg:col-span-5">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-medium text-[var(--text-muted)]">
                {locale === "en"
                  ? "Coalition pilot scorecard"
                  : "Scorecard target pilot proyek"}
              </p>
              <Badge tone={bothGoalsMet ? "positive" : "neutral"}>
                {bothGoalsMet ? t.mel.targetMet : t.mel.targetInProgress}
              </Badge>
            </div>

            {/* Indikator 1: 10 konten */}
            <div className="space-y-1.5">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-xs font-medium text-[var(--text-secondary)]">
                  {t.mel.stats.readyOrPublished}
                </span>
                <span className="font-mono-ui text-sm tabular-nums text-[var(--text-primary)]">
                  <strong className="text-xl font-medium">
                    {data.totals.totalReadyOrPublished}
                  </strong>{" "}
                  <span className="text-xs text-[var(--text-muted)]">
                    / {CONTENT_GOAL} {locale === "en" ? "target" : "target"}
                  </span>
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-[4px] bg-[var(--bg-raised)]">
                <div
                  className={cn(
                    "h-full rounded-[4px] transition-[width] duration-200 ease-[var(--ease-ui)]",
                    data.totals.totalReadyOrPublished >= CONTENT_GOAL
                      ? "bg-[var(--positive)]"
                      : "bg-[var(--accent)]",
                  )}
                  style={{ width: `${contentGoalPct}%` }}
                />
              </div>
              {userRole === "admin" ? (
                <p className="text-xs tabular-nums text-[var(--text-muted)]">
                  {data.totals.ngoMeetingTargetCount}/{data.totals.totalNgos}{" "}
                  {locale === "en"
                    ? "NGOs reached 2+ ready/published items"
                    : "LSM mencapai minimal 2 konten siap/terbit"}
                </p>
              ) : null}
            </div>

            {/* Indikator 2: >= 80% kepuasan */}
            <div className="space-y-1.5 border-t border-[var(--border-hairline)] pt-3.5">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-xs font-medium text-[var(--text-secondary)]">
                  {t.mel.stats.avgSatisfaction}
                </span>
                <span className="font-mono-ui text-sm tabular-nums text-[var(--text-primary)]">
                  <strong
                    className={cn(
                      "text-xl font-medium",
                      satisfactionPct !== null &&
                        satisfactionPct >= SATISFACTION_GOAL_PCT
                        ? "text-[var(--positive)]"
                        : "text-[var(--accent)]",
                    )}
                  >
                    {satisfactionPct !== null ? `${satisfactionPct}%` : t.common.none}
                  </strong>{" "}
                  <span className="text-xs text-[var(--text-muted)]">
                    (
                    {locale === "en"
                      ? `goal >= ${SATISFACTION_GOAL_PCT}%`
                      : `target >= ${SATISFACTION_GOAL_PCT}%`}
                    )
                  </span>
                </span>
              </div>
              <div className="relative h-2 w-full overflow-hidden rounded-[4px] bg-[var(--bg-raised)]">
                <div
                  className={cn(
                    "h-full rounded-[4px] transition-[width] duration-200 ease-[var(--ease-ui)]",
                    satisfactionPct !== null &&
                      satisfactionPct >= SATISFACTION_GOAL_PCT
                      ? "bg-[var(--positive)]"
                      : "bg-[var(--accent)]",
                  )}
                  style={{ width: `${satisfactionPct ?? 0}%` }}
                />
                <span
                  aria-hidden="true"
                  title="Target 80%"
                  className="absolute inset-y-0 w-0.5 bg-[var(--text-primary)]/45"
                  style={{ left: `${SATISFACTION_GOAL_PCT}%` }}
                />
              </div>
              <p className="text-xs tabular-nums text-[var(--text-muted)]">
                {data.totals.surveyCount}{" "}
                {locale === "en"
                  ? "survey responses recorded"
                  : "tanggapan survei tercatat"}
                {data.totals.avgEasePct !== null &&
                data.totals.avgEasePct !== undefined
                  ? ` · ${locale === "en" ? "Ease score" : "Kemudahan"} ${data.totals.avgEasePct}%`
                  : ""}
              </p>
            </div>
          </div>
        </div>

        {/* 4 Metrik Kunci Kompak (2x2) */}
        <div className="grid gap-4 sm:grid-cols-2 lg:col-span-7">
          <div className="flex flex-col justify-between rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-5 shadow-[var(--shadow-subtle)]">
            <p className="text-xs font-medium text-[var(--text-muted)]">
              {t.mel.stats.totalCases}
            </p>
            <div className="mt-2">
              <p className="font-mono-ui text-3xl font-medium tabular-nums text-[var(--text-primary)]">
                {fmtNum(data.totals.totalCases)}
              </p>
              <p className="mt-1 text-xs tabular-nums text-[var(--text-muted)]">
                {fmtNum(data.totals.totalDrafts)}{" "}
                {locale === "en" ? "drafts" : "draf AI"} ·{" "}
                {fmtNum(data.totals.totalChecklistChecks)}{" "}
                {locale === "en" ? "checks passed" : "butir checklist lulus"}
              </p>
            </div>
          </div>

          <div className="flex flex-col justify-between rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-5 shadow-[var(--shadow-subtle)]">
            <p className="text-xs font-medium text-[var(--text-muted)]">
              {t.mel.orgCols.published}
            </p>
            <div className="mt-2">
              <p className="font-mono-ui text-3xl font-medium tabular-nums text-[var(--positive)]">
                {fmtNum(data.totals.totalPublished)}
              </p>
              <p className="mt-1 text-xs tabular-nums text-[var(--text-muted)]">
                {fmtNum(data.totals.totalReadyOrPublished)}{" "}
                {locale === "en"
                  ? "ready or published manually"
                  : "total siap & terbit manual"}
              </p>
            </div>
          </div>

          <div className="flex flex-col justify-between rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-5 shadow-[var(--shadow-subtle)]">
            <p className="text-xs font-medium text-[var(--text-muted)]">
              {t.mel.stats.totalReach}
            </p>
            <div className="mt-2">
              <p className="font-mono-ui text-3xl font-medium tabular-nums text-[var(--text-primary)]">
                {fmtNum(data.totals.totalReach)}
              </p>
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                {locale === "en"
                  ? "Manual reach across recorded links"
                  : "Akumulasi jangkauan tautan terbit"}
              </p>
            </div>
          </div>

          <div className="flex flex-col justify-between rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-5 shadow-[var(--shadow-subtle)]">
            <p className="text-xs font-medium text-[var(--text-muted)]">
              {locale === "en"
                ? "Active NGO Likes & Comments"
                : "Suka & Komentar (LSM Aktif)"}
            </p>
            <div className="mt-2">
              <div className="flex items-baseline gap-4 font-mono-ui tabular-nums">
                <span className="inline-flex items-baseline gap-1.5 text-2xl font-medium text-[var(--text-primary)]">
                  <span>{fmtNum(data.totals.orgLikes ?? 0)}</span>
                  <span className="text-xs font-normal text-[var(--text-muted)]">
                    {locale === "en" ? "likes" : "suka"}
                  </span>
                </span>
                <span className="inline-flex items-baseline gap-1.5 text-2xl font-medium text-[var(--text-primary)]">
                  <span>{fmtNum(data.totals.orgComments ?? 0)}</span>
                  <span className="text-xs font-normal text-[var(--text-muted)]">
                    {locale === "en" ? "comments" : "komentar"}
                  </span>
                </span>
              </div>
              <p className="mt-1 text-xs tabular-nums text-[var(--text-muted)]">
                {recentPublications.length}{" "}
                {locale === "en"
                  ? "tracked publication links"
                  : "tautan publikasi terlacak"}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Hierarki Visual: 1 Chart Utama Capaian per LSM + 1 Panel Distribusi Platform */}
      <div className="grid gap-6 xl:grid-cols-12">
        <Card className="xl:col-span-8">
          <CardHeader className="flex flex-wrap items-center justify-between gap-2">
            <div className="space-y-0.5">
              <h2 className="inline-flex items-center gap-2 text-base font-medium text-[var(--text-primary)]">
                <BarChart3 size={16} strokeWidth={1.5} aria-hidden="true" />
                <span>{t.mel.targetTitle}</span>
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                {locale === "en"
                  ? `Vertical marker shows the ${PER_NGO_GOAL}-content benchmark per partner NGO`
                  : `Garis penanda vertikal menunjukkan batas target ${PER_NGO_GOAL} konten per LSM mitra`}
              </p>
            </div>
            <div className="flex items-center gap-3 text-xs text-[var(--text-muted)]">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[var(--positive)]" />
                <span>
                  {locale === "en" ? "Met target (2+)" : "Capai target (2+)"}
                </span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[var(--accent)]" />
                <span>{locale === "en" ? "In progress" : "Dalam progres"}</span>
              </span>
            </div>
          </CardHeader>
          <CardContent className="space-y-3.5">
            {data.orgSummaries.length === 0 ? (
              <p className="text-sm text-[var(--text-secondary)]">
                {t.mel.noOrgData}
              </p>
            ) : (
              data.orgSummaries.map((row) => {
                const widthPct = Math.min(
                  100,
                  Math.round((row.readyOrPublishedCount / chartMaxScale) * 100),
                );
                const metNgoTarget =
                  !row.isCoordinator && row.readyOrPublishedCount >= PER_NGO_GOAL;
                return (
                  <div
                    key={row.organizationId}
                    className="grid items-center gap-2 sm:grid-cols-[200px_1fr_auto]"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={cn(
                          "h-2 w-2 shrink-0 rounded-full",
                          metNgoTarget
                            ? "bg-[var(--positive)]"
                            : row.readyOrPublishedCount > 0
                              ? "bg-[var(--accent)]"
                              : "bg-[var(--text-muted)]/40",
                        )}
                        aria-hidden="true"
                      />
                      <span
                        className="truncate text-xs font-medium text-[var(--text-primary)]"
                        title={row.organizationName}
                      >
                        {row.organizationName}
                      </span>
                    </div>

                    <div className="relative h-2.5 w-full overflow-hidden rounded-[4px] bg-[var(--bg-raised)]">
                      <div
                        className={cn(
                          "h-full rounded-[4px] transition-[width] duration-200 ease-[var(--ease-ui)]",
                          metNgoTarget
                            ? "bg-[var(--positive)]"
                            : "bg-[var(--accent)]",
                        )}
                        style={{ width: `${widthPct}%` }}
                      />
                      <span
                        aria-hidden="true"
                        title={`Target ${PER_NGO_GOAL}`}
                        className="absolute inset-y-0 w-px bg-[var(--text-primary)]/40"
                        style={{ left: `${targetTickPct}%` }}
                      />
                    </div>

                    <div className="flex items-center justify-end gap-2 font-mono-ui text-xs tabular-nums text-[var(--text-secondary)]">
                      <span className="font-medium text-[var(--text-primary)]">
                        {row.readyOrPublishedCount}
                      </span>
                      <span className="text-[var(--text-muted)]">
                        ({row.publishedCount} {t.mel.orgCols.published.toLowerCase()} ·{" "}
                        {row.caseCount} {t.mel.orgCols.cases.toLowerCase()})
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>

        {/* Panel Pelengkap: Distribusi Platform Publikasi LSM Aktif */}
        <Card className="xl:col-span-4">
          <CardHeader>
            <h2 className="text-base font-medium text-[var(--text-primary)]">
              {locale === "en"
                ? "Platform reach & interactions"
                : "Sebaran platform publikasi"}
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              {locale === "en"
                ? "Recorded links for your active organization"
                : "Berdasarkan tautan terbit pada LSM Anda"}
            </p>
          </CardHeader>
          <CardContent className="space-y-3.5">
            {platformBreakdown.length === 0 ? (
              <div className="flex flex-col items-start gap-2 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-page)] p-4 text-xs text-[var(--text-secondary)]">
                <Link2 size={15} strokeWidth={1.5} aria-hidden="true" />
                <span>
                  {locale === "en"
                    ? "No manual publication links recorded in this workspace yet."
                    : "Belum ada tautan publikasi manual yang dicatat di LSM ini."}
                </span>
              </div>
            ) : (
              platformBreakdown.map((item) => {
                const barWidth = Math.round(
                  (item.count / maxPlatformCount) * 100,
                );
                return (
                  <div key={item.platform} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-[var(--text-primary)]">
                        {t.platforms[item.platform] ?? item.platform}
                      </span>
                      <span className="font-mono-ui tabular-nums text-[var(--text-secondary)]">
                        {item.count} {locale === "en" ? "posts" : "post"} ·{" "}
                        {fmtNum(item.reachCount)}{" "}
                        {locale === "en" ? "reach" : "jangkau"}
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-[4px] bg-[var(--bg-raised)]">
                      <div
                        className="h-full rounded-[4px] bg-[var(--accent)]"
                        style={{ width: `${barWidth}%` }}
                      />
                    </div>
                    <div className="flex items-center gap-3 font-mono-ui text-[11px] tabular-nums text-[var(--text-muted)]">
                      <span className="inline-flex items-center gap-1">
                        <Heart size={11} strokeWidth={1.5} aria-hidden="true" />
                        <span>{fmtNum(item.likesCount)}</span>
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <MessageSquare
                          size={11}
                          strokeWidth={1.5}
                          aria-hidden="true"
                        />
                        <span>{fmtNum(item.commentsCount)}</span>
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>
      </div>

      {/* Navigasi Tab Rincian Data MEL */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label={t.mel.pageTitle}
          className="flex max-w-full gap-1 overflow-x-auto rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-1"
        >
          {(
            [
              {
                id: "orgs",
                label: `${t.mel.orgTableTitle} (${data.orgSummaries.length})`,
              },
              {
                id: "publications",
                label: `${locale === "en" ? "Publication logs" : "Log publikasi"} (${recentPublications.length})`,
              },
              {
                id: "surveys",
                label: `${t.mel.surveyTableTitle} (${data.recentSurveys.length})`,
              },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={detailTab === tab.id}
              onClick={() => setDetailTab(tab.id)}
              className={
                detailTab === tab.id
                  ? "min-h-9 shrink-0 rounded-[7px] bg-[var(--bg-raised)] px-3.5 text-xs font-medium tabular-nums text-[var(--text-primary)] cursor-pointer"
                  : "min-h-9 shrink-0 rounded-[7px] px-3.5 text-xs font-medium tabular-nums text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              }
            >
              {tab.label}
            </button>
          ))}
        </div>

        {detailTab === "orgs" ? (
          <SelectBox
            ariaLabel={locale === "en" ? "Sort organizations" : "Urutkan LSM"}
            value={orgSort}
            onChange={(val) => setOrgSort(val as OrgSortOrder)}
            className="w-full sm:w-auto sm:min-w-[200px]"
            options={[
              {
                value: "ready_desc",
                label:
                  locale === "en"
                    ? "Most ready/published"
                    : "Siap & terbit terbanyak",
              },
              {
                value: "reach_desc",
                label: locale === "en" ? "Highest reach" : "Jangkauan tertinggi",
              },
              {
                value: "cases_desc",
                label: locale === "en" ? "Most cases" : "Kasus terbanyak",
              },
              {
                value: "name_asc",
                label: locale === "en" ? "Name A–Z" : "Nama LSM A–Z",
              },
            ]}
          />
        ) : detailTab === "publications" ? (
          <SelectBox
            ariaLabel={locale === "en" ? "Filter platform" : "Filter platform"}
            value={pubPlatformFilter}
            onChange={setPubPlatformFilter}
            className="w-full sm:w-auto sm:min-w-[170px]"
            options={[
              { value: "all", label: t.common.filterAll },
              { value: "instagram", label: "Instagram" },
              { value: "tiktok", label: "TikTok" },
              { value: "facebook", label: "Facebook" },
              { value: "x", label: "X" },
              { value: "whatsapp", label: "WhatsApp" },
            ]}
          />
        ) : (
          <div className="flex w-full flex-wrap items-center gap-2 lg:w-auto">
            <div className="relative min-w-0 flex-1 sm:w-56 lg:flex-none">
              <Search
                size={14}
                strokeWidth={1.5}
                className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[var(--text-muted)]"
                aria-hidden="true"
              />
              <input
                type="search"
                aria-label={t.common.search}
                value={surveySearch}
                onChange={(e) => {
                  setSurveySearch(e.target.value);
                  setSurveyPage(1);
                }}
                placeholder={
                  locale === "en" ? "Search feedback" : "Cari catatan survei"
                }
                className="ui-input pl-9"
              />
            </div>
            {surveyOrgOptions.length > 1 ? (
              <SelectBox
                ariaLabel={t.mel.surveyCols.org}
                value={surveyOrgFilter}
                searchable="auto"
                onChange={(val) => {
                  setSurveyOrgFilter(val);
                  setSurveyPage(1);
                }}
                className="w-full sm:w-auto sm:min-w-[175px]"
                options={[
                  { value: "all", label: t.common.filterAll },
                  ...surveyOrgOptions.map((name) => ({
                    value: name,
                    label: name,
                  })),
                ]}
              />
            ) : null}
            <SelectBox
              ariaLabel={t.mel.surveyCols.rating}
              value={surveyRatingFilter}
              onChange={(val) => {
                setSurveyRatingFilter(val as "all" | "high" | "low");
                setSurveyPage(1);
              }}
              className="w-full sm:w-auto sm:min-w-[145px]"
              options={[
                { value: "all", label: t.common.filterAll },
                {
                  value: "high",
                  label: locale === "en" ? "Rating 4–5" : "Skor 4–5",
                },
                {
                  value: "low",
                  label: locale === "en" ? "Rating 1–3" : "Skor 1–3",
                },
              ]}
            />
          </div>
        )}
      </div>

      {/* Konten Tab 1: Rekap Kinerja Konten per LSM */}
      {detailTab === "orgs" ? (
        <Card className="overflow-hidden">
          {sortedOrgs.length === 0 ? (
            <CardContent className="text-sm text-[var(--text-secondary)]">
              {t.mel.noOrgData}
            </CardContent>
          ) : (
            <div
              tabIndex={0}
              role="region"
              aria-label={t.mel.orgTableTitle}
              className="data-table-wrapper"
            >
              <table className="data-table data-table-responsive sm:min-w-[860px]">
                <caption className="visually-hidden">
                  {t.mel.orgTableTitle}
                </caption>
                <thead>
                  <tr>
                    <th scope="col">{t.mel.orgCols.org}</th>
                    <th scope="col" className="text-right">
                      {t.mel.orgCols.cases}
                    </th>
                    <th scope="col" className="text-right">
                      {t.mel.orgCols.drafts}
                    </th>
                    <th scope="col" className="text-right">
                      Checklist
                    </th>
                    <th scope="col" className="text-right">
                      {t.mel.orgCols.ready}
                    </th>
                    <th scope="col" className="text-right">
                      {t.mel.orgCols.published}
                    </th>
                    <th scope="col" className="text-right">
                      {t.mel.orgCols.reach}
                    </th>
                    <th scope="col" className="text-right">
                      {locale === "en" ? "Survey & Ease" : "Survei & Kemudahan"}
                    </th>
                    <th scope="col" className="text-right">
                      {locale === "en" ? "Pilot target" : "Status target"}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {sortedOrgs.map((row) => {
                    const metTarget =
                      !row.isCoordinator &&
                      row.readyOrPublishedCount >= PER_NGO_GOAL;
                    return (
                      <tr key={row.organizationId}>
                        <th
                          scope="row"
                          data-label={t.mel.orgCols.org}
                          className="font-normal"
                        >
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-medium text-[var(--text-primary)]">
                              {row.organizationName}
                            </span>
                            {row.isCoordinator ? (
                              <Badge tone="neutral">
                                {locale === "en" ? "Coordinator" : "Koordinator"}
                              </Badge>
                            ) : null}
                          </div>
                        </th>
                        <td
                          data-label={t.mel.orgCols.cases}
                          className="text-right font-mono-ui tabular-nums"
                        >
                          {fmtNum(row.caseCount)}
                        </td>
                        <td
                          data-label={t.mel.orgCols.drafts}
                          className="text-right font-mono-ui tabular-nums"
                        >
                          {fmtNum(row.draftCount)}
                        </td>
                        <td
                          data-label="Checklist"
                          className="text-right font-mono-ui tabular-nums"
                        >
                          {fmtNum(row.checklistCompletedItems)}
                        </td>
                        <td
                          data-label={t.mel.orgCols.ready}
                          className="text-right font-mono-ui font-medium tabular-nums text-[var(--text-primary)]"
                        >
                          {fmtNum(row.readyOrPublishedCount)}
                        </td>
                        <td
                          data-label={t.mel.orgCols.published}
                          className="text-right font-mono-ui tabular-nums text-[var(--positive)]"
                        >
                          {fmtNum(row.publishedCount)}
                        </td>
                        <td
                          data-label={t.mel.orgCols.reach}
                          className="text-right font-mono-ui tabular-nums"
                        >
                          {fmtNum(row.totalReach)}
                        </td>
                        <td
                          data-label={
                            locale === "en"
                              ? "Survey & Ease"
                              : "Survei & Kemudahan"
                          }
                          className="whitespace-nowrap text-right font-mono-ui text-xs tabular-nums text-[var(--text-secondary)]"
                        >
                          {row.avgRating !== null
                            ? `${row.avgRating}/5 · ${row.avgEaseScore ?? "-"}/5 (${row.surveyCount})`
                            : t.common.none}
                        </td>
                        <td
                          data-label={
                            locale === "en" ? "Pilot target" : "Status target"
                          }
                          className="whitespace-nowrap text-right"
                        >
                          {row.isCoordinator ? (
                            <span className="text-xs text-[var(--text-muted)]">
                              —
                            </span>
                          ) : metTarget ? (
                            <Badge tone="positive">
                              <CheckCircle2
                                size={12}
                                strokeWidth={1.5}
                                aria-hidden="true"
                              />
                              <span>
                                {locale === "en" ? "Met (2+)" : "Tercapai (2+)"}
                              </span>
                            </Badge>
                          ) : (
                            <Badge tone="neutral">
                              <span className="font-mono-ui tabular-nums">
                                {row.readyOrPublishedCount}/{PER_NGO_GOAL}
                              </span>
                            </Badge>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      ) : null}

      {/* Konten Tab 2: Log Publikasi & Metrik */}
      {detailTab === "publications" ? (
        <Card className="overflow-hidden">
          {filteredPublications.length === 0 ? (
            <CardContent className="text-sm text-[var(--text-secondary)]">
              {locale === "en"
                ? "No manual publication logs match this filter."
                : "Belum ada log publikasi manual yang cocok dengan filter."}
            </CardContent>
          ) : (
            <div
              tabIndex={0}
              role="region"
              aria-label={
                locale === "en" ? "Publication logs" : "Log publikasi"
              }
              className="data-table-wrapper"
            >
              <table className="data-table data-table-responsive sm:min-w-[860px]">
                <thead>
                  <tr>
                    <th scope="col">
                      {locale === "en"
                        ? "Post & Related Case"
                        : "Pratinjau & Kasus"}
                    </th>
                    <th scope="col" className="w-28">
                      Platform
                    </th>
                    <th scope="col" className="w-36">
                      {locale === "en"
                        ? "Likes & Comments"
                        : "Suka & Komentar"}
                    </th>
                    <th scope="col" className="w-28 text-right">
                      {t.mel.orgCols.reach}
                    </th>
                    <th scope="col" className="w-32 text-right">
                      {t.mel.surveyCols.date}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filteredPublications.map((pub) => (
                    <tr key={pub.id}>
                      <th
                        scope="row"
                        data-label={
                          locale === "en"
                            ? "Post & Related Case"
                            : "Pratinjau & Kasus"
                        }
                        className="font-normal"
                      >
                        <div className="flex items-start gap-3">
                          <PublicationThumbnail
                            thumbnailUrl={pub.thumbnailUrl}
                            platform={pub.platform}
                            title={pub.previewTitle || pub.caseTitle}
                            href={pub.publishedUrl}
                            size="sm"
                          />
                          <div className="min-w-0 space-y-1">
                            <Link
                              href={`/kasus/${pub.caseId}`}
                              className="line-clamp-1 font-medium text-[var(--text-primary)] hover:text-[var(--accent)] hover:underline"
                            >
                              {pub.caseTitle}
                            </Link>
                            <a
                              href={pub.publishedUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex max-w-[300px] items-center gap-1 truncate text-xs text-[var(--accent)] hover:underline"
                            >
                              <span className="truncate">
                                {pub.previewTitle || pub.publishedUrl}
                              </span>
                              <ExternalLink
                                size={11}
                                strokeWidth={1.5}
                                aria-hidden="true"
                                className="shrink-0"
                              />
                            </a>
                          </div>
                        </div>
                      </th>
                      <td
                        data-label="Platform"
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
                        className="whitespace-nowrap font-mono-ui text-xs tabular-nums"
                      >
                        <div className="flex items-center gap-3 text-[var(--text-secondary)]">
                          <span className="inline-flex items-center gap-1">
                            <Heart size={12} strokeWidth={1.5} aria-hidden="true" />
                            <span>{fmtNum(pub.likesCount)}</span>
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <MessageSquare
                              size={12}
                              strokeWidth={1.5}
                              aria-hidden="true"
                            />
                            <span>{fmtNum(pub.commentsCount)}</span>
                          </span>
                        </div>
                      </td>
                      <td
                        data-label={t.mel.orgCols.reach}
                        className="whitespace-nowrap text-right font-mono-ui text-xs tabular-nums text-[var(--text-primary)]"
                      >
                        {fmtNum(pub.reachCount)}
                      </td>
                      <td
                        data-label={t.mel.surveyCols.date}
                        className="whitespace-nowrap text-right font-mono-ui text-xs tabular-nums text-[var(--text-muted)]"
                      >
                        {fmtDate(pub.publishedAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      ) : null}

      {/* Konten Tab 3: Riwayat Survei Kepuasan */}
      {detailTab === "surveys" ? (
        <Card className="overflow-hidden">
          {filteredSurveys.length === 0 ? (
            <CardContent className="flex flex-wrap items-center justify-between gap-4 py-8">
              <span className="text-sm text-[var(--text-secondary)]">
                {t.mel.noSurveyData}
              </span>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setSurveyOpen(true)}
              >
                <Plus size={14} strokeWidth={1.5} aria-hidden="true" />
                <span>{t.mel.surveyBtn}</span>
              </Button>
            </CardContent>
          ) : (
            <>
              <div
                tabIndex={0}
                role="region"
                aria-label={t.mel.surveyTableTitle}
                className="data-table-wrapper"
              >
                <table className="data-table data-table-responsive sm:min-w-[820px]">
                  <caption className="visually-hidden">
                    {t.mel.surveyTableTitle}
                  </caption>
                  <thead>
                    <tr>
                      <th scope="col">{t.mel.surveyCols.respondent}</th>
                      <th scope="col">{t.mel.surveyCols.org}</th>
                      <th scope="col" className="text-right">
                        {t.mel.surveyCols.rating}
                      </th>
                      <th scope="col" className="text-right">
                        {t.mel.surveyCols.ease}
                      </th>
                      <th scope="col">{t.mel.surveyCols.feedback}</th>
                      <th scope="col" className="text-right">
                        {t.mel.surveyCols.date}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {paginatedSurveys.map((s) => (
                      <tr key={s.id}>
                        <th
                          scope="row"
                          data-label={t.mel.surveyCols.respondent}
                          className="font-normal"
                        >
                          <p className="font-medium text-[var(--text-primary)]">
                            {s.respondentName || t.mel.surveyCols.respondent}
                          </p>
                          {s.caseId && s.caseTitle ? (
                            <Link
                              href={`/kasus/${s.caseId}`}
                              className="mt-0.5 block max-w-[220px] truncate text-xs text-[var(--accent)] hover:underline"
                            >
                              {s.caseTitle}
                            </Link>
                          ) : null}
                        </th>
                        <td
                          data-label={t.mel.surveyCols.org}
                          className="text-sm text-[var(--text-secondary)]"
                        >
                          {s.organizationName}
                        </td>
                        <td
                          data-label={t.mel.surveyCols.rating}
                          className="whitespace-nowrap text-right font-mono-ui tabular-nums"
                        >
                          <Badge
                            tone={
                              s.rating >= 4
                                ? "positive"
                                : s.rating <= 2
                                  ? "danger"
                                  : "warning"
                            }
                          >
                            {s.rating}/5
                          </Badge>
                        </td>
                        <td
                          data-label={t.mel.surveyCols.ease}
                          className="whitespace-nowrap text-right font-mono-ui text-xs tabular-nums text-[var(--text-secondary)]"
                        >
                          {s.easeScore}/5
                        </td>
                        <td
                          data-label={t.mel.surveyCols.feedback}
                          className="text-sm text-[var(--text-secondary)]"
                        >
                          {s.feedback || t.common.none}
                        </td>
                        <td
                          data-label={t.mel.surveyCols.date}
                          className="whitespace-nowrap text-right font-mono-ui text-xs tabular-nums text-[var(--text-muted)]"
                        >
                          {fmtDate(s.createdAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {totalSurveyPages > 1 ? (
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-hairline)] bg-[var(--bg-page)]/50 px-4 py-3">
                  <span className="font-mono-ui text-xs tabular-nums text-[var(--text-muted)]">
                    {safeSurveyPage} / {totalSurveyPages}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={safeSurveyPage <= 1}
                      onClick={() =>
                        setSurveyPage((p) => Math.max(1, p - 1))
                      }
                      aria-label={t.common.previous}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] disabled:opacity-40 cursor-pointer"
                    >
                      <ChevronLeft size={14} strokeWidth={1.5} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      disabled={safeSurveyPage >= totalSurveyPages}
                      onClick={() =>
                        setSurveyPage((p) => Math.min(totalSurveyPages, p + 1))
                      }
                      aria-label={t.common.next}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] disabled:opacity-40 cursor-pointer"
                    >
                      <ChevronRight
                        size={14}
                        strokeWidth={1.5}
                        aria-hidden="true"
                      />
                    </button>
                  </div>
                </div>
              ) : null}
            </>
          )}
        </Card>
      ) : null}

      {/* Popup Dialog Form: Survei Kepuasan */}
      <ModalDialog
        open={surveyOpen}
        onClose={() => setSurveyOpen(false)}
        title={t.mel.modalTitle}
        description={t.mel.modalDesc}
        size="md"
      >
        <form onSubmit={handleSurveySubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="survey-case"
              className="block text-sm font-medium text-[var(--text-primary)]"
            >
              {locale === "en"
                ? "Related case (optional)"
                : "Terkait kasus (opsional)"}
            </label>
            <SelectBox
              id="survey-case"
              value={caseId}
              searchable="auto"
              onChange={setCaseId}
              options={[
                { value: "", label: t.common.filterAll },
                ...data.orgCases.map((c) => ({
                  value: c.id,
                  label: c.title,
                })),
              ]}
            />
          </div>

          <div className="space-y-2">
            <span className="block text-sm font-medium text-[var(--text-primary)]">
              {t.mel.ratingLabel}
            </span>
            <div className="grid grid-cols-5 gap-2">
              {[1, 2, 3, 4, 5].map((val) => {
                const active = rating === val;
                return (
                  <button
                    key={val}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setRating(val)}
                    className={cn(
                      "min-h-11 rounded-[8px] border font-mono-ui text-sm font-medium tabular-nums transition-[color,background-color,border-color] duration-150 cursor-pointer",
                      active
                        ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]"
                        : "border-[var(--border-hairline)] bg-[var(--bg-page)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]",
                    )}
                  >
                    {val}
                  </button>
                );
              })}
            </div>
            <div className="flex justify-between text-[11px] text-[var(--text-muted)]">
              <span>{locale === "en" ? "1 · Poor" : "1 · Kurang"}</span>
              <span>{locale === "en" ? "5 · Very satisfied" : "5 · Sangat puas"}</span>
            </div>
          </div>

          <div className="space-y-2">
            <span className="block text-sm font-medium text-[var(--text-primary)]">
              {t.mel.easeLabel}
            </span>
            <div className="grid grid-cols-5 gap-2">
              {[1, 2, 3, 4, 5].map((val) => {
                const active = easeScore === val;
                return (
                  <button
                    key={val}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setEaseScore(val)}
                    className={cn(
                      "min-h-11 rounded-[8px] border font-mono-ui text-sm font-medium tabular-nums transition-[color,background-color,border-color] duration-150 cursor-pointer",
                      active
                        ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]"
                        : "border-[var(--border-hairline)] bg-[var(--bg-page)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]",
                    )}
                  >
                    {val}
                  </button>
                );
              })}
            </div>
            <div className="flex justify-between text-[11px] text-[var(--text-muted)]">
              <span>{locale === "en" ? "1 · Difficult" : "1 · Sulit"}</span>
              <span>{locale === "en" ? "5 · Effortless" : "5 · Sangat mudah"}</span>
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="survey-feedback"
              className="block text-sm font-medium text-[var(--text-primary)]"
            >
              {t.mel.feedbackLabel}
            </label>
            <textarea
              id="survey-feedback"
              rows={3}
              value={feedbackText}
              onChange={(e) => setFeedbackText(e.target.value)}
              placeholder={t.mel.feedbackPlaceholder}
              className="ui-textarea"
            />
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--border-hairline)] pt-4">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setSurveyOpen(false)}
              disabled={submitting}
            >
              {t.common.cancel}
            </Button>
            <Button type="submit" disabled={submitting}>
              <Send size={14} strokeWidth={1.5} aria-hidden="true" />
              <span>{submitting ? t.common.saving : t.mel.submitBtn}</span>
            </Button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
