"use client";

import {
  Lock,
  Pencil,
  Plus,
  Power,
  Save,
  Search,
  SlidersHorizontal,
  Trash2,
} from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
import {
  ANALYSIS_BADGE_TONES,
  ANALYSIS_PARAMETER_GROUPS,
  type AnalysisBadgeTone,
  type AnalysisParameterGroup,
  type AnalysisParameterItem,
} from "@/lib/analysis-params-shared";
import { formatWibDate } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { ModalDialog } from "@/components/ui/modal-dialog";

interface AnalysisParametersTabProps {
  parameters: AnalysisParameterItem[];
  canEditGlobal: boolean;
  locale: "id" | "en";
  onParametersChange: (next: AnalysisParameterItem[]) => void;
  onFeedback: (
    feedback: { tone: "positive" | "danger"; text: string } | null,
  ) => void;
  onMutated: () => void;
}

const CUSTOM_ADD_GROUPS: AnalysisParameterGroup[] = [
  "narrative_category",
  "manipulation_technique",
  "nve_indicator",
];

function getGroupLabel(
  group: AnalysisParameterGroup,
  locale: "id" | "en",
): string {
  const labels: Record<AnalysisParameterGroup, { id: string; en: string }> = {
    risk_level: { id: "Tingkat Risiko", en: "Risk Levels" },
    response_status: { id: "Status Rekomendasi", en: "Response Status" },
    narrative_category: { id: "Jenis Narasi", en: "Narrative Types" },
    manipulation_technique: {
      id: "Teknik Manipulasi",
      en: "Manipulation Techniques",
    },
    nve_indicator: { id: "Indikasi NVE", en: "NVE Indicators" },
  };
  return locale === "en" ? labels[group].en : labels[group].id;
}

function getToneLabel(tone: AnalysisBadgeTone, locale: "id" | "en"): string {
  const map: Record<AnalysisBadgeTone, { id: string; en: string }> = {
    neutral: { id: "Netral", en: "Neutral" },
    accent: { id: "Sorotan (Aksen)", en: "Accent" },
    positive: { id: "Aman (Hijau)", en: "Positive (Green)" },
    warning: { id: "Waspada (Kuning)", en: "Warning (Amber)" },
    danger: { id: "Tinggi / Bahaya (Merah)", en: "Danger (Red)" },
  };
  return locale === "en" ? map[tone].en : map[tone].id;
}

export function AnalysisParametersTab({
  parameters,
  canEditGlobal,
  locale,
  onParametersChange,
  onFeedback,
  onMutated,
}: AnalysisParametersTabProps) {
  const [groupFilter, setGroupFilter] = useState<"all" | AnalysisParameterGroup>(
    "all",
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<AnalysisParameterItem | null>(
    null,
  );

  const [formGroup, setFormGroup] =
    useState<AnalysisParameterGroup>("narrative_category");
  const [formCode, setFormCode] = useState("");
  const [formLabelId, setFormLabelId] = useState("");
  const [formLabelEn, setFormLabelEn] = useState("");
  const [formCriteriaId, setFormCriteriaId] = useState("");
  const [formCriteriaEn, setFormCriteriaEn] = useState("");
  const [formBadgeTone, setFormBadgeTone] =
    useState<AnalysisBadgeTone>("neutral");
  const [formSortOrder, setFormSortOrder] = useState("1");
  const [formIsActive, setFormIsActive] = useState(true);

  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] =
    useState<AnalysisParameterItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const filteredParameters = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return parameters.filter((item) => {
      if (groupFilter !== "all" && item.parameterGroup !== groupFilter) {
        return false;
      }
      if (!q) return true;
      return (
        item.code.toLowerCase().includes(q) ||
        item.labelId.toLowerCase().includes(q) ||
        item.labelEn.toLowerCase().includes(q) ||
        item.criteriaId.toLowerCase().includes(q) ||
        item.criteriaEn.toLowerCase().includes(q)
      );
    });
  }, [parameters, groupFilter, searchQuery]);

  function openCreateModal() {
    onFeedback(null);
    setEditingItem(null);
    const defaultGroup: AnalysisParameterGroup = CUSTOM_ADD_GROUPS.includes(
      groupFilter as AnalysisParameterGroup,
    )
      ? (groupFilter as AnalysisParameterGroup)
      : "narrative_category";
    setFormGroup(defaultGroup);
    const sameGroup = parameters.filter(
      (p) => p.parameterGroup === defaultGroup,
    );
    const nextOrder =
      sameGroup.length > 0
        ? Math.max(...sameGroup.map((p) => p.sortOrder)) + 1
        : 1;
    setFormCode("");
    setFormLabelId("");
    setFormLabelEn("");
    setFormCriteriaId("");
    setFormCriteriaEn("");
    setFormBadgeTone("neutral");
    setFormSortOrder(String(nextOrder));
    setFormIsActive(true);
    setDialogOpen(true);
  }

  function openEditModal(item: AnalysisParameterItem) {
    onFeedback(null);
    setEditingItem(item);
    setFormGroup(item.parameterGroup);
    setFormCode(item.code);
    setFormLabelId(item.labelId);
    setFormLabelEn(item.labelEn);
    setFormCriteriaId(item.criteriaId);
    setFormCriteriaEn(item.criteriaEn);
    setFormBadgeTone(item.badgeTone);
    setFormSortOrder(String(item.sortOrder));
    setFormIsActive(item.isActive);
    setDialogOpen(true);
  }

  async function handleSave(event: FormEvent) {
    event.preventDefault();
    onFeedback(null);
    const parsedOrder = Number(formSortOrder);
    if (!Number.isInteger(parsedOrder) || parsedOrder < 0 || parsedOrder > 999) {
      onFeedback({
        tone: "danger",
        text:
          locale === "en"
            ? "Sort order must be an integer between 0 and 999."
            : "Urutan harus berupa bilangan bulat antara 0 sampai 999.",
      });
      return;
    }

    setSaving(true);
    try {
      const endpoint = editingItem
        ? `/api/analysis-parameters/${editingItem.id}`
        : "/api/analysis-parameters";
      const method = editingItem ? "PATCH" : "POST";

      const payloadBody = editingItem
        ? {
            ...(editingItem.isSystemEnum ? {} : { code: formCode.trim().toUpperCase() }),
            labelId: formLabelId.trim(),
            labelEn: formLabelEn.trim() || undefined,
            criteriaId: formCriteriaId.trim(),
            criteriaEn: formCriteriaEn.trim() || undefined,
            badgeTone: formBadgeTone,
            sortOrder: parsedOrder,
            isActive: formIsActive,
          }
        : {
            parameterGroup: formGroup,
            code: formCode.trim().toUpperCase(),
            labelId: formLabelId.trim(),
            labelEn: formLabelEn.trim() || undefined,
            criteriaId: formCriteriaId.trim(),
            criteriaEn: formCriteriaEn.trim() || undefined,
            badgeTone: formBadgeTone,
            sortOrder: parsedOrder,
            isActive: formIsActive,
          };

      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payloadBody),
      });
      const payload = await res.json();
      if (!res.ok) {
        onFeedback({
          tone: "danger",
          text:
            payload.error ||
            (locale === "en"
              ? "Failed to save analysis parameter."
              : "Gagal menyimpan parameter analisis kasus."),
        });
        return;
      }

      if (Array.isArray(payload.parameters)) {
        onParametersChange(payload.parameters);
      }
      setDialogOpen(false);
      onMutated();
      onFeedback({
        tone: "positive",
        text: editingItem
          ? locale === "en"
            ? `Analysis parameter ${payload.parameter?.code ?? formCode} updated.`
            : `Parameter analisis ${payload.parameter?.code ?? formCode} berhasil diperbarui.`
          : locale === "en"
            ? `Analysis parameter ${payload.parameter?.code ?? formCode} created.`
            : `Parameter analisis ${payload.parameter?.code ?? formCode} berhasil ditambahkan.`,
      });
    } catch {
      onFeedback({
        tone: "danger",
        text:
          locale === "en"
            ? "Network error while saving parameter."
            : "Gagal terhubung ke server saat menyimpan parameter.",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleActive(item: AnalysisParameterItem) {
    onFeedback(null);
    setBusyId(item.id);
    try {
      const res = await fetch(`/api/analysis-parameters/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !item.isActive }),
      });
      const payload = await res.json();
      if (!res.ok) {
        onFeedback({
          tone: "danger",
          text:
            payload.error ||
            (locale === "en"
              ? "Unable to update parameter status."
              : "Gagal memperbarui status aktif parameter."),
        });
        return;
      }
      if (Array.isArray(payload.parameters)) {
        onParametersChange(payload.parameters);
      }
      onMutated();
      onFeedback({
        tone: "positive",
        text: !item.isActive
          ? locale === "en"
            ? `Parameter ${item.code} activated.`
            : `Parameter ${item.code} diaktifkan kembali.`
          : locale === "en"
            ? `Parameter ${item.code} deactivated.`
            : `Parameter ${item.code} dinonaktifkan.`,
      });
    } catch {
      onFeedback({
        tone: "danger",
        text:
          locale === "en"
            ? "Network error while updating status."
            : "Gagal terhubung ke server.",
      });
    } finally {
      setBusyId(null);
    }
  }

  async function handleConfirmDelete(event: FormEvent) {
    event.preventDefault();
    if (!deleteTarget) return;
    onFeedback(null);
    setDeleting(true);
    try {
      const res = await fetch(`/api/analysis-parameters/${deleteTarget.id}`, {
        method: "DELETE",
      });
      const payload = await res.json();
      if (!res.ok) {
        onFeedback({
          tone: "danger",
          text:
            payload.error ||
            (locale === "en"
              ? "Failed to delete analysis parameter."
              : "Gagal menghapus parameter analisis."),
        });
        setDeleteTarget(null);
        return;
      }
      if (Array.isArray(payload.parameters)) {
        onParametersChange(payload.parameters);
      }
      const deletedCode = deleteTarget.code;
      setDeleteTarget(null);
      onMutated();
      onFeedback({
        tone: "positive",
        text:
          locale === "en"
            ? `Parameter ${deletedCode} deleted.`
            : `Parameter ${deletedCode} berhasil dihapus.`,
      });
    } catch {
      onFeedback({
        tone: "danger",
        text:
          locale === "en"
            ? "Network error while deleting parameter."
            : "Gagal terhubung ke server saat menghapus parameter.",
      });
    } finally {
      setDeleting(false);
    }
  }

  const activeCount = parameters.filter((p) => p.isActive).length;

  return (
    <>
      <Card>
        <CardHeader className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="font-display text-lg font-medium text-[var(--text-primary)]">
              {locale === "en"
                ? `Configurable Case Analysis Parameters (${activeCount}/${parameters.length} active)`
                : `Ketentuan Parameter Analisa Kasus (${activeCount}/${parameters.length} aktif)`}
            </h2>
            <p className="mt-0.5 text-sm text-[var(--text-secondary)]">
              {locale === "en"
                ? "Defines risk level thresholds, recommended response statuses, narrative taxonomy, manipulation techniques, and NVE criteria injected into the Analysis AI workflow and Case Workspace."
                : "Mengatur definisi tingkat risiko, status rekomendasi respons, taksonomi jenis narasi, teknik manipulasi, dan ketentuan NVE yang dipakai otomatis oleh AI Analisa Kasus & Ruang Kerja Kasus."}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="accent">
              <SlidersHorizontal size={12} strokeWidth={1.6} aria-hidden="true" />
              <span className="ml-1">
                {locale === "en" ? "Workflow 01-analisis" : "Workflow 01-analisis"}
              </span>
            </Badge>
            {canEditGlobal ? (
              <Button type="button" size="sm" onClick={openCreateModal}>
                <Plus size={14} strokeWidth={1.7} aria-hidden="true" />
                <span>
                  {locale === "en" ? "Add parameter" : "Tambah parameter"}
                </span>
              </Button>
            ) : null}
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="rounded-[var(--radius-sm)] border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3.5 py-2.5 text-xs text-[var(--text-secondary)]">
            {locale === "en"
              ? "Core system status codes (risk_level: rendah/sedang/tinggi/ekstrem & response_status: perlu/pantau/abaikan) keep locked DB enum codes so historical analytics stay valid; you can freely customize their labels, criteria, colors, ordering, and active state, or add new narrative/manipulation/NVE definitions."
              : "Kode status inti sistem (Tingkat Risiko: rendah/sedang/tinggi/ekstrem & Status Respons: perlu/pantau/abaikan) dikunci kodenya agar data kasus lama tetap konsisten; Anda bebas mengubah label tampilan, deskripsi ketentuan untuk AI, warna lencana, urutan, dan status aktifnya, serta menambah kategori narasi/teknik/NVE baru."}
          </div>

          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setGroupFilter("all")}
                className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                  groupFilter === "all"
                    ? "bg-[var(--accent)] text-white"
                    : "border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                {locale === "en" ? "All" : "Semua"} ({parameters.length})
              </button>
              {ANALYSIS_PARAMETER_GROUPS.map((grp) => {
                const count = parameters.filter(
                  (p) => p.parameterGroup === grp,
                ).length;
                return (
                  <button
                    key={grp}
                    type="button"
                    onClick={() => setGroupFilter(grp)}
                    className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                      groupFilter === grp
                        ? "bg-[var(--accent)] text-white"
                        : "border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    {getGroupLabel(grp, locale)} ({count})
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
                    ? "Search code, label, or criteria..."
                    : "Cari kode, label, atau ketentuan..."
                }
                className="ui-input pl-8 text-xs"
              />
            </div>
          </div>

          <div className="overflow-x-auto rounded-[var(--radius-md)] border border-[var(--border-hairline)]">
            <table className="w-full min-w-[820px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-xs font-medium uppercase tracking-wide text-[var(--text-muted)]">
                  <th className="w-28 px-4 py-3">
                    {locale === "en" ? "Code" : "Kode"}
                  </th>
                  <th className="w-44 px-4 py-3">
                    {locale === "en" ? "Group" : "Kelompok"}
                  </th>
                  <th className="px-4 py-3">
                    {locale === "en"
                      ? "Display Label & AI Criteria"
                      : "Label Tampilan & Ketentuan AI"}
                  </th>
                  <th className="w-28 px-4 py-3">Status</th>
                  <th className="w-56 px-4 py-3">
                    {locale === "en"
                      ? "Created & Updated"
                      : "Dibuat & Diperbarui"}
                  </th>
                  {canEditGlobal ? (
                    <th className="w-40 px-4 py-3 text-right">
                      {locale === "en" ? "Actions" : "Tindakan"}
                    </th>
                  ) : null}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {filteredParameters.length === 0 ? (
                  <tr>
                    <td
                      colSpan={canEditGlobal ? 6 : 5}
                      className="px-4 py-8 text-center text-sm text-[var(--text-muted)]"
                    >
                      {locale === "en"
                        ? "No analysis parameters match this filter."
                        : "Belum ada parameter analisis yang sesuai dengan filter ini."}
                    </td>
                  </tr>
                ) : (
                  filteredParameters.map((item) => {
                    const labelText =
                      locale === "en" ? item.labelEn : item.labelId;
                    const criteriaText =
                      locale === "en" ? item.criteriaEn : item.criteriaId;

                    return (
                      <tr
                        key={item.id}
                        className={`align-top transition hover:bg-[var(--bg-subtle)]/50 ${
                          !item.isActive ? "opacity-65" : ""
                        }`}
                      >
                        <td className="px-4 py-3">
                          <div className="flex flex-col gap-1">
                            <span className="font-mono text-xs font-semibold text-[var(--text-primary)]">
                              {item.code}
                            </span>
                            <span className="text-[11px] text-[var(--text-muted)]">
                              #{item.sortOrder}
                            </span>
                            {item.isSystemEnum ? (
                              <span className="inline-flex w-fit items-center gap-1 rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[10px] text-[var(--text-muted)]">
                                <Lock size={10} aria-hidden="true" />
                                <span>
                                  {locale === "en" ? "Core code" : "Kode inti"}
                                </span>
                              </span>
                            ) : null}
                          </div>
                        </td>

                        <td className="px-4 py-3">
                          <Badge tone="neutral">
                            {getGroupLabel(item.parameterGroup, locale)}
                          </Badge>
                        </td>

                        <td className="px-4 py-3">
                          <div className="flex flex-wrap items-center gap-2">
                            <Badge tone={item.badgeTone}>{labelText}</Badge>
                            {item.labelId !== item.labelEn ? (
                              <span className="text-xs text-[var(--text-muted)]">
                                ({locale === "en" ? item.labelId : item.labelEn})
                              </span>
                            ) : null}
                          </div>
                          <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                            {criteriaText}
                          </p>
                        </td>

                        <td className="px-4 py-3">
                          <Badge tone={item.isActive ? "positive" : "neutral"}>
                            {item.isActive
                              ? locale === "en"
                                ? "Active"
                                : "Aktif"
                              : locale === "en"
                                ? "Inactive"
                                : "Nonaktif"}
                          </Badge>
                        </td>

                        <td className="px-4 py-3 text-xs text-[var(--text-secondary)]">
                          <div className="space-y-1.5">
                            <div>
                              <span className="block text-[10px] font-medium uppercase tracking-wide text-[var(--text-muted)]">
                                {locale === "en" ? "Created" : "Dibuat"}
                              </span>
                              <span className="font-medium text-[var(--text-primary)]">
                                {item.createdByName || "Admin Sistem"}
                              </span>
                              {item.createdAt ? (
                                <span className="block text-[11px] text-[var(--text-muted)]">
                                  {formatWibDate(item.createdAt, locale, {
                                    includeTime: true,
                                  })}
                                </span>
                              ) : null}
                            </div>
                            <div className="border-t border-[var(--border-hairline)] pt-1">
                              <span className="block text-[10px] font-medium uppercase tracking-wide text-[var(--text-muted)]">
                                {locale === "en" ? "Updated" : "Diperbarui"}
                              </span>
                              <span className="font-medium text-[var(--text-primary)]">
                                {item.updatedByName ||
                                  item.createdByName ||
                                  "Admin Sistem"}
                              </span>
                              {item.updatedAt ? (
                                <span className="block text-[11px] text-[var(--text-muted)]">
                                  {formatWibDate(item.updatedAt, locale, {
                                    includeTime: true,
                                  })}
                                </span>
                              ) : null}
                            </div>
                          </div>
                        </td>

                        {canEditGlobal ? (
                          <td className="px-4 py-3 text-right">
                            <div className="flex flex-wrap items-center justify-end gap-1.5">
                              <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                onClick={() => openEditModal(item)}
                                title={
                                  locale === "en"
                                    ? "Edit parameter"
                                    : "Ubah parameter"
                                }
                              >
                                <Pencil
                                  size={13}
                                  strokeWidth={1.6}
                                  aria-hidden="true"
                                />
                              </Button>
                              <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                disabled={busyId === item.id}
                                onClick={() => handleToggleActive(item)}
                                title={
                                  item.isActive
                                    ? locale === "en"
                                      ? "Deactivate"
                                      : "Nonaktifkan"
                                    : locale === "en"
                                      ? "Activate"
                                      : "Aktifkan"
                                }
                              >
                                <Power
                                  size={13}
                                  strokeWidth={1.6}
                                  aria-hidden="true"
                                />
                              </Button>
                              {!item.isSystemEnum ? (
                                <Button
                                  type="button"
                                  variant="secondary"
                                  size="sm"
                                  onClick={() => setDeleteTarget(item)}
                                  title={
                                    locale === "en"
                                      ? "Delete parameter"
                                      : "Hapus parameter"
                                  }
                                  className="text-[var(--danger)] hover:border-[var(--danger)]/40"
                                >
                                  <Trash2
                                    size={13}
                                    strokeWidth={1.6}
                                    aria-hidden="true"
                                  />
                                </Button>
                              ) : null}
                            </div>
                          </td>
                        ) : null}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Dialog Tambah / Ubah Parameter Analisis */}
      <ModalDialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        title={
          editingItem
            ? locale === "en"
              ? `Edit parameter ${editingItem.code}`
              : `Ubah parameter ${editingItem.code}`
            : locale === "en"
              ? "Add case analysis parameter"
              : "Tambah parameter analisa kasus"
        }
        description={
          locale === "en"
            ? "Changes take effect immediately in the Analysis workflow (01-analisis) and Case Workspace, and sync to ai/style-guide/analysis-parameters.json."
            : "Perubahan langsung diterapkan ke prompt Analisa Kasus (01-analisis) serta Workspace Kasus, dan disinkronkan ke ai/style-guide/analysis-parameters.json."
        }
        size="lg"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="ap-group"
                className="block text-sm font-medium text-[var(--text-primary)]"
              >
                {locale === "en" ? "Parameter group" : "Kelompok parameter"}
              </label>
              <select
                id="ap-group"
                value={formGroup}
                disabled={Boolean(editingItem)}
                onChange={(e) =>
                  setFormGroup(e.target.value as AnalysisParameterGroup)
                }
                className="ui-select disabled:opacity-65"
              >
                {(editingItem
                  ? ANALYSIS_PARAMETER_GROUPS
                  : CUSTOM_ADD_GROUPS
                ).map((grp) => (
                  <option key={grp} value={grp}>
                    {getGroupLabel(grp, locale)}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label
                  htmlFor="ap-code"
                  className="block text-sm font-medium text-[var(--text-primary)]"
                >
                  {locale === "en" ? "Code" : "Kode"}
                </label>
                <input
                  id="ap-code"
                  type="text"
                  required
                  minLength={2}
                  maxLength={24}
                  disabled={Boolean(editingItem?.isSystemEnum)}
                  value={formCode}
                  onChange={(e) => setFormCode(e.target.value)}
                  placeholder="NAR-05 / TEK-06"
                  className="ui-input font-mono disabled:opacity-65"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="ap-sort"
                  className="block text-sm font-medium text-[var(--text-primary)]"
                >
                  {locale === "en" ? "Order" : "Urutan"}
                </label>
                <input
                  id="ap-sort"
                  type="number"
                  min={0}
                  max={999}
                  required
                  value={formSortOrder}
                  onChange={(e) => setFormSortOrder(e.target.value)}
                  className="ui-input"
                />
              </div>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="ap-label-id"
                className="block text-sm font-medium text-[var(--text-primary)]"
              >
                {locale === "en"
                  ? "Label (Indonesian)"
                  : "Label tampilan (Indonesia)"}
              </label>
              <input
                id="ap-label-id"
                type="text"
                required
                minLength={2}
                maxLength={160}
                value={formLabelId}
                onChange={(e) => setFormLabelId(e.target.value)}
                placeholder="Misal: Perlu ditanggapi cepat"
                className="ui-input"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="ap-label-en"
                className="block text-sm font-medium text-[var(--text-primary)]"
              >
                {locale === "en"
                  ? "Label (English)"
                  : "Label tampilan (Inggris, opsional)"}
              </label>
              <input
                id="ap-label-en"
                type="text"
                maxLength={160}
                value={formLabelEn}
                onChange={(e) => setFormLabelEn(e.target.value)}
                placeholder="Optional English display label"
                className="ui-input"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="ap-criteria-id"
              className="block text-sm font-medium text-[var(--text-primary)]"
            >
              {locale === "en"
                ? "Criteria & AI evaluation guidance (Indonesian)"
                : "Ketentuan kriteria & panduan penilaian AI (Indonesia)"}
            </label>
            <textarea
              id="ap-criteria-id"
              required
              minLength={6}
              maxLength={1000}
              rows={3}
              value={formCriteriaId}
              onChange={(e) => setFormCriteriaId(e.target.value)}
              placeholder="Jelaskan kriteria kapan AI maupun reviewer memilih parameter atau status ini..."
              className="ui-textarea"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="ap-criteria-en"
              className="block text-sm font-medium text-[var(--text-primary)]"
            >
              {locale === "en"
                ? "Criteria (English, optional)"
                : "Ketentuan kriteria (Inggris, opsional)"}
            </label>
            <textarea
              id="ap-criteria-en"
              maxLength={1000}
              rows={2}
              value={formCriteriaEn}
              onChange={(e) => setFormCriteriaEn(e.target.value)}
              placeholder="Optional English criteria summary"
              className="ui-textarea"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="ap-tone"
                className="block text-sm font-medium text-[var(--text-primary)]"
              >
                {locale === "en" ? "Badge color" : "Warna lencana (badge)"}
              </label>
              <div className="flex items-center gap-3">
                <select
                  id="ap-tone"
                  value={formBadgeTone}
                  onChange={(e) =>
                    setFormBadgeTone(e.target.value as AnalysisBadgeTone)
                  }
                  className="ui-select flex-1"
                >
                  {ANALYSIS_BADGE_TONES.map((tone) => (
                    <option key={tone} value={tone}>
                      {getToneLabel(tone, locale)}
                    </option>
                  ))}
                </select>
                <Badge tone={formBadgeTone}>
                  {formLabelId.trim() || formCode.trim() || "Preview"}
                </Badge>
              </div>
            </div>

            <div className="flex items-end pb-1">
              <label className="flex items-center gap-2 text-sm text-[var(--text-primary)]">
                <input
                  type="checkbox"
                  checked={formIsActive}
                  onChange={(e) => setFormIsActive(e.target.checked)}
                  className="h-4 w-4 rounded border-[var(--border-strong)] accent-[var(--accent)]"
                />
                <span>
                  {locale === "en"
                    ? "Active in AI prompt & workspace"
                    : "Aktif di prompt AI & ruang kerja kasus"}
                </span>
              </label>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--border-hairline)] pt-4">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setDialogOpen(false)}
              disabled={saving}
            >
              {locale === "en" ? "Cancel" : "Batal"}
            </Button>
            <Button type="submit" disabled={saving}>
              <Save size={15} strokeWidth={1.6} aria-hidden="true" />
              <span>
                {saving
                  ? locale === "en"
                    ? "Saving..."
                    : "Menyimpan..."
                  : locale === "en"
                    ? "Save parameter"
                    : "Simpan parameter"}
              </span>
            </Button>
          </div>
        </form>
      </ModalDialog>

      {/* Dialog Konfirmasi Hapus Parameter Custom */}
      <ModalDialog
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        title={
          locale === "en"
            ? `Delete parameter ${deleteTarget?.code}?`
            : `Hapus parameter ${deleteTarget?.code}?`
        }
        description={
          locale === "en"
            ? "Existing case records retain their text values, but AI will no longer receive this parameter."
            : "Data kasus terdahulu tetap utuh, namun AI tidak lagi menerima definisi parameter ini pada analisa kasus berikutnya."
        }
        size="sm"
      >
        <form onSubmit={handleConfirmDelete} className="space-y-4">
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--border-hairline)] pt-4">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setDeleteTarget(null)}
              disabled={deleting}
            >
              {locale === "en" ? "Cancel" : "Batal"}
            </Button>
            <Button
              type="submit"
              disabled={deleting}
              className="bg-[var(--danger)] text-white hover:opacity-90"
            >
              <Trash2 size={14} strokeWidth={1.6} aria-hidden="true" />
              <span>
                {deleting
                  ? locale === "en"
                    ? "Deleting..."
                    : "Menghapus..."
                  : locale === "en"
                    ? "Delete"
                    : "Hapus"}
              </span>
            </Button>
          </div>
        </form>
      </ModalDialog>
    </>
  );
}
