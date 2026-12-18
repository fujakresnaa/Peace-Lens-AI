"use client";

import { History, RefreshCw, Search } from "lucide-react";
import { useMemo, useState } from "react";
import type { AiStandardAuditLogRow } from "@/lib/ai-standards-audit";
import { formatWibDate } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";

interface AiStandardsAuditTabProps {
  logs: AiStandardAuditLogRow[];
  loading: boolean;
  locale: "id" | "en";
  onRefresh: () => void;
}

type EntityFilter =
  | "all"
  | "style_guide"
  | "analysis_parameter"
  | "checklist_template"
  | "system_core_rule";

function getEntityLabel(entityType: string, locale: "id" | "en"): string {
  switch (entityType) {
    case "style_guide":
      return locale === "en" ? "Style Guide" : "Pedoman Gaya";
    case "analysis_parameter":
      return locale === "en" ? "Analysis Param" : "Parameter Analisa";
    case "checklist_template":
      return locale === "en" ? "Checklist" : "Checklist";
    case "system_core_rule":
      return locale === "en" ? "Core AI Rule" : "Aturan Inti AI";
    default:
      return entityType;
  }
}

function getActionMeta(
  row: AiStandardAuditLogRow,
  locale: "id" | "en",
): { label: string; tone: "positive" | "accent" | "danger" | "neutral" } {
  const changeType =
    typeof row.metadata.changeType === "string" ? row.metadata.changeType : "";
  if (row.action.endsWith(".created") || changeType === "created") {
    return {
      label: locale === "en" ? "Created" : "Dibuat",
      tone: "positive",
    };
  }
  if (row.action.endsWith(".deleted") || changeType === "deleted") {
    return {
      label: locale === "en" ? "Deleted" : "Dihapus",
      tone: "danger",
    };
  }
  if (row.action.includes("updated") || changeType === "updated") {
    return {
      label: locale === "en" ? "Updated" : "Diperbarui",
      tone: "accent",
    };
  }
  return { label: row.action, tone: "neutral" };
}

function summarizeMetadata(
  row: AiStandardAuditLogRow,
  locale: "id" | "en",
): { primary: string; details: string[] } {
  const meta = row.metadata;
  const code = typeof meta.code === "string" ? meta.code : "";
  const title =
    typeof meta.title === "string"
      ? meta.title
      : typeof meta.labelId === "string"
        ? meta.labelId
        : typeof meta.name === "string"
          ? meta.name
          : typeof meta.domainId === "string"
            ? meta.domainId
            : "";

  const primary =
    code && title
      ? `${code} · ${title}`
      : title || code || row.entityId.slice(0, 8);

  const details: string[] = [];
  if (typeof meta.scope === "string") {
    details.push(
      meta.scope === "global"
        ? locale === "en"
          ? "Shared coalition"
          : "Standar bersama (5 LSM)"
        : locale === "en"
          ? "NGO override"
          : "Tambahan khusus LSM",
    );
  }
  if (typeof meta.parameterGroup === "string") {
    details.push(
      `${locale === "en" ? "Group" : "Kelompok"}: ${meta.parameterGroup}`,
    );
  }
  if (typeof meta.category === "string") {
    details.push(`${locale === "en" ? "Category" : "Kategori"}: ${meta.category}`);
  }
  if (typeof meta.isRequired === "boolean") {
    details.push(
      meta.isRequired
        ? locale === "en"
          ? "Required"
          : "Wajib"
        : locale === "en"
          ? "Optional"
          : "Opsional",
    );
  }
  if (typeof meta.isActive === "boolean") {
    details.push(
      meta.isActive
        ? locale === "en"
          ? "Active"
          : "Aktif"
        : locale === "en"
          ? "Inactive"
          : "Nonaktif",
    );
  }

  return { primary, details };
}

export function AiStandardsAuditTab({
  logs,
  loading,
  locale,
  onRefresh,
}: AiStandardsAuditTabProps) {
  const [entityFilter, setEntityFilter] = useState<EntityFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");

  const filteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return logs.filter((row) => {
      if (entityFilter !== "all" && row.entityType !== entityFilter) {
        return false;
      }
      if (!q) return true;
      const metaText = JSON.stringify(row.metadata).toLowerCase();
      return (
        row.actorName.toLowerCase().includes(q) ||
        row.organizationName.toLowerCase().includes(q) ||
        row.action.toLowerCase().includes(q) ||
        row.entityType.toLowerCase().includes(q) ||
        metaText.includes(q)
      );
    });
  }, [logs, entityFilter, searchQuery]);

  const uniqueActors = useMemo(
    () => new Set(logs.map((l) => l.actorName)).size,
    [logs],
  );
  const latestLog = logs[0] ?? null;

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <Card>
          <CardContent className="py-4">
            <p className="text-xs font-medium text-[var(--text-muted)]">
              {locale === "en"
                ? "Recorded Standard Changes"
                : "Total Perubahan Tercatat"}
            </p>
            <p className="mt-1 font-display text-2xl font-semibold text-[var(--text-primary)]">
              {logs.length}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="py-4">
            <p className="text-xs font-medium text-[var(--text-muted)]">
              {locale === "en" ? "Contributors" : "Pengguna Berkontribusi"}
            </p>
            <p className="mt-1 font-display text-2xl font-semibold text-[var(--text-primary)]">
              {uniqueActors}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="py-4">
            <p className="text-xs font-medium text-[var(--text-muted)]">
              {locale === "en" ? "Latest Update" : "Pembaruan Terakhir"}
            </p>
            {latestLog ? (
              <div className="mt-1">
                <p className="truncate text-sm font-medium text-[var(--text-primary)]">
                  {latestLog.actorName} ({latestLog.organizationName})
                </p>
                <p className="text-xs text-[var(--text-muted)]">
                  {formatWibDate(latestLog.createdAt, locale, {
                    includeTime: true,
                  })}
                </p>
              </div>
            ) : (
              <p className="mt-1 text-sm text-[var(--text-muted)]">-</p>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="flex items-center gap-2 font-display text-lg font-medium text-[var(--text-primary)]">
              <History size={18} strokeWidth={1.6} aria-hidden="true" />
              <span>
                {locale === "en"
                  ? "AI Standards & Configuration Audit Log"
                  : "Log Audit Standar, Parameter & Aturan AI"}
              </span>
            </h2>
            <p className="mt-0.5 text-sm text-[var(--text-secondary)]">
              {locale === "en"
                ? "Tracks who created, updated, or deleted shared style rules, your NGO overrides, case analysis parameters, checklist items, and core AI system rules."
                : "Mencatat siapa yang membuat, memperbarui, maupun menghapus Pedoman Gaya Bersama, aturan khusus LSM Anda, Parameter Analisa Kasus, Checklist Kelayakan, dan Aturan Sistem Inti AI."}
            </p>
          </div>

          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={onRefresh}
            disabled={loading}
          >
            <RefreshCw
              size={14}
              strokeWidth={1.6}
              className={loading ? "animate-spin" : ""}
              aria-hidden="true"
            />
            <span>
              {loading
                ? locale === "en"
                  ? "Refreshing..."
                  : "Memuat..."
                : locale === "en"
                  ? "Refresh log"
                  : "Muat ulang log"}
            </span>
          </Button>
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: "all", label: locale === "en" ? "All" : "Semua" },
                  {
                    id: "style_guide",
                    label: getEntityLabel("style_guide", locale),
                  },
                  {
                    id: "analysis_parameter",
                    label: getEntityLabel("analysis_parameter", locale),
                  },
                  {
                    id: "checklist_template",
                    label: getEntityLabel("checklist_template", locale),
                  },
                  {
                    id: "system_core_rule",
                    label: getEntityLabel("system_core_rule", locale),
                  },
                ] as const
              ).map((pill) => {
                const count =
                  pill.id === "all"
                    ? logs.length
                    : logs.filter((l) => l.entityType === pill.id).length;
                return (
                  <button
                    key={pill.id}
                    type="button"
                    onClick={() => setEntityFilter(pill.id)}
                    className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                      entityFilter === pill.id
                        ? "bg-[var(--accent)] text-white"
                        : "border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    {pill.label} ({count})
                  </button>
                );
              })}
            </div>

            <div className="relative w-full lg:w-72">
              <Search
                size={14}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  locale === "en"
                    ? "Search actor, code, or detail..."
                    : "Cari pelaku, kode, atau detail..."
                }
                className="ui-input pl-8 text-xs"
              />
            </div>
          </div>

          <div className="overflow-x-auto rounded-[var(--radius-md)] border border-[var(--border-hairline)]">
            <table className="w-full min-w-[780px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-xs font-medium uppercase tracking-wide text-[var(--text-muted)]">
                  <th className="w-44 px-4 py-3">
                    {locale === "en" ? "Timestamp (WIB)" : "Waktu (WIB)"}
                  </th>
                  <th className="w-52 px-4 py-3">
                    {locale === "en" ? "Actor & NGO" : "Pelaku & LSM"}
                  </th>
                  <th className="w-36 px-4 py-3">
                    {locale === "en" ? "Module" : "Modul"}
                  </th>
                  <th className="w-28 px-4 py-3">
                    {locale === "en" ? "Action" : "Aksi"}
                  </th>
                  <th className="px-4 py-3">
                    {locale === "en"
                      ? "Target & Summary"
                      : "Target & Ringkasan Perubahan"}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {filteredLogs.length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-4 py-8 text-center text-sm text-[var(--text-muted)]"
                    >
                      {locale === "en"
                        ? "No change logs found yet for this filter."
                        : "Belum ada catatan riwayat perubahan untuk filter ini."}
                    </td>
                  </tr>
                ) : (
                  filteredLogs.map((row) => {
                    const actionMeta = getActionMeta(row, locale);
                    const summary = summarizeMetadata(row, locale);
                    return (
                      <tr
                        key={row.id}
                        className="align-top transition hover:bg-[var(--bg-subtle)]/50"
                      >
                        <td className="px-4 py-3 text-xs text-[var(--text-secondary)]">
                          {formatWibDate(row.createdAt, locale, {
                            includeTime: true,
                          })}
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-medium text-[var(--text-primary)]">
                            {row.actorName}
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-[var(--text-muted)]">
                            <span>{row.organizationName}</span>
                            {row.actorRole ? (
                              <Badge tone="neutral">{row.actorRole}</Badge>
                            ) : null}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <Badge tone="neutral">
                            {getEntityLabel(row.entityType, locale)}
                          </Badge>
                        </td>
                        <td className="px-4 py-3">
                          <Badge tone={actionMeta.tone}>
                            {actionMeta.label}
                          </Badge>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-medium text-[var(--text-primary)]">
                            {summary.primary}
                          </div>
                          {summary.details.length > 0 ? (
                            <div className="mt-1 flex flex-wrap gap-1.5">
                              {summary.details.map((detail) => (
                                <span
                                  key={detail}
                                  className="rounded bg-[var(--bg-subtle)] px-2 py-0.5 text-[11px] text-[var(--text-secondary)]"
                                >
                                  {detail}
                                </span>
                              ))}
                            </div>
                          ) : null}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
