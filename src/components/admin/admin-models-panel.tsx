"use client";

import {
  Activity,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Download,
  KeyRound,
  Loader2,
  Power,
  RefreshCw,
  Save,
  SlidersHorizontal,
} from "lucide-react";
import { useState } from "react";
import type {
  LiveModelProbeResult,
  PerModelUsageRow,
  ProviderQuotaInfo,
} from "@/lib/model-routing";
import { useI18n } from "@/components/layout/i18n-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { ModalDialog } from "@/components/ui/modal-dialog";
import { SelectBox } from "@/components/ui/select-box";

interface CandidateModel {
  name: string;
  envBinding: string;
  rpm: number | null;
}

interface RouteConfigRow {
  id: string;
  aliasName: string;
  primaryModel: string;
  fallbackOrder: string[];
  isEnabled: boolean;
  maxOutputTokens: number;
  outputTokenTarget: number | null;
  updatedAt: string | Date;
}

interface UsageLogRow {
  id: string;
  workflowName: string;
  aliasUsed: string;
  actualProviderModel: string;
  completionTokens: number;
  latencyMs: number;
  status: "success" | "fallback_success" | "rate_limited" | "error";
  errorCode: string | null;
  createdAt: string | Date;
}

interface AdminModelsOverviewProps {
  initialData: {
    candidates: CandidateModel[];
    routes: RouteConfigRow[];
    summary: {
      totalRequests: number;
      successCount: number;
      fallbackSuccessCount: number;
      rateLimitedCount: number;
      errorCount: number;
      totalTokens: number;
      avgLatencyMs: number;
    };
    perModelUsage: PerModelUsageRow[];
    providerQuotas: ProviderQuotaInfo[];
    recentLogs: UsageLogRow[];
    litellmHealth: { reachable: boolean; statusText: string };
    configSource?: string;
    configWarning?: string | null;
  };
}

export function AdminModelsPanel({ initialData }: AdminModelsOverviewProps) {
  const { locale, t } = useI18n();
  const [data, setData] = useState(initialData);
  const [editingAlias, setEditingAlias] = useState<string | null>(null);
  const [primaryDraft, setPrimaryDraft] = useState("");
  const [fallbackDraft, setFallbackDraft] = useState<string[]>([]);
  const [enabledDraft, setEnabledDraft] = useState(true);
  const [maxTokensDraft, setMaxTokensDraft] = useState("2000");
  const [targetTokensDraft, setTargetTokensDraft] = useState("");
  const [togglingAlias, setTogglingAlias] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [liveModels, setLiveModels] = useState<string[] | null>(null);
  const [modelProbes, setModelProbes] = useState<
    Record<string, LiveModelProbeResult>
  >({});
  const [feedback, setFeedback] = useState<{
    tone: "positive" | "danger";
    text: string;
  } | null>(null);

  const aliasDescriptions: Record<string, string> =
    locale === "en"
      ? {
          "analysis-model":
            "Workflow 1 — Narrative analysis, risk level & NVE indication",
          "draft-model":
            "Workflow 2 — Counter-narrative draft options from RAG & AI standards",
          "check-model":
            "Workflow 3 — Independent checklist verification (ETK-03 & compliance)",
        }
      : {
          "analysis-model":
            "Alur 1 — Analisis narasi, tingkat risiko, dan indikasi NVE",
          "draft-model":
            "Alur 2 — Penyusun 2–3 opsi draf dari RAG & Standar AI",
          "check-model":
            "Alur 3 — Pemeriksa checklist independen (ETK-03 & lainnya)",
        };

  async function refreshOverview() {
    const res = await fetch("/api/admin/models");
    if (res.ok) {
      const fresh = await res.json();
      setData(fresh);
    }
  }

  function openRouteEditor(route: RouteConfigRow) {
    setFeedback(null);
    setPrimaryDraft(route.primaryModel);
    setFallbackDraft([...route.fallbackOrder]);
    setEnabledDraft(route.isEnabled);
    setMaxTokensDraft(String(route.maxOutputTokens));
    setTargetTokensDraft(
      route.outputTokenTarget ? String(route.outputTokenTarget) : "",
    );
    setEditingAlias(route.aliasName);
  }

  async function handleQuickToggleEnabled(route: RouteConfigRow) {
    setFeedback(null);
    setTogglingAlias(route.aliasName);
    try {
      const res = await fetch("/api/admin/models", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          aliasName: route.aliasName,
          primaryModel: route.primaryModel,
          fallbackOrder: route.fallbackOrder,
          isEnabled: !route.isEnabled,
          maxOutputTokens: route.maxOutputTokens,
          outputTokenTarget: route.outputTokenTarget,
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
      await refreshOverview();
      setFeedback({
        tone: "positive",
        text: !route.isEnabled
          ? locale === "en"
            ? `${route.aliasName} enabled.`
            : `Prompting ${route.aliasName} diaktifkan kembali.`
          : locale === "en"
            ? `${route.aliasName} disabled.`
            : `Prompting ${route.aliasName} dinonaktifkan sementara.`,
      });
    } catch {
      setFeedback({ tone: "danger", text: t.common.networkError });
    } finally {
      setTogglingAlias(null);
    }
  }

  async function handleVerifyLiteLlm() {
    setFeedback(null);
    setVerifying(true);
    try {
      const res = await fetch("/api/admin/models/verify", { method: "POST" });
      const payload = await res.json();
      setLiveModels(payload.models ?? []);
      if (Array.isArray(payload.providerQuotas)) {
        setData((prev) => ({
          ...prev,
          providerQuotas: payload.providerQuotas,
        }));
      }
      if (payload.modelProbes && typeof payload.modelProbes === "object") {
        setModelProbes(payload.modelProbes);
      }
      setFeedback({
        tone: payload.reachable ? "positive" : "danger",
        text: payload.message || t.adminModels.probeHint,
      });
    } catch {
      setFeedback({
        tone: "danger",
        text: t.common.networkError,
      });
    } finally {
      setVerifying(false);
    }
  }

  function moveFallback(index: number, direction: -1 | 1) {
    setFallbackDraft((prev) => {
      const list = [...prev];
      const nextIndex = index + direction;
      if (nextIndex < 0 || nextIndex >= list.length) return prev;
      const [moved] = list.splice(index, 1);
      list.splice(nextIndex, 0, moved);
      return list;
    });
  }

  function toggleFallbackCandidate(candidateName: string) {
    if (candidateName === primaryDraft) return;
    setFallbackDraft((prev) =>
      prev.includes(candidateName)
        ? prev.filter((n) => n !== candidateName)
        : [...prev, candidateName],
    );
  }

  async function handleSaveRoute() {
    if (!editingAlias) return;
    setFeedback(null);

    const parsedMax = Number(maxTokensDraft);
    const parsedTarget =
      targetTokensDraft.trim() === "" ? null : Number(targetTokensDraft);

    if (!Number.isInteger(parsedMax) || parsedMax < 128 || parsedMax > 16384) {
      setFeedback({
        tone: "danger",
        text:
          locale === "en"
            ? "Max output tokens must be between 128 and 16384."
            : "Maks. output token harus berupa angka antara 128 sampai 16384.",
      });
      return;
    }
    if (
      parsedTarget !== null &&
      (!Number.isInteger(parsedTarget) ||
        parsedTarget < 64 ||
        parsedTarget > parsedMax)
    ) {
      setFeedback({
        tone: "danger",
        text:
          locale === "en"
            ? "Target output tokens must be between 64 and max output tokens."
            : "Target output token harus antara 64 hingga nilai maks. output token.",
      });
      return;
    }

    setSaving(true);

    try {
      const res = await fetch("/api/admin/models", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          aliasName: editingAlias,
          primaryModel: primaryDraft,
          fallbackOrder: fallbackDraft,
          isEnabled: enabledDraft,
          maxOutputTokens: parsedMax,
          outputTokenTarget: parsedTarget,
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

      const savedName = editingAlias;
      setEditingAlias(null);
      await refreshOverview();
      setFeedback({
        tone: "positive",
        text: payload.syncedConfigFile
          ? `${savedName} -> litellm/config.yaml & DB`
          : `${savedName} -> DB`,
      });
    } catch {
      setFeedback({
        tone: "danger",
        text: t.common.networkError,
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-medium tracking-tight text-[var(--text-primary)] sm:text-[28px]">
            {t.adminModels.pageTitle}
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            {t.adminModels.pageDesc}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={data.litellmHealth.reachable ? "positive" : "warning"}>
            {data.litellmHealth.reachable
              ? t.adminModels.gatewayConnected
              : t.adminModels.gatewayOffline}
          </Badge>
          <Button
            variant="secondary"
            size="sm"
            disabled={verifying}
            onClick={handleVerifyLiteLlm}
          >
            {verifying ? (
              <Loader2 size={14} strokeWidth={1.5} className="animate-spin" aria-hidden="true" />
            ) : (
              <CheckCircle2 size={14} strokeWidth={1.5} aria-hidden="true" />
            )}
            <span>
              {verifying
                ? t.adminModels.verifyingQuotaBtn
                : t.adminModels.verifyQuotaBtn}
            </span>
          </Button>
          <Button variant="secondary" size="sm" onClick={refreshOverview}>
            <RefreshCw size={14} strokeWidth={1.5} aria-hidden="true" />
            <span>{t.adminModels.refreshBtn}</span>
          </Button>
        </div>
      </div>

      {data.configWarning ? (
        <div
          role="status"
          className="rounded-[8px] border border-[var(--warning)] bg-[var(--warning-tint)] px-4 py-3 text-xs text-[var(--warning)]"
        >
          {data.configWarning}
        </div>
      ) : null}

      {liveModels && liveModels.length > 0 ? (
        <div className="rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-card)] px-4 py-3 text-xs">
          <span className="font-medium text-[var(--text-primary)]">
            LiteLLM (/v1/models):{" "}
          </span>
          <span className="font-mono-ui text-[var(--text-secondary)]">
            {liveModels.join(", ")}
          </span>
        </div>
      ) : null}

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

      {/* Ringkasan Statistik Sistem */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-[14px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-5 shadow-[var(--shadow-subtle)]">
          <p className="text-xs font-medium text-[var(--text-muted)]">
            {t.adminModels.stats.totalCalls}
          </p>
          <p className="mt-2 font-mono-ui text-3xl font-medium text-[var(--text-primary)]">
            {data.summary.totalRequests}
          </p>
        </div>
        <div className="rounded-[14px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-5 shadow-[var(--shadow-subtle)]">
          <p className="text-xs font-medium text-[var(--text-muted)]">
            {t.adminModels.stats.fallbackCount}
          </p>
          <p className="mt-2 font-mono-ui text-3xl font-medium text-[var(--accent)]">
            {data.summary.fallbackSuccessCount}
          </p>
        </div>
        <div className="rounded-[14px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-5 shadow-[var(--shadow-subtle)]">
          <p className="text-xs font-medium text-[var(--text-muted)]">
            {t.adminModels.rateLimitedCallsStat}
          </p>
          <p className="mt-2 font-mono-ui text-3xl font-medium text-[var(--warning)]">
            {data.summary.rateLimitedCount}
          </p>
        </div>
        <div className="rounded-[14px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-5 shadow-[var(--shadow-subtle)]">
          <p className="text-xs font-medium text-[var(--text-muted)]">
            {t.adminModels.stats.avgLatency}
          </p>
          <p className="mt-2 font-mono-ui text-3xl font-medium text-[var(--text-primary)]">
            {data.summary.avgLatencyMs} ms
          </p>
        </div>
      </div>

      {/* Status API Key & Kuota Penyedia */}
      <Card>
        <CardHeader className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="inline-flex items-center gap-2 text-lg font-medium text-[var(--text-primary)]">
              <KeyRound size={17} strokeWidth={1.5} aria-hidden="true" />
              <span>{t.adminModels.providerKeysTitle}</span>
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              {t.adminModels.providerKeysDesc}
            </p>
          </div>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-3">
          {data.providerQuotas.map((pq) => {
            const hasDaily =
              typeof pq.freeDailyLimit === "number" && pq.freeDailyLimit > 0;
            const usedPct = hasDaily
              ? Math.min(
                  100,
                  Math.round(((pq.freeDailyUsed ?? 0) / (pq.freeDailyLimit ?? 1)) * 100),
                )
              : 0;
            return (
              <div
                key={pq.provider}
                className="flex flex-col justify-between gap-3 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-page)] p-4"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium text-[var(--text-primary)]">
                      {pq.provider}
                    </span>
                    <Badge
                      tone={
                        pq.valid
                          ? "positive"
                          : pq.configured
                            ? "danger"
                            : "neutral"
                      }
                    >
                      {pq.valid
                        ? t.adminModels.keyValidBadge
                        : pq.configured
                          ? t.adminModels.keyErrorBadge
                          : t.adminModels.keyMissingBadge}
                    </Badge>
                  </div>
                  <p className="font-mono-ui text-xs text-[var(--text-muted)]">
                    {pq.keyEnv}
                  </p>
                  <p className="text-xs text-[var(--text-secondary)]">
                    {pq.summary}
                  </p>
                </div>

                {hasDaily ? (
                  <div className="space-y-1.5 border-t border-[var(--border-hairline)] pt-2.5">
                    <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                      <span>{t.adminModels.openRouterFreeQuota}</span>
                      <span className="font-mono-ui text-[var(--text-primary)]">
                        {pq.freeDailyUsed ?? 0}/{pq.freeDailyLimit}
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-raised)]">
                      <div
                        className="h-full rounded-full bg-[var(--accent)]"
                        style={{ width: `${usedPct}%` }}
                      />
                    </div>
                    <p className="font-mono-ui text-[11px] text-[var(--positive)]">
                      {t.adminModels.remainingPrefix}: {pq.freeDailyRemaining ?? 0}{" "}
                      {t.adminModels.requestsUnit}
                    </p>
                  </div>
                ) : null}
              </div>
            );
          })}
        </CardContent>
      </Card>

      {/* Tabel Kuota & Limit per Model */}
      <Card className="overflow-hidden">
        <CardHeader className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-medium text-[var(--text-primary)]">
              {t.adminModels.perModelQuotaTitle}
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              {t.adminModels.perModelQuotaDesc}
            </p>
          </div>
          <span className="text-xs text-[var(--text-muted)]">
            {Object.keys(modelProbes).length === 0 ? t.adminModels.probeHint : ""}
          </span>
        </CardHeader>
        <div
          tabIndex={0}
          role="region"
          aria-label={t.adminModels.perModelQuotaTitle}
          className="data-table-wrapper"
        >
          <table className="data-table data-table-responsive">
            <thead>
              <tr>
                <th scope="col">{t.adminModels.tableModelQuotaCols.model}</th>
                <th scope="col">{t.adminModels.tableModelQuotaCols.provider}</th>
                <th scope="col">{t.adminModels.tableModelQuotaCols.keyStatus}</th>
                <th scope="col">{t.adminModels.tableModelQuotaCols.rateLimit}</th>
                <th scope="col" className="text-right">
                  {t.adminModels.tableModelQuotaCols.usageStats}
                </th>
                <th scope="col" className="text-right">
                  {t.adminModels.tableModelQuotaCols.avgLatency}
                </th>
                <th scope="col">{t.adminModels.tableModelQuotaCols.lastStatus}</th>
              </tr>
            </thead>
            <tbody>
              {data.perModelUsage.map((row) => {
                const probe = modelProbes[row.name];
                return (
                  <tr key={row.name}>
                    <th
                      scope="row"
                      data-label={t.adminModels.tableModelQuotaCols.model}
                      className="font-normal"
                    >
                      <p className="font-mono-ui text-xs font-medium text-[var(--text-primary)]">
                        {row.name}
                      </p>
                      <p className="mt-0.5 font-mono-ui text-[11px] text-[var(--text-muted)]">
                        {row.modelId}
                      </p>
                    </th>
                    <td
                      data-label={t.adminModels.tableModelQuotaCols.provider}
                      className="whitespace-nowrap text-xs text-[var(--text-secondary)]"
                    >
                      {row.provider}
                    </td>
                    <td
                      data-label={t.adminModels.tableModelQuotaCols.keyStatus}
                      className="whitespace-nowrap"
                    >
                      <Badge tone={row.keyConfigured ? "positive" : "neutral"}>
                        {row.keyConfigured
                          ? t.adminModels.keyValidBadge
                          : t.adminModels.keyMissingBadge}
                      </Badge>
                    </td>
                    <td
                      data-label={t.adminModels.tableModelQuotaCols.rateLimit}
                      className="font-mono-ui text-xs text-[var(--text-secondary)]"
                    >
                      {probe?.limitRequests || probe?.limitTokens ? (
                        <div className="space-y-0.5">
                          {probe.limitRequests ? (
                            <p>
                              Req: {probe.remainingRequests ?? "?"}/{probe.limitRequests}
                              {probe.resetRequests ? ` (${probe.resetRequests})` : ""}
                            </p>
                          ) : null}
                          {probe.limitTokens ? (
                            <p>
                              TPM: {probe.remainingTokens ?? "?"}/{probe.limitTokens}
                            </p>
                          ) : null}
                        </div>
                      ) : row.configuredRpm ? (
                        <span>{row.configuredRpm} RPM (LiteLLM)</span>
                      ) : (
                        <span>{t.common.none}</span>
                      )}
                    </td>
                    <td
                      data-label={t.adminModels.tableModelQuotaCols.usageStats}
                      className="whitespace-nowrap text-right font-mono-ui text-xs"
                    >
                      <span className="text-[var(--text-primary)]">
                        {row.requestsCount} req
                      </span>
                      <span className="block text-[11px] text-[var(--text-muted)]">
                        {row.totalTokens} tok
                      </span>
                    </td>
                    <td
                      data-label={t.adminModels.tableModelQuotaCols.avgLatency}
                      className="whitespace-nowrap text-right font-mono-ui text-xs text-[var(--text-secondary)]"
                    >
                      {probe?.latencyMs ?? row.avgLatencyMs} ms
                    </td>
                    <td
                      data-label={t.adminModels.tableModelQuotaCols.lastStatus}
                      className="whitespace-nowrap text-xs"
                    >
                      {probe ? (
                        <Badge
                          tone={
                            probe.status === "ok"
                              ? "positive"
                              : probe.status === "rate_limited"
                                ? "warning"
                                : probe.status === "missing_key"
                                  ? "neutral"
                                  : "danger"
                          }
                        >
                          {probe.note}
                        </Badge>
                      ) : (
                        <span className="text-[var(--text-muted)]">{t.common.none}</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Tabel Konfigurasi Routing Model */}
      <Card className="overflow-hidden">
        <CardHeader>
          <h2 className="text-lg font-medium text-[var(--text-primary)]">
            {t.adminModels.routingTitle}
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">
            {t.adminModels.modalDesc}
          </p>
        </CardHeader>
        <div
          tabIndex={0}
          role="region"
          aria-label={t.adminModels.routingTitle}
          className="data-table-wrapper"
        >
          <table className="data-table data-table-responsive">
            <thead>
              <tr>
                <th scope="col">{t.adminModels.routingCols.alias}</th>
                <th scope="col">{t.adminModels.purposeCol}</th>
                <th scope="col">
                  {locale === "en" ? "Prompting" : "Status prompting"}
                </th>
                <th scope="col">
                  {locale === "en" ? "Output budget" : "Token output"}
                </th>
                <th scope="col">{t.adminModels.routingCols.primary}</th>
                <th scope="col">{t.adminModels.routingCols.fallbacks}</th>
                <th scope="col" className="text-right">
                  {t.adminModels.actionCol}
                </th>
              </tr>
            </thead>
            <tbody>
              {data.routes.map((route) => (
                <tr key={route.aliasName}>
                  <th
                    scope="row"
                    data-label={t.adminModels.routingCols.alias}
                    className="whitespace-nowrap font-mono-ui font-medium text-[var(--text-primary)]"
                  >
                    {route.aliasName}
                  </th>
                  <td
                    data-label={t.adminModels.purposeCol}
                    className="max-w-[260px] text-xs leading-5 text-[var(--text-secondary)]"
                  >
                    {aliasDescriptions[route.aliasName] ?? t.common.none}
                  </td>
                  <td
                    data-label={
                      locale === "en" ? "Prompting" : "Status prompting"
                    }
                    className="whitespace-nowrap"
                  >
                    <Badge tone={route.isEnabled ? "positive" : "danger"}>
                      {route.isEnabled
                        ? locale === "en"
                          ? "Enabled"
                          : "Aktif"
                        : locale === "en"
                          ? "Disabled"
                          : "Nonaktif"}
                    </Badge>
                  </td>
                  <td
                    data-label={
                      locale === "en" ? "Output budget" : "Token output"
                    }
                    className="whitespace-nowrap font-mono-ui text-xs text-[var(--text-secondary)]"
                  >
                    <div>
                      {locale === "en" ? "Target" : "Target"}:{" "}
                      {route.outputTokenTarget ?? "auto"}
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)]">
                      {locale === "en" ? "Max" : "Maks"}: {route.maxOutputTokens}
                    </div>
                  </td>
                  <td
                    data-label={t.adminModels.routingCols.primary}
                    className="whitespace-nowrap"
                  >
                    <Badge tone="accent" className="font-mono-ui">
                      {route.primaryModel}
                    </Badge>
                  </td>
                  <td
                    data-label={t.adminModels.routingCols.fallbacks}
                    className="max-w-[240px] font-mono-ui text-xs text-[var(--text-secondary)]"
                  >
                    {route.fallbackOrder.length > 0
                      ? route.fallbackOrder.join(" → ")
                      : t.common.none}
                  </td>
                  <td
                    data-label={t.adminModels.actionCol}
                    className="whitespace-nowrap text-right"
                  >
                    <div className="inline-flex items-center justify-end gap-1.5">
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={togglingAlias === route.aliasName}
                        title={
                          route.isEnabled
                            ? locale === "en"
                              ? "Disable prompting"
                              : "Matikan prompting"
                            : locale === "en"
                              ? "Enable prompting"
                              : "Aktifkan prompting"
                        }
                        onClick={() => void handleQuickToggleEnabled(route)}
                      >
                        <Power
                          size={13}
                          strokeWidth={1.5}
                          className={
                            route.isEnabled
                              ? "text-[var(--positive)]"
                              : "text-[var(--danger)]"
                          }
                          aria-hidden="true"
                        />
                        <span>
                          {route.isEnabled
                            ? locale === "en"
                              ? "On"
                              : "Aktif"
                            : locale === "en"
                              ? "Off"
                              : "Mati"}
                        </span>
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => openRouteEditor(route)}
                      >
                        <SlidersHorizontal size={13} strokeWidth={1.5} aria-hidden="true" />
                        <span>{t.adminModels.editRoutingBtn}</span>
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Tabel Log Pemakaian Kuota */}
      <Card className="overflow-hidden">
        <CardHeader className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Activity size={17} strokeWidth={1.5} aria-hidden="true" />
            <h2 className="text-lg font-medium text-[var(--text-primary)]">
              {t.adminModels.usageTitle}
            </h2>
          </div>
          <span className="font-mono-ui text-xs text-[var(--text-muted)]">
            {data.summary.totalTokens} ({t.adminModels.totalTokensLabel})
          </span>
        </CardHeader>
        {data.recentLogs.length === 0 ? (
          <CardContent className="text-sm text-[var(--text-secondary)]">
            {t.adminModels.noUsageYet}
          </CardContent>
        ) : (
          <div
            tabIndex={0}
            role="region"
            aria-label={t.adminModels.usageTitle}
            className="data-table-wrapper"
          >
            <table className="data-table data-table-responsive">
              <thead>
                <tr>
                  <th scope="col">{t.adminModels.usageCols.workflow}</th>
                  <th scope="col">{t.adminModels.usageCols.alias}</th>
                  <th scope="col">{t.adminModels.usageCols.status}</th>
                  <th scope="col" className="text-right">
                    {t.adminModels.usageCols.latency}
                  </th>
                  <th scope="col">{t.adminModels.usageCols.modelUsed}</th>
                </tr>
              </thead>
              <tbody>
                {data.recentLogs.map((log) => (
                  <tr key={log.id}>
                    <th
                      scope="row"
                      data-label={t.adminModels.usageCols.workflow}
                      className="font-medium text-[var(--text-primary)]"
                    >
                      {log.workflowName}
                    </th>
                    <td
                      data-label={t.adminModels.usageCols.alias}
                      className="whitespace-nowrap font-mono-ui text-xs text-[var(--text-secondary)]"
                    >
                      {log.aliasUsed}
                    </td>
                    <td
                      data-label={t.adminModels.usageCols.status}
                      className="whitespace-nowrap"
                    >
                      <Badge
                        tone={
                          log.status === "success"
                            ? "positive"
                            : log.status === "fallback_success"
                              ? "accent"
                              : log.status === "rate_limited"
                                ? "warning"
                                : "danger"
                        }
                      >
                        {log.status}
                      </Badge>
                    </td>
                    <td
                      data-label={t.adminModels.usageCols.latency}
                      className="whitespace-nowrap text-right font-mono-ui text-xs text-[var(--text-secondary)]"
                    >
                      {log.latencyMs} ms
                    </td>
                    <td
                      data-label={t.adminModels.usageCols.modelUsed}
                      className="font-mono-ui text-xs text-[var(--text-muted)]"
                    >
                      {log.actualProviderModel || log.errorCode || t.common.none}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Ekspor Konfigurasi */}
      <Card>
        <CardHeader className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-medium text-[var(--text-primary)]">
              {t.adminModels.exportTitle}
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              {t.adminModels.exportDesc}
            </p>
          </div>
          <a
            href="/api/admin/export-bundle"
            className="inline-flex min-h-10 items-center gap-2 rounded-[8px] bg-[var(--accent)] px-4 text-xs font-medium text-[var(--accent-fg)] hover:bg-[var(--accent-hover)]"
          >
            <Download size={14} strokeWidth={1.5} aria-hidden="true" />
            <span>{t.adminModels.exportBundleBtn}</span>
          </a>
        </CardHeader>
        <CardContent>
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {[
              { key: "01-analisis.yml", label: "01-analisis.yml" },
              { key: "02-draf.yml", label: "02-draf.yml" },
              { key: "03-cek.yml", label: "03-cek.yml" },
              { key: "04-autofix.yml", label: "04-autofix.yml" },
              { key: "analisis.system.txt", label: "analisis.system.txt" },
              { key: "draf.system.txt", label: "draf.system.txt" },
              { key: "cek.system.txt", label: "cek.system.txt" },
              { key: "autofix.system.txt", label: "autofix.system.txt" },
              { key: "checklist-peacelens.txt", label: "checklist-peacelens.txt" },
              { key: "default-checklist.json", label: "default-checklist.json" },
              { key: "default-style.json", label: "default-style.json" },
              { key: "system-core-rules.json", label: "system-core-rules.json" },
              { key: "analysis-parameters.json", label: "analysis-parameters.json" },
              { key: "litellm-config.yaml", label: "litellm/config.yaml" },
            ].map((item) => (
              <a
                key={item.key}
                href={`/api/admin/export-bundle?file=${item.key}`}
                className="inline-flex min-h-10 items-center justify-between gap-2 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-page)] px-3 font-mono-ui text-xs font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)]"
              >
                <span>{item.label}</span>
                <Download size={14} strokeWidth={1.5} className="shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
              </a>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Popup Dialog Form: Atur Model & Urutan Cadangan */}
      <ModalDialog
        open={editingAlias !== null}
        onClose={() => setEditingAlias(null)}
        title={`${t.adminModels.modalTitle}: ${editingAlias ?? ""}`}
        description={
          editingAlias ? aliasDescriptions[editingAlias] : undefined
        }
        size="md"
      >
        <div className="space-y-4">
          <div className="flex items-start justify-between gap-3 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-page)] p-3.5">
            <div className="space-y-0.5">
              <label
                htmlFor="modal-workflow-enabled"
                className="text-sm font-medium text-[var(--text-primary)]"
              >
                {locale === "en"
                  ? "Enable AI prompting for this workflow"
                  : "Aktifkan prompting AI untuk alur ini"}
              </label>
              <p className="text-xs text-[var(--text-muted)]">
                {locale === "en"
                  ? "When disabled, requests are blocked gracefully without losing user input."
                  : "Saat dimatikan, pemanggilan AI ditahan secara aman tanpa menghilangkan input pengguna."}
              </p>
            </div>
            <input
              id="modal-workflow-enabled"
              type="checkbox"
              checked={enabledDraft}
              onChange={(e) => setEnabledDraft(e.target.checked)}
              className="mt-1 h-4 w-4 accent-[var(--accent)] cursor-pointer"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="modal-target-tokens"
                className="block text-sm font-medium text-[var(--text-primary)]"
              >
                {locale === "en"
                  ? "Target output tokens"
                  : "Target output token"}
              </label>
              <input
                id="modal-target-tokens"
                type="number"
                min={64}
                max={16384}
                step={50}
                value={targetTokensDraft}
                onChange={(e) => setTargetTokensDraft(e.target.value)}
                placeholder={locale === "en" ? "Auto" : "Otomatis"}
                className="ui-input font-mono-ui"
              />
              <p className="text-[11px] text-[var(--text-muted)]">
                {locale === "en"
                  ? "Soft guidance added to prompt."
                  : "Arahan panjang ideal pada system prompt."}
              </p>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="modal-max-tokens"
                className="block text-sm font-medium text-[var(--text-primary)]"
              >
                {locale === "en"
                  ? "Max output tokens (max_tokens)"
                  : "Maks. output token (max_tokens)"}
              </label>
              <input
                id="modal-max-tokens"
                type="number"
                min={128}
                max={16384}
                step={100}
                required
                value={maxTokensDraft}
                onChange={(e) => setMaxTokensDraft(e.target.value)}
                className="ui-input font-mono-ui"
              />
              <p className="text-[11px] text-[var(--text-muted)]">
                {locale === "en"
                  ? "Hard limit sent to LiteLLM (128–16384)."
                  : "Batas keras yang dikirim ke LiteLLM (128–16384)."}
              </p>
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="modal-primary-model"
              className="block text-sm font-medium text-[var(--text-primary)]"
            >
              {t.adminModels.primaryLabel}
            </label>
            <SelectBox
              id="modal-primary-model"
              value={primaryDraft}
              searchable
              onChange={(nextPrimary) => {
                setPrimaryDraft(nextPrimary);
                setFallbackDraft((prev) => prev.filter((x) => x !== nextPrimary));
              }}
              options={data.candidates.map((c) => ({
                value: c.name,
                label: c.name,
                description:
                  c.rpm !== null
                    ? `${c.envBinding} · ~${c.rpm} RPM`
                    : c.envBinding,
                keywords: c.envBinding,
              }))}
            />
          </div>

          <div className="space-y-2">
            <p className="text-sm font-medium text-[var(--text-primary)]">
              {t.adminModels.routingCols.fallbacks}
            </p>
            {fallbackDraft.length === 0 ? (
              <p className="rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-page)] px-3 py-2 text-xs text-[var(--text-muted)]">
                {t.common.noData}
              </p>
            ) : (
              <ul className="space-y-1.5">
                {fallbackDraft.map((fb, idx) => (
                  <li
                    key={fb}
                    className="flex items-center justify-between gap-2 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-page)] px-3 py-2 text-xs"
                  >
                    <span className="font-mono-ui text-[var(--text-primary)]">
                      {idx + 1}. {fb}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => moveFallback(idx, -1)}
                        disabled={idx === 0}
                        aria-label={`Move ${fb} up`}
                        className="rounded-[6px] p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-raised)] disabled:opacity-40 cursor-pointer"
                      >
                        <ArrowUp size={14} strokeWidth={1.5} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveFallback(idx, 1)}
                        disabled={idx === fallbackDraft.length - 1}
                        aria-label={`Move ${fb} down`}
                        className="rounded-[6px] p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-raised)] disabled:opacity-40 cursor-pointer"
                      >
                        <ArrowDown size={14} strokeWidth={1.5} aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}

            <div className="flex flex-wrap gap-1.5 pt-1">
              {data.candidates
                .filter((c) => c.name !== primaryDraft)
                .map((c) => {
                  const active = fallbackDraft.includes(c.name);
                  return (
                    <button
                      key={c.name}
                      type="button"
                      onClick={() => toggleFallbackCandidate(c.name)}
                      className={
                        active
                          ? "rounded-[6px] border border-[var(--accent)] bg-[var(--accent-tint)] px-2.5 py-1 text-xs font-medium text-[var(--accent)] cursor-pointer"
                          : "rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2.5 py-1 text-xs text-[var(--text-secondary)] hover:border-[var(--border-strong)] cursor-pointer"
                      }
                    >
                      {active ? "✓ " : "+ "}
                      {c.name}
                    </button>
                  );
                })}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--border-hairline)] pt-4">
            <Button
              variant="secondary"
              onClick={() => setEditingAlias(null)}
              disabled={saving}
            >
              {t.common.cancel}
            </Button>
            <Button onClick={handleSaveRoute} disabled={saving}>
              <Save size={14} strokeWidth={1.5} aria-hidden="true" />
              <span>{saving ? t.common.saving : t.adminModels.saveBtn}</span>
            </Button>
          </div>
        </div>
      </ModalDialog>
    </div>
  );
}
