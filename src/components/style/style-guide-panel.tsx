"use client";

import {
  ArrowRight,
  Ban,
  CheckCircle2,
  ClipboardCheck,
  History,
  Layers,
  Pencil,
  PenTool,
  Plus,
  Power,
  Save,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
} from "lucide-react";
import { useCallback, useState, type FormEvent } from "react";
import type { AiStandardAuditLogRow } from "@/lib/ai-standards-audit";
import type { AnalysisParameterItem } from "@/lib/analysis-params-shared";
import type {
  ChecklistCategory,
  ChecklistTemplateItem,
} from "@/lib/checklist-service";
import type { AppRole } from "@/lib/session";
import type {
  EffectiveStyleGuide,
  PreferredPhraseRule,
} from "@/lib/style-guide-service";
import type { SystemCoreRuleItem } from "@/lib/system-rules-service";
import { formatWibDate } from "@/lib/utils";
import { useI18n } from "@/components/layout/i18n-provider";
import { AiStandardsAuditTab } from "@/components/style/ai-standards-audit-tab";
import { AnalysisParametersTab } from "@/components/style/analysis-parameters-tab";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { ModalDialog } from "@/components/ui/modal-dialog";
import { SelectBox } from "@/components/ui/select-box";

export interface StyleGuideRecord {
  id: string;
  organizationId: string | null;
  name: string;
  voiceSummary: string;
  structureRules: string;
  platformRules: Record<string, string>;
  forbiddenPhrases: string[];
  preferredPhrases: PreferredPhraseRule[];
  sampleExamples: string;
  isActive: boolean;
  createdBy?: string | null;
  createdByName?: string;
  createdAt?: string | Date;
  updatedBy?: string | null;
  updatedByName?: string;
  updatedAt: string | Date;
}

interface StyleGuidePanelProps {
  initialGlobal: StyleGuideRecord | null;
  initialOrg: StyleGuideRecord | null;
  initialEffective: EffectiveStyleGuide;
  initialChecklists: ChecklistTemplateItem[];
  initialCoreRules: SystemCoreRuleItem[];
  initialAnalysisParameters?: AnalysisParameterItem[];
  initialAuditLogs?: AiStandardAuditLogRow[];
  userRole: AppRole;
  organizationName: string;
}

const PLATFORMS = [
  { key: "instagram", label: "Instagram" },
  { key: "tiktok", label: "TikTok" },
  { key: "facebook", label: "Facebook" },
  { key: "x", label: "X / Twitter" },
  { key: "whatsapp", label: "WhatsApp" },
] as const;

interface EditorFormState {
  name: string;
  voiceSummary: string;
  structureRules: string;
  platformRules: Record<string, string>;
  forbiddenText: string;
  preferredPhrases: PreferredPhraseRule[];
  sampleExamples: string;
  isActive: boolean;
}

function toFormState(
  record: StyleGuideRecord | null,
  fallbackName: string,
): EditorFormState {
  return {
    name: record?.name ?? fallbackName,
    voiceSummary: record?.voiceSummary ?? "",
    structureRules: record?.structureRules ?? "",
    platformRules: {
      instagram: record?.platformRules?.instagram ?? "",
      tiktok: record?.platformRules?.tiktok ?? "",
      facebook: record?.platformRules?.facebook ?? "",
      x: record?.platformRules?.x ?? "",
      whatsapp: record?.platformRules?.whatsapp ?? "",
    },
    forbiddenText: (record?.forbiddenPhrases ?? []).join("\n"),
    preferredPhrases:
      record?.preferredPhrases && record.preferredPhrases.length > 0
        ? record.preferredPhrases
        : [{ avoid: "", use: "" }],
    sampleExamples: record?.sampleExamples ?? "",
    isActive: record?.isActive ?? true,
  };
}

export function StyleGuidePanel({
  initialGlobal,
  initialOrg,
  initialEffective,
  initialChecklists,
  initialCoreRules,
  initialAnalysisParameters = [],
  initialAuditLogs = [],
  userRole,
  organizationName,
}: StyleGuidePanelProps) {
  const { locale, t } = useI18n();
  const [activeTab, setActiveTab] = useState<
    | "effective"
    | "global"
    | "organization"
    | "checklist"
    | "core_rules"
    | "analysis_params"
    | "audit_log"
  >("effective");
  const [globalRecord, setGlobalRecord] = useState<StyleGuideRecord | null>(
    initialGlobal,
  );
  const [orgRecord, setOrgRecord] = useState<StyleGuideRecord | null>(initialOrg);
  const [effective, setEffective] = useState<EffectiveStyleGuide>(initialEffective);
  const [checklists, setChecklists] =
    useState<ChecklistTemplateItem[]>(initialChecklists);
  const [coreRules, setCoreRules] =
    useState<SystemCoreRuleItem[]>(initialCoreRules);
  const [analysisParameters, setAnalysisParameters] = useState<
    AnalysisParameterItem[]
  >(initialAnalysisParameters);
  const [auditLogs, setAuditLogs] =
    useState<AiStandardAuditLogRow[]>(initialAuditLogs);
  const [loadingAuditLogs, setLoadingAuditLogs] = useState(false);

  const refreshAuditLogs = useCallback(async () => {
    setLoadingAuditLogs(true);
    try {
      const res = await fetch("/api/style-guide/audit-logs?limit=120");
      if (!res.ok) return;
      const payload = (await res.json()) as { logs?: AiStandardAuditLogRow[] };
      if (Array.isArray(payload.logs)) {
        setAuditLogs(payload.logs);
      }
    } catch {
      // Pertahankan data log yang ada saat gangguan jaringan sementara
    } finally {
      setLoadingAuditLogs(false);
    }
  }, []);
  const [checklistCategoryFilter, setChecklistCategoryFilter] = useState<
    "all" | ChecklistCategory
  >("all");

  const [editScope, setEditScope] = useState<"global" | "organization" | null>(null);
  const [editorForm, setEditorForm] = useState<EditorFormState>(() =>
    toFormState(initialGlobal, "Standar dan Aturan AI — Koalisi 5 LSM Cirebon"),
  );
  const [saving, setSaving] = useState(false);

  // Modal Tambah / Edit Checklist
  const [checklistDialogOpen, setChecklistDialogOpen] = useState(false);
  const [editingChecklistId, setEditingChecklistId] = useState<string | null>(
    null,
  );
  const [chkCode, setChkCode] = useState("");
  const [chkCategory, setChkCategory] = useState<ChecklistCategory>("akurasi");
  const [chkSortOrder, setChkSortOrder] = useState("1");
  const [chkTitle, setChkTitle] = useState("");
  const [chkDescription, setChkDescription] = useState("");
  const [chkRequired, setChkRequired] = useState(true);
  const [chkActive, setChkActive] = useState(true);
  const [savingChecklist, setSavingChecklist] = useState(false);
  const [busyChecklistId, setBusyChecklistId] = useState<string | null>(null);
  const [deleteChecklistTarget, setDeleteChecklistTarget] =
    useState<ChecklistTemplateItem | null>(null);
  const [deletingChecklist, setDeletingChecklist] = useState(false);

  // Modal Tambah / Edit Aturan Sistem Inti AI
  const [coreRuleDialogOpen, setCoreRuleDialogOpen] = useState(false);
  const [editingCoreRuleId, setEditingCoreRuleId] = useState<string | null>(
    null,
  );
  const [crCode, setCrCode] = useState("");
  const [crDomainId, setCrDomainId] = useState("");
  const [crDomainEn, setCrDomainEn] = useState("");
  const [crRuleId, setCrRuleId] = useState("");
  const [crRuleEn, setCrRuleEn] = useState("");
  const [crSortOrder, setCrSortOrder] = useState("1");
  const [crIsActive, setCrIsActive] = useState(true);
  const [savingCoreRule, setSavingCoreRule] = useState(false);
  const [busyCoreRuleId, setBusyCoreRuleId] = useState<string | null>(null);
  const [deleteCoreRuleTarget, setDeleteCoreRuleTarget] =
    useState<SystemCoreRuleItem | null>(null);
  const [deletingCoreRule, setDeletingCoreRule] = useState(false);

  // Modal Tambah / Edit / Hapus Frasa Terlarang
  const [forbiddenDialogOpen, setForbiddenDialogOpen] = useState(false);
  const [forbiddenScope, setForbiddenScope] = useState<"global" | "organization">(
    "global",
  );
  const [editingForbiddenOldPhrase, setEditingForbiddenOldPhrase] = useState<
    string | null
  >(null);
  const [forbiddenPhraseInput, setForbiddenPhraseInput] = useState("");
  const [savingForbidden, setSavingForbidden] = useState(false);
  const [deleteForbiddenTarget, setDeleteForbiddenTarget] = useState<{
    phrase: string;
    scope: "global" | "organization";
  } | null>(null);
  const [deletingForbidden, setDeletingForbidden] = useState(false);

  const [feedback, setFeedback] = useState<{
    tone: "positive" | "danger";
    text: string;
  } | null>(null);

  const canEditGlobal = userRole === "admin";
  const canEditOrg = userRole === "admin" || userRole === "reviewer";

  function openNewChecklistModal() {
    setFeedback(null);
    setEditingChecklistId(null);
    const maxOrder =
      checklists.length > 0
        ? Math.max(...checklists.map((c) => c.sortOrder))
        : 0;
    setChkCode("");
    setChkCategory("akurasi");
    setChkSortOrder(String(maxOrder + 1));
    setChkTitle("");
    setChkDescription("");
    setChkRequired(true);
    setChkActive(true);
    setChecklistDialogOpen(true);
  }

  function openEditChecklistModal(item: ChecklistTemplateItem) {
    setFeedback(null);
    setEditingChecklistId(item.id);
    setChkCode(item.code);
    setChkCategory(item.category);
    setChkSortOrder(String(item.sortOrder));
    setChkTitle(item.title);
    setChkDescription(item.description);
    setChkRequired(item.isRequired);
    setChkActive(item.isActive);
    setChecklistDialogOpen(true);
  }

  function openNewCoreRuleModal() {
    setFeedback(null);
    setEditingCoreRuleId(null);
    const maxOrder =
      coreRules.length > 0 ? Math.max(...coreRules.map((r) => r.sortOrder)) : 0;
    setCrCode("");
    setCrDomainId("");
    setCrDomainEn("");
    setCrRuleId("");
    setCrRuleEn("");
    setCrSortOrder(String(maxOrder + 1));
    setCrIsActive(true);
    setCoreRuleDialogOpen(true);
  }

  function openEditCoreRuleModal(item: SystemCoreRuleItem) {
    setFeedback(null);
    setEditingCoreRuleId(item.id);
    setCrCode(item.code);
    setCrDomainId(item.domainId);
    setCrDomainEn(item.domainEn);
    setCrRuleId(item.ruleId);
    setCrRuleEn(item.ruleEn);
    setCrSortOrder(String(item.sortOrder));
    setCrIsActive(item.isActive);
    setCoreRuleDialogOpen(true);
  }

  async function handleSaveCoreRule(event: FormEvent) {
    event.preventDefault();
    setFeedback(null);
    setSavingCoreRule(true);

    const parsedOrder = Number(crSortOrder);
    if (!Number.isInteger(parsedOrder) || parsedOrder < 0 || parsedOrder > 999) {
      setFeedback({
        tone: "danger",
        text:
          locale === "en"
            ? "Sort order must be an integer between 0 and 999."
            : "Urutan harus berupa bilangan bulat antara 0 sampai 999.",
      });
      setSavingCoreRule(false);
      return;
    }

    try {
      const endpoint = editingCoreRuleId
        ? `/api/system-rules/${editingCoreRuleId}`
        : "/api/system-rules";
      const method = editingCoreRuleId ? "PATCH" : "POST";
      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: crCode.trim().toUpperCase(),
          domainId: crDomainId.trim(),
          domainEn: crDomainEn.trim() || crDomainId.trim(),
          ruleId: crRuleId.trim(),
          ruleEn: crRuleEn.trim() || crRuleId.trim(),
          sortOrder: parsedOrder,
          isActive: crIsActive,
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
      if (Array.isArray(payload.rules)) {
        setCoreRules(payload.rules);
      }
      setCoreRuleDialogOpen(false);
      void refreshAuditLogs();
      setFeedback({
        tone: "positive",
        text: editingCoreRuleId
          ? locale === "en"
            ? `Core rule ${payload.rule?.code ?? crCode} updated and synced to AI workflows.`
            : `Aturan inti ${payload.rule?.code ?? crCode} diperbarui dan disinkronkan ke alur AI.`
          : locale === "en"
            ? `Core rule ${payload.rule?.code ?? crCode} added and synced to AI workflows.`
            : `Aturan inti ${payload.rule?.code ?? crCode} ditambahkan dan disinkronkan ke alur AI.`,
      });
    } catch {
      setFeedback({ tone: "danger", text: t.common.networkError });
    } finally {
      setSavingCoreRule(false);
    }
  }

  async function handleToggleCoreRuleActive(item: SystemCoreRuleItem) {
    setFeedback(null);
    setBusyCoreRuleId(item.id);
    try {
      const res = await fetch(`/api/system-rules/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !item.isActive }),
      });
      const payload = await res.json();
      if (!res.ok) {
        setFeedback({
          tone: "danger",
          text: payload.error || t.common.unknownError,
        });
        return;
      }
      if (Array.isArray(payload.rules)) {
        setCoreRules(payload.rules);
      }
      void refreshAuditLogs();
      setFeedback({
        tone: "positive",
        text: !item.isActive
          ? locale === "en"
            ? `${item.code} activated.`
            : `Aturan ${item.code} diaktifkan kembali.`
          : locale === "en"
            ? `${item.code} deactivated.`
            : `Aturan ${item.code} dinonaktifkan sementara.`,
      });
    } catch {
      setFeedback({ tone: "danger", text: t.common.networkError });
    } finally {
      setBusyCoreRuleId(null);
    }
  }

  async function handleConfirmDeleteCoreRule(event: FormEvent) {
    event.preventDefault();
    if (!deleteCoreRuleTarget) return;
    setFeedback(null);
    setDeletingCoreRule(true);
    try {
      const res = await fetch(`/api/system-rules/${deleteCoreRuleTarget.id}`, {
        method: "DELETE",
      });
      const payload = await res.json();
      if (!res.ok) {
        setFeedback({
          tone: "danger",
          text: payload.error || t.common.unknownError,
        });
        setDeleteCoreRuleTarget(null);
        return;
      }
      if (Array.isArray(payload.rules)) {
        setCoreRules(payload.rules);
      }
      const deletedCode = deleteCoreRuleTarget.code;
      setDeleteCoreRuleTarget(null);
      void refreshAuditLogs();
      setFeedback({
        tone: "positive",
        text:
          locale === "en"
            ? `Core rule ${deletedCode} deleted.`
            : `Aturan inti ${deletedCode} berhasil dihapus.`,
      });
    } catch {
      setFeedback({ tone: "danger", text: t.common.networkError });
    } finally {
      setDeletingCoreRule(false);
    }
  }

  async function handleSaveChecklist(event: FormEvent) {
    event.preventDefault();
    setFeedback(null);
    setSavingChecklist(true);

    const parsedOrder = Number(chkSortOrder);
    if (!Number.isInteger(parsedOrder) || parsedOrder < 0 || parsedOrder > 999) {
      setFeedback({
        tone: "danger",
        text:
          locale === "en"
            ? "Sort order must be an integer between 0 and 999."
            : "Urutan harus berupa bilangan bulat antara 0 sampai 999.",
      });
      setSavingChecklist(false);
      return;
    }

    try {
      const endpoint = editingChecklistId
        ? `/api/checklists/${editingChecklistId}`
        : "/api/checklists";
      const method = editingChecklistId ? "PATCH" : "POST";
      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: chkCode.trim().toUpperCase(),
          category: chkCategory,
          sortOrder: parsedOrder,
          title: chkTitle.trim(),
          description: chkDescription.trim(),
          isRequired: chkRequired,
          isActive: chkActive,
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

      if (Array.isArray(payload.templates)) {
        setChecklists(payload.templates);
      }
      setChecklistDialogOpen(false);
      void refreshAuditLogs();
      setFeedback({
        tone: "positive",
        text: editingChecklistId
          ? locale === "en"
            ? `Checklist item ${payload.template?.code ?? chkCode} updated.`
            : `Butir checklist ${payload.template?.code ?? chkCode} berhasil diperbarui.`
          : locale === "en"
            ? `Checklist item ${payload.template?.code ?? chkCode} added.`
            : `Butir checklist ${payload.template?.code ?? chkCode} berhasil ditambahkan.`,
      });
    } catch {
      setFeedback({ tone: "danger", text: t.common.networkError });
    } finally {
      setSavingChecklist(false);
    }
  }

  async function handleToggleChecklistActive(item: ChecklistTemplateItem) {
    setFeedback(null);
    setBusyChecklistId(item.id);
    try {
      const res = await fetch(`/api/checklists/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !item.isActive }),
      });
      const payload = await res.json();
      if (!res.ok) {
        setFeedback({
          tone: "danger",
          text: payload.error || t.common.unknownError,
        });
        return;
      }
      if (Array.isArray(payload.templates)) {
        setChecklists(payload.templates);
      }
      void refreshAuditLogs();
      setFeedback({
        tone: "positive",
        text: !item.isActive
          ? locale === "en"
            ? `${item.code} activated.`
            : `Butir ${item.code} diaktifkan kembali.`
          : locale === "en"
            ? `${item.code} deactivated.`
            : `Butir ${item.code} dinonaktifkan.`,
      });
    } catch {
      setFeedback({ tone: "danger", text: t.common.networkError });
    } finally {
      setBusyChecklistId(null);
    }
  }

  async function handleConfirmDeleteChecklist(event: FormEvent) {
    event.preventDefault();
    if (!deleteChecklistTarget) return;
    setFeedback(null);
    setDeletingChecklist(true);
    try {
      const res = await fetch(`/api/checklists/${deleteChecklistTarget.id}`, {
        method: "DELETE",
      });
      const payload = await res.json();
      if (!res.ok) {
        setFeedback({
          tone: "danger",
          text: payload.error || t.common.unknownError,
        });
        setDeleteChecklistTarget(null);
        return;
      }
      if (Array.isArray(payload.templates)) {
        setChecklists(payload.templates);
      }
      const deletedCode = deleteChecklistTarget.code;
      setDeleteChecklistTarget(null);
      void refreshAuditLogs();
      setFeedback({
        tone: "positive",
        text:
          locale === "en"
            ? `Checklist item ${deletedCode} deleted.`
            : `Butir checklist ${deletedCode} berhasil dihapus.`,
      });
    } catch {
      setFeedback({ tone: "danger", text: t.common.networkError });
    } finally {
      setDeletingChecklist(false);
    }
  }

  function openEditor(scope: "global" | "organization") {
    setFeedback(null);
    setEditorForm(
      scope === "global"
        ? toFormState(globalRecord, "Standar dan Aturan AI — Koalisi 5 LSM Cirebon")
        : toFormState(orgRecord, `Aturan Tambahan ${organizationName}`),
    );
    setEditScope(scope);
  }

  async function handleSave(event: FormEvent) {
    event.preventDefault();
    if (!editScope) return;
    setFeedback(null);
    setSaving(true);

    try {
      const forbiddenPhrases = editorForm.forbiddenText
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean);

      const cleanedPlatformRules: Record<string, string> = {};
      for (const p of PLATFORMS) {
        const val = (editorForm.platformRules[p.key] ?? "").trim();
        if (val) cleanedPlatformRules[p.key] = val;
      }

      const preferredPhrases = editorForm.preferredPhrases
        .map((pair) => ({ avoid: pair.avoid.trim(), use: pair.use.trim() }))
        .filter((pair) => pair.avoid.length > 0 && pair.use.length > 0);

      const res = await fetch("/api/style-guide", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scope: editScope,
          name: editorForm.name.trim(),
          voiceSummary: editorForm.voiceSummary.trim(),
          structureRules: editorForm.structureRules.trim(),
          platformRules: cleanedPlatformRules,
          forbiddenPhrases,
          preferredPhrases,
          sampleExamples: editorForm.sampleExamples.trim(),
          isActive: editScope === "global" ? true : editorForm.isActive,
        }),
      });

      const payload = await res.json();
      if (!res.ok) {
        setFeedback({
          tone: "danger",
          text: payload.error || "Gagal menyimpan standar dan aturan AI.",
        });
        return;
      }

      setGlobalRecord(payload.settings.globalGuide);
      setOrgRecord(payload.settings.orgGuide);
      setEffective(payload.effective);
      setEditScope(null);
      void refreshAuditLogs();

      setFeedback({
        tone: "positive",
        text:
          editScope === "global"
            ? "Standar AI bersama berhasil diperbarui dan langsung berlaku pada penyusunan serta pemeriksaan draf."
            : `Aturan tambahan khusus ${organizationName} berhasil disimpan.`,
      });
    } catch {
      setFeedback({
        tone: "danger",
        text: "Gagal terhubung ke server saat menyimpan perubahan.",
      });
    } finally {
      setSaving(false);
    }
  }

  function resolveForbiddenTargetScope(
    preferred?: "global" | "organization",
  ): "global" | "organization" {
    if (preferred === "organization" && canEditOrg) return "organization";
    if (preferred === "global" && canEditGlobal) return "global";
    if (activeTab === "organization" && canEditOrg) return "organization";
    if (activeTab === "global" && canEditGlobal) return "global";
    return canEditGlobal ? "global" : "organization";
  }

  async function saveForbiddenPhrasesForScope(
    scope: "global" | "organization",
    nextPhrases: string[],
  ) {
    const baseRecord = scope === "global" ? globalRecord : orgRecord;
    const cleaned = [...new Set(nextPhrases.map((p) => p.trim()).filter(Boolean))];
    const fallbackVoice =
      globalRecord?.voiceSummary ||
      effective.voiceSummary ||
      "Gunakan bahasa yang tenang, setara, dan membumi.";
    const fallbackStructure =
      globalRecord?.structureRules ||
      effective.structureRules ||
      "Susun draf dengan empati, klarifikasi fakta terverifikasi, nilai kebersamaan, dan ajakan verifikasi.";

    const res = await fetch("/api/style-guide", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        scope,
        name:
          baseRecord?.name ||
          (scope === "global"
            ? "Standar dan Aturan AI — Koalisi 5 LSM Cirebon"
            : `Aturan Tambahan ${organizationName}`),
        voiceSummary: baseRecord?.voiceSummary || fallbackVoice,
        structureRules: baseRecord?.structureRules || fallbackStructure,
        platformRules: baseRecord?.platformRules ?? {},
        forbiddenPhrases: cleaned,
        preferredPhrases: baseRecord?.preferredPhrases ?? [],
        sampleExamples: baseRecord?.sampleExamples ?? "",
        isActive: scope === "global" ? true : (baseRecord?.isActive ?? true),
      }),
    });

    const payload = await res.json();
    if (!res.ok) {
      throw new Error(
        payload.error ||
          (locale === "en"
            ? "Failed to save forbidden phrases."
            : "Gagal menyimpan daftar frasa terlarang."),
      );
    }

    setGlobalRecord(payload.settings.globalGuide);
    setOrgRecord(payload.settings.orgGuide);
    setEffective(payload.effective);
    void refreshAuditLogs();
  }

  function openAddForbiddenModal() {
    setFeedback(null);
    setEditingForbiddenOldPhrase(null);
    setForbiddenPhraseInput("");
    setForbiddenScope(resolveForbiddenTargetScope());
    setForbiddenDialogOpen(true);
  }

  function openEditForbiddenModal(
    phrase: string,
    scope: "global" | "organization",
  ) {
    setFeedback(null);
    setEditingForbiddenOldPhrase(phrase);
    setForbiddenPhraseInput(phrase);
    setForbiddenScope(scope);
    setForbiddenDialogOpen(true);
  }

  async function handleSaveForbiddenPhrase(event: FormEvent) {
    event.preventDefault();
    const cleanedInput = forbiddenPhraseInput.trim();
    if (!cleanedInput) return;

    setSavingForbidden(true);
    setFeedback(null);
    try {
      const targetRecord =
        forbiddenScope === "global" ? globalRecord : orgRecord;
      const existing = targetRecord?.forbiddenPhrases ?? [];
      const nextList = editingForbiddenOldPhrase
        ? existing.map((p) =>
            p === editingForbiddenOldPhrase ? cleanedInput : p,
          )
        : [...existing, cleanedInput];

      await saveForbiddenPhrasesForScope(forbiddenScope, nextList);
      setForbiddenDialogOpen(false);
      setFeedback({
        tone: "positive",
        text:
          locale === "en"
            ? `Forbidden phrase "${cleanedInput}" saved to database (${forbiddenScope === "global" ? "Shared Coalition" : organizationName}).`
            : `Frasa terlarang "${cleanedInput}" berhasil disimpan ke database (${forbiddenScope === "global" ? "Standar Bersama" : organizationName}).`,
      });
    } catch (err) {
      setFeedback({
        tone: "danger",
        text:
          err instanceof Error
            ? err.message
            : locale === "en"
              ? "Failed to save forbidden phrase."
              : "Gagal menyimpan frasa terlarang.",
      });
    } finally {
      setSavingForbidden(false);
    }
  }

  async function handleConfirmDeleteForbidden(event: FormEvent) {
    event.preventDefault();
    if (!deleteForbiddenTarget) return;
    setDeletingForbidden(true);
    setFeedback(null);
    try {
      const targetRecord =
        deleteForbiddenTarget.scope === "global" ? globalRecord : orgRecord;
      const existing = targetRecord?.forbiddenPhrases ?? [];
      const nextList = existing.filter(
        (p) => p !== deleteForbiddenTarget.phrase,
      );
      await saveForbiddenPhrasesForScope(deleteForbiddenTarget.scope, nextList);
      setDeleteForbiddenTarget(null);
      setFeedback({
        tone: "positive",
        text:
          locale === "en"
            ? `Forbidden phrase "${deleteForbiddenTarget.phrase}" deleted.`
            : `Frasa terlarang "${deleteForbiddenTarget.phrase}" berhasil dihapus.`,
      });
    } catch (err) {
      setFeedback({
        tone: "danger",
        text:
          err instanceof Error
            ? err.message
            : locale === "en"
              ? "Failed to delete forbidden phrase."
              : "Gagal menghapus frasa terlarang.",
      });
    } finally {
      setDeletingForbidden(false);
    }
  }

  const displayedRuleSet =
    activeTab === "global"
      ? globalRecord
      : activeTab === "organization"
        ? orgRecord
        : {
            name: effective.name,
            voiceSummary: effective.voiceSummary,
            structureRules: effective.structureRules,
            platformRules: effective.platformRules,
            forbiddenPhrases: effective.forbiddenPhrases,
            preferredPhrases: effective.preferredPhrases,
            sampleExamples: effective.sampleExamples,
            isActive: true,
          };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-medium tracking-tight text-[var(--text-primary)] sm:text-[28px]">
            {t.styleGuide.pageTitle}
          </h1>
          <p className="max-w-3xl text-sm text-[var(--text-secondary)]">
            {t.styleGuide.pageDesc}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {activeTab === "checklist" && canEditGlobal ? (
            <Button onClick={openNewChecklistModal}>
              <Plus size={15} strokeWidth={1.5} aria-hidden="true" />
              <span>
                {locale === "en" ? "Add checklist item" : "Tambah butir checklist"}
              </span>
            </Button>
          ) : activeTab === "core_rules" && canEditGlobal ? (
            <Button onClick={openNewCoreRuleModal}>
              <Plus size={15} strokeWidth={1.5} aria-hidden="true" />
              <span>
                {locale === "en" ? "Add core rule" : "Tambah aturan inti"}
              </span>
            </Button>
          ) : activeTab === "effective" ||
            activeTab === "global" ||
            activeTab === "organization" ? (
            <>
              {canEditGlobal ? (
                <Button onClick={() => openEditor("global")}>
                  <Pencil size={15} strokeWidth={1.5} aria-hidden="true" />
                  <span>{t.styleGuide.editBtn}</span>
                </Button>
              ) : null}
              {canEditOrg ? (
                <Button
                  variant={canEditGlobal ? "secondary" : "primary"}
                  onClick={() => openEditor("organization")}
                >
                  <PenTool size={15} strokeWidth={1.5} aria-hidden="true" />
                  <span>
                    {locale === "en"
                      ? `NGO Rules (${organizationName})`
                      : `Aturan khusus LSM`}
                  </span>
                </Button>
              ) : null}
            </>
          ) : null}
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

      {/* Navigasi tab antar lapis aturan */}
      <div
        role="tablist"
        aria-label={t.styleGuide.pageTitle}
        className="flex gap-1 overflow-x-auto border-b border-[var(--border-hairline)]"
      >
        {[
          {
            id: "effective",
            label:
              locale === "en" ? "Effective Rules (Combined)" : "Aturan Aktif (Gabungan)",
            icon: CheckCircle2,
          },
          {
            id: "global",
            label:
              locale === "en"
                ? "Shared Coalition Standards (5 NGOs)"
                : "Standar Bersama (5 LSM)",
            icon: Layers,
          },
          {
            id: "organization",
            label:
              locale === "en"
                ? `${organizationName} Override`
                : `Tambahan ${organizationName}`,
            icon: PenTool,
          },
          {
            id: "checklist",
            label:
              locale === "en"
                ? `Verification Checklist (${checklists.filter((c) => c.isActive).length})`
                : `Checklist Kelayakan (${checklists.filter((c) => c.isActive).length})`,
            icon: ClipboardCheck,
          },
          {
            id: "core_rules",
            label:
              locale === "en"
                ? `System Core AI Rules (${coreRules.filter((r) => r.isActive).length})`
                : `Aturan Sistem Inti AI (${coreRules.filter((r) => r.isActive).length})`,
            icon: ShieldCheck,
          },
          {
            id: "analysis_params",
            label: `${t.styleGuide.tabs.analysisParams} (${analysisParameters.filter((p) => p.isActive).length})`,
            icon: SlidersHorizontal,
          },
          {
            id: "audit_log",
            label: `${t.styleGuide.tabs.auditLog} (${auditLogs.length})`,
            icon: History,
          },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setActiveTab(
                  tab.id as
                    | "effective"
                    | "global"
                    | "organization"
                    | "checklist"
                    | "core_rules"
                    | "analysis_params"
                    | "audit_log",
                );
                if (tab.id === "audit_log") {
                  void refreshAuditLogs();
                }
              }}
              className={
                active
                  ? "relative inline-flex min-h-11 shrink-0 items-center gap-2 px-3.5 text-sm font-medium text-[var(--accent)] after:absolute after:inset-x-0 after:bottom-0 after:border-b-2 after:border-[var(--accent)] cursor-pointer"
                  : "relative inline-flex min-h-11 shrink-0 items-center gap-2 px-3.5 text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              }
            >
              <Icon size={15} strokeWidth={1.5} aria-hidden="true" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab Parameter Analisa Kasus & Tab Log Audit Perubahan */}
      {activeTab === "analysis_params" ? (
        <AnalysisParametersTab
          parameters={analysisParameters}
          canEditGlobal={canEditGlobal}
          locale={locale}
          onParametersChange={setAnalysisParameters}
          onFeedback={setFeedback}
          onMutated={() => void refreshAuditLogs()}
        />
      ) : activeTab === "audit_log" ? (
        <AiStandardsAuditTab
          logs={auditLogs}
          loading={loadingAuditLogs}
          locale={locale}
          onRefresh={() => void refreshAuditLogs()}
        />
      ) : activeTab === "core_rules" ? (
        <Card className="overflow-hidden">
          <CardHeader className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <h2 className="inline-flex items-center gap-2 text-base font-medium text-[var(--text-primary)]">
                <ShieldCheck
                  size={16}
                  strokeWidth={1.5}
                  className="text-[var(--accent)]"
                  aria-hidden="true"
                />
                <span>{t.styleGuide.tabs.coreRules}</span>
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                {locale === "en"
                  ? "Loaded dynamically from PostgreSQL (system_core_rules) synced with ai/style-guide/system-core-rules.json and injected into all AI workflows."
                  : "Diambil dinamis dari tabel system_core_rules (PostgreSQL) & disinkronkan ke berkas ekspor ai/style-guide/system-core-rules.json, serta disuntikkan ke prompt Analisis, Draf, dan Cek."}
              </p>
            </div>
            {canEditGlobal ? (
              <Button size="sm" onClick={openNewCoreRuleModal}>
                <Plus size={14} strokeWidth={1.5} aria-hidden="true" />
                <span>
                  {locale === "en" ? "Add rule" : "Tambah aturan"}
                </span>
              </Button>
            ) : (
              <Badge tone="neutral">
                {locale === "en"
                  ? "Managed by Admin Bersinergi"
                  : "Dikelola Admin Bersinergi"}
              </Badge>
            )}
          </CardHeader>

          <div
            tabIndex={0}
            role="region"
            aria-label={t.styleGuide.tabs.coreRules}
            className="data-table-wrapper"
          >
            <table className="data-table data-table-responsive sm:min-w-[820px]">
              <thead>
                <tr>
                  <th scope="col" className="w-16">
                    #
                  </th>
                  <th scope="col" className="w-24">
                    {t.styleGuide.coreRuleCols.code}
                  </th>
                  <th scope="col" className="w-44">
                    {t.styleGuide.coreRuleCols.category}
                  </th>
                  <th scope="col">{t.styleGuide.coreRuleCols.standard}</th>
                  <th scope="col" className="w-28">
                    Status
                  </th>
                  <th scope="col" className="w-56">
                    {locale === "en"
                      ? "Created & Updated"
                      : "Dibuat & Diperbarui"}
                  </th>
                  {canEditGlobal ? (
                    <th scope="col" className="w-40 text-right">
                      {t.common.action}
                    </th>
                  ) : null}
                </tr>
              </thead>
              <tbody>
                {coreRules.map((item) => (
                  <tr key={item.id}>
                    <td
                      data-label="#"
                      className="whitespace-nowrap font-mono-ui text-xs text-[var(--text-muted)]"
                    >
                      {item.sortOrder}
                    </td>
                    <td
                      data-label={t.styleGuide.coreRuleCols.code}
                      className="whitespace-nowrap font-mono-ui text-xs font-medium text-[var(--text-muted)]"
                    >
                      {item.code}
                    </td>
                    <th
                      scope="row"
                      data-label={t.styleGuide.coreRuleCols.category}
                      className="font-medium text-[var(--text-primary)]"
                    >
                      {locale === "en"
                        ? item.domainEn || item.domainId
                        : item.domainId}
                    </th>
                    <td
                      data-label={t.styleGuide.coreRuleCols.standard}
                      className="leading-6 text-[var(--text-secondary)]"
                    >
                      {locale === "en"
                        ? item.ruleEn || item.ruleId
                        : item.ruleId}
                    </td>
                    <td data-label="Status" className="whitespace-nowrap">
                      <Badge tone={item.isActive ? "positive" : "danger"}>
                        {item.isActive
                          ? locale === "en"
                            ? "Active"
                            : "Aktif"
                          : locale === "en"
                            ? "Inactive"
                            : "Nonaktif"}
                      </Badge>
                    </td>
                    <td
                      data-label={
                        locale === "en"
                          ? "Created & Updated"
                          : "Dibuat & Diperbarui"
                      }
                      className="text-xs text-[var(--text-secondary)]"
                    >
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
                      <td
                        data-label={t.common.action}
                        className="whitespace-nowrap text-right"
                      >
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => openEditCoreRuleModal(item)}
                          >
                            <Pencil
                              size={13}
                              strokeWidth={1.5}
                              aria-hidden="true"
                            />
                            <span>{t.common.edit}</span>
                          </Button>
                          <button
                            type="button"
                            disabled={busyCoreRuleId === item.id}
                            title={
                              item.isActive
                                ? locale === "en"
                                  ? "Deactivate"
                                  : "Nonaktifkan"
                                : locale === "en"
                                  ? "Activate"
                                  : "Aktifkan"
                            }
                            aria-label={`${
                              item.isActive ? "Nonaktifkan" : "Aktifkan"
                            } ${item.code}`}
                            onClick={() => void handleToggleCoreRuleActive(item)}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-[7px] border border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] cursor-pointer"
                          >
                            <Power
                              size={13}
                              strokeWidth={1.5}
                              className={
                                item.isActive
                                  ? "text-[var(--positive)]"
                                  : "text-[var(--danger)]"
                              }
                              aria-hidden="true"
                            />
                          </button>
                          <button
                            type="button"
                            title={t.common.delete}
                            aria-label={`${t.common.delete} ${item.code}`}
                            onClick={() => setDeleteCoreRuleTarget(item)}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-[7px] border border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-muted)] hover:border-[var(--danger)] hover:bg-[var(--danger-tint)] hover:text-[var(--danger)] cursor-pointer"
                          >
                            <Trash2
                              size={13}
                              strokeWidth={1.5}
                              aria-hidden="true"
                            />
                          </button>
                        </div>
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ) : activeTab === "checklist" ? (
        <div className="space-y-4">
          <Card className="overflow-hidden">
            <CardHeader className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <h2 className="inline-flex items-center gap-2 text-base font-medium text-[var(--text-primary)]">
                  <ClipboardCheck
                    size={16}
                    strokeWidth={1.5}
                    className="text-[var(--accent)]"
                    aria-hidden="true"
                  />
                  <span>
                    {locale === "en"
                      ? "Mandatory Verification Checklist Items (AKR / ETK / GDS / PRV)"
                      : "Daftar Butir Checklist Kelayakan Counter-Narrative"}
                  </span>
                </h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  {locale === "en"
                    ? "Active required items gate 'Ready to Publish' and final export across all 5 NGOs. Human verification only."
                    : "Butir aktif yang bersifat wajib menjadi syarat penguncian status Siap Terbit & ekspor draf final di seluruh 5 LSM. Centang lulus tetap oleh manusia."}
                </p>
              </div>
              {canEditGlobal ? (
                <Button size="sm" onClick={openNewChecklistModal}>
                  <Plus size={14} strokeWidth={1.5} aria-hidden="true" />
                  <span>
                    {locale === "en" ? "Add item" : "Tambah butir"}
                  </span>
                </Button>
              ) : (
                <Badge tone="neutral">
                  {locale === "en"
                    ? "Managed by Admin Bersinergi"
                    : "Dikelola Admin Bersinergi"}
                </Badge>
              )}
            </CardHeader>

            <div className="border-t border-[var(--border-hairline)] bg-[var(--bg-page)]/50 px-5 py-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    {
                      id: "all",
                      label: `${t.common.filterAll} (${checklists.length})`,
                    },
                    {
                      id: "akurasi",
                      label: `${locale === "en" ? "Accuracy" : "Akurasi"} (${checklists.filter((c) => c.category === "akurasi").length})`,
                    },
                    {
                      id: "etika",
                      label: `${locale === "en" ? "Ethics" : "Etika"} (${checklists.filter((c) => c.category === "etika").length})`,
                    },
                    {
                      id: "gedsi",
                      label: `GEDSI (${checklists.filter((c) => c.category === "gedsi").length})`,
                    },
                    {
                      id: "privasi",
                      label: `${locale === "en" ? "Privacy" : "Privasi"} (${checklists.filter((c) => c.category === "privasi").length})`,
                    },
                  ] as const
                ).map((pill) => (
                  <button
                    key={pill.id}
                    type="button"
                    onClick={() => setChecklistCategoryFilter(pill.id)}
                    className={
                      checklistCategoryFilter === pill.id
                        ? "rounded-[7px] border border-[var(--accent)] bg-[var(--accent-tint)] px-2.5 py-1 text-xs font-medium text-[var(--accent)] cursor-pointer"
                        : "rounded-[7px] border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                    }
                  >
                    {pill.label}
                  </button>
                ))}
              </div>
            </div>

            <div
              tabIndex={0}
              role="region"
              aria-label="Tabel butir checklist kelayakan"
              className="data-table-wrapper"
            >
              <table className="data-table data-table-responsive sm:min-w-[820px]">
                <thead>
                  <tr>
                    <th scope="col" className="w-16">
                      #
                    </th>
                    <th scope="col" className="w-32">
                      {locale === "en" ? "Code" : "Kode"}
                    </th>
                    <th scope="col">
                      {locale === "en" ? "Checklist Item" : "Butir Checklist"}
                    </th>
                    <th scope="col" className="w-28">
                      {locale === "en" ? "Rule" : "Sifat"}
                    </th>
                    <th scope="col" className="w-28">
                      Status
                    </th>
                    <th scope="col" className="w-56">
                      {locale === "en"
                        ? "Created & Updated"
                        : "Dibuat & Diperbarui"}
                    </th>
                    {canEditGlobal ? (
                      <th scope="col" className="w-44 text-right">
                        {t.common.action}
                      </th>
                    ) : null}
                  </tr>
                </thead>
                <tbody>
                  {checklists
                    .filter((item) =>
                      checklistCategoryFilter === "all"
                        ? true
                        : item.category === checklistCategoryFilter,
                    )
                    .map((item) => {
                      const catLabels: Record<ChecklistCategory, string> = {
                        akurasi: locale === "en" ? "Accuracy" : "Akurasi",
                        etika: locale === "en" ? "Ethics" : "Etika",
                        gedsi: "GEDSI",
                        privasi: locale === "en" ? "Privacy" : "Privasi",
                      };
                      return (
                        <tr key={item.id}>
                          <td
                            data-label="#"
                            className="whitespace-nowrap font-mono-ui text-xs text-[var(--text-muted)]"
                          >
                            {item.sortOrder}
                          </td>
                          <th
                            scope="row"
                            data-label={locale === "en" ? "Code" : "Kode"}
                            className="whitespace-nowrap"
                          >
                            <span className="block font-mono-ui text-xs font-medium text-[var(--text-primary)]">
                              {item.code}
                            </span>
                            <span className="mt-1 inline-block">
                              <Badge tone="neutral">
                                {catLabels[item.category]}
                              </Badge>
                            </span>
                          </th>
                          <td
                            data-label={
                              locale === "en" ? "Checklist Item" : "Butir Checklist"
                            }
                          >
                            <p className="font-medium text-[var(--text-primary)]">
                              {item.title}
                            </p>
                            <p className="mt-1 text-xs leading-5 text-[var(--text-secondary)]">
                              {item.description}
                            </p>
                          </td>
                          <td
                            data-label={locale === "en" ? "Rule" : "Sifat"}
                            className="whitespace-nowrap"
                          >
                            <Badge tone={item.isRequired ? "accent" : "neutral"}>
                              {item.isRequired
                                ? locale === "en"
                                  ? "Required"
                                  : "Wajib"
                                : locale === "en"
                                  ? "Optional"
                                  : "Opsional"}
                            </Badge>
                          </td>
                          <td data-label="Status" className="whitespace-nowrap">
                            <Badge tone={item.isActive ? "positive" : "danger"}>
                              {item.isActive
                                ? locale === "en"
                                  ? "Active"
                                  : "Aktif"
                                : locale === "en"
                                  ? "Inactive"
                                  : "Nonaktif"}
                            </Badge>
                          </td>
                          <td
                            data-label={
                              locale === "en"
                                ? "Created & Updated"
                                : "Dibuat & Diperbarui"
                            }
                            className="text-xs text-[var(--text-secondary)]"
                          >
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
                            <td
                              data-label={t.common.action}
                              className="whitespace-nowrap text-right"
                            >
                              <div className="inline-flex items-center justify-end gap-1.5">
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  onClick={() => openEditChecklistModal(item)}
                                >
                                  <Pencil
                                    size={13}
                                    strokeWidth={1.5}
                                    aria-hidden="true"
                                  />
                                  <span>{t.common.edit}</span>
                                </Button>
                                <button
                                  type="button"
                                  disabled={busyChecklistId === item.id}
                                  title={
                                    item.isActive
                                      ? locale === "en"
                                        ? "Deactivate"
                                        : "Nonaktifkan"
                                      : locale === "en"
                                        ? "Activate"
                                        : "Aktifkan"
                                  }
                                  aria-label={`${
                                    item.isActive ? "Nonaktifkan" : "Aktifkan"
                                  } ${item.code}`}
                                  onClick={() =>
                                    void handleToggleChecklistActive(item)
                                  }
                                  className="inline-flex h-8 w-8 items-center justify-center rounded-[7px] border border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] cursor-pointer"
                                >
                                  <Power
                                    size={13}
                                    strokeWidth={1.5}
                                    className={
                                      item.isActive
                                        ? "text-[var(--positive)]"
                                        : "text-[var(--danger)]"
                                    }
                                    aria-hidden="true"
                                  />
                                </button>
                                <button
                                  type="button"
                                  title={t.common.delete}
                                  aria-label={`${t.common.delete} ${item.code}`}
                                  onClick={() => setDeleteChecklistTarget(item)}
                                  className="inline-flex h-8 w-8 items-center justify-center rounded-[7px] border border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-muted)] hover:border-[var(--danger)] hover:bg-[var(--danger-tint)] hover:text-[var(--danger)] cursor-pointer"
                                >
                                  <Trash2
                                    size={13}
                                    strokeWidth={1.5}
                                    aria-hidden="true"
                                  />
                                </button>
                              </div>
                            </td>
                          ) : null}
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      ) : !displayedRuleSet ? (
        <Card>
          <CardContent className="flex flex-wrap items-center justify-between gap-4 py-8 text-sm text-[var(--text-secondary)]">
            <span>
              Belum ada aturan tambahan khusus untuk {organizationName}. Saat ini seluruh penyusunan dan pemeriksaan draf mengikuti Standar Bersama 5 LSM.
            </span>
            {canEditOrg ? (
              <Button variant="secondary" onClick={() => openEditor("organization")}>
                <Plus size={15} strokeWidth={1.5} aria-hidden="true" />
                <span>Buat aturan tambahan LSM</span>
              </Button>
            ) : null}
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-6">
          {(activeTab === "global"
            ? globalRecord
            : activeTab === "organization"
              ? orgRecord
              : globalRecord || orgRecord) ? (
            <div className="grid gap-3 sm:grid-cols-2">
              {activeTab !== "organization" && globalRecord ? (
                <div className="rounded-[var(--radius-md)] border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-4 py-3 text-xs text-[var(--text-secondary)]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium text-[var(--text-primary)]">
                      {locale === "en"
                        ? "Shared Coalition Standard (5 NGOs)"
                        : "Standar Bersama Koalisi (5 LSM)"}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTab("audit_log");
                        void refreshAuditLogs();
                      }}
                      className="font-medium text-[var(--accent)] hover:underline"
                    >
                      {locale === "en" ? "View full log →" : "Lihat log lengkap →"}
                    </button>
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-x-5 gap-y-1">
                    <span>
                      {locale === "en" ? "Created by" : "Dibuat oleh"}{" "}
                      <strong className="font-medium text-[var(--text-primary)]">
                        {globalRecord.createdByName || "Admin Sistem"}
                      </strong>
                      {globalRecord.createdAt
                        ? ` · ${formatWibDate(globalRecord.createdAt, locale, { includeTime: true })}`
                        : ""}
                    </span>
                    <span>
                      {locale === "en" ? "Updated by" : "Diperbarui oleh"}{" "}
                      <strong className="font-medium text-[var(--text-primary)]">
                        {globalRecord.updatedByName ||
                          globalRecord.createdByName ||
                          "Admin Sistem"}
                      </strong>{" "}
                      ·{" "}
                      {formatWibDate(globalRecord.updatedAt, locale, {
                        includeTime: true,
                      })}
                    </span>
                  </div>
                </div>
              ) : null}
              {activeTab !== "global" && orgRecord ? (
                <div className="rounded-[var(--radius-md)] border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-4 py-3 text-xs text-[var(--text-secondary)]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium text-[var(--text-primary)]">
                      {locale === "en"
                        ? `${organizationName} Override`
                        : `Aturan Tambahan ${organizationName}`}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTab("audit_log");
                        void refreshAuditLogs();
                      }}
                      className="font-medium text-[var(--accent)] hover:underline"
                    >
                      {locale === "en" ? "View full log →" : "Lihat log lengkap →"}
                    </button>
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-x-5 gap-y-1">
                    <span>
                      {locale === "en" ? "Created by" : "Dibuat oleh"}{" "}
                      <strong className="font-medium text-[var(--text-primary)]">
                        {orgRecord.createdByName || "Admin / Editor LSM"}
                      </strong>
                      {orgRecord.createdAt
                        ? ` · ${formatWibDate(orgRecord.createdAt, locale, { includeTime: true })}`
                        : ""}
                    </span>
                    <span>
                      {locale === "en" ? "Updated by" : "Diperbarui oleh"}{" "}
                      <strong className="font-medium text-[var(--text-primary)]">
                        {orgRecord.updatedByName ||
                          orgRecord.createdByName ||
                          "Admin / Editor LSM"}
                      </strong>{" "}
                      ·{" "}
                      {formatWibDate(orgRecord.updatedAt, locale, {
                        includeTime: true,
                      })}
                    </span>
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}
          <div className="grid gap-6 xl:grid-cols-12">
            <Card className="xl:col-span-6">
              <CardHeader className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-medium text-[var(--text-primary)]">
                  {t.styleGuide.overview.voiceTitle}
                </h2>
                <Badge tone="positive">{t.adminUsers.active}</Badge>
              </CardHeader>
              <CardContent>
                <p className="whitespace-pre-line text-sm leading-6 text-[var(--text-secondary)]">
                  {displayedRuleSet.voiceSummary || t.common.none}
                </p>
              </CardContent>
            </Card>

            <Card className="xl:col-span-6">
              <CardHeader>
                <h2 className="text-base font-medium text-[var(--text-primary)]">
                  {t.styleGuide.tabs.structure}
                </h2>
              </CardHeader>
              <CardContent>
                <p className="whitespace-pre-line text-sm leading-6 text-[var(--text-secondary)]">
                  {displayedRuleSet.structureRules || t.common.none}
                </p>
              </CardContent>
            </Card>
          </div>

          {displayedRuleSet.sampleExamples ? (
            <Card>
              <CardHeader>
                <h2 className="text-base font-medium text-[var(--text-primary)]">
                  Contoh narasi acuan yang direkomendasikan
                </h2>
              </CardHeader>
              <CardContent>
                <blockquote className="rounded-[8px] border-l-2 border-[var(--accent)] bg-[var(--bg-page)] px-4 py-3 text-sm leading-6 text-[var(--text-primary)]">
                  {displayedRuleSet.sampleExamples}
                </blockquote>
              </CardContent>
            </Card>
          ) : null}

          {/* Tabel aturan per platform */}
          <Card className="overflow-hidden">
            <CardHeader>
              <h2 className="text-base font-medium text-[var(--text-primary)]">
                Aturan penulisan per platform media sosial
              </h2>
            </CardHeader>
            <div
              tabIndex={0}
              role="region"
              aria-label="Tabel aturan penulisan AI per platform"
              className="data-table-wrapper"
            >
              <table className="data-table data-table-responsive">
                <thead>
                  <tr>
                    <th scope="col" className="w-44">
                      Platform
                    </th>
                    <th scope="col">{t.styleGuide.structureCols.standard}</th>
                  </tr>
                </thead>
                <tbody>
                  {PLATFORMS.map((p) => (
                    <tr key={p.key}>
                      <th scope="row" data-label="Platform" className="font-medium text-[var(--text-primary)]">
                        {p.label}
                      </th>
                      <td data-label={t.styleGuide.structureCols.standard} className="leading-6 text-[var(--text-secondary)]">
                        {displayedRuleSet.platformRules?.[p.key] || t.common.none}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <div className="grid items-start gap-6 xl:grid-cols-12">
            {/* Tabel frasa terlarang */}
            <Card className="overflow-hidden xl:col-span-5">
              <CardHeader className="flex flex-wrap items-start justify-between gap-2">
                <div className="space-y-1">
                  <h2 className="inline-flex items-center gap-2 text-base font-medium text-[var(--text-primary)]">
                    <Ban size={16} strokeWidth={1.5} className="text-[var(--danger)]" aria-hidden="true" />
                    <span>
                      {t.styleGuide.tabs.forbidden} ({displayedRuleSet.forbiddenPhrases.length})
                    </span>
                  </h2>
                  <p className="text-xs text-[var(--text-muted)]">
                    {t.styleGuide.forbiddenHelp}
                  </p>
                </div>
                {(activeTab === "global" && canEditGlobal) ||
                (activeTab === "organization" && canEditOrg) ||
                (activeTab === "effective" && (canEditGlobal || canEditOrg)) ? (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={openAddForbiddenModal}
                  >
                    <Plus size={14} strokeWidth={1.5} aria-hidden="true" />
                    <span>{locale === "en" ? "Add phrase" : "Tambah frasa"}</span>
                  </Button>
                ) : null}
              </CardHeader>
              {(() => {
                const orgActiveList =
                  orgRecord && orgRecord.isActive ? orgRecord.forbiddenPhrases : [];
                const orgSet = new Set(orgActiveList);
                const globalSet = new Set(globalRecord?.forbiddenPhrases ?? []);
                const rows = displayedRuleSet.forbiddenPhrases.map((phrase) => {
                  let sourceScope: "global" | "organization" = "global";
                  if (activeTab === "organization") {
                    sourceScope = "organization";
                  } else if (activeTab === "effective") {
                    sourceScope =
                      !globalSet.has(phrase) && orgSet.has(phrase)
                        ? "organization"
                        : "global";
                  }
                  const canEditRow =
                    sourceScope === "global" ? canEditGlobal : canEditOrg;
                  return { phrase, sourceScope, canEditRow };
                });

                if (rows.length === 0) {
                  return (
                    <CardContent className="text-sm text-[var(--text-secondary)]">
                      {locale === "en"
                        ? "No forbidden phrases defined on this layer yet."
                        : "Belum ada frasa terlarang pada lapisan ini."}
                    </CardContent>
                  );
                }

                const showAnyAction = rows.some((r) => r.canEditRow);

                return (
                  <div
                    tabIndex={0}
                    role="region"
                    aria-label="Tabel frasa terlarang"
                    className="data-table-wrapper"
                  >
                    <table className="data-table data-table-responsive">
                      <thead>
                        <tr>
                          <th scope="col" className="w-12">
                            No.
                          </th>
                          <th scope="col">
                            {locale === "en"
                              ? "Disallowed phrase"
                              : "Frasa yang tidak boleh muncul"}
                          </th>
                          {activeTab === "effective" ? (
                            <th scope="col" className="w-28">
                              {locale === "en" ? "Source" : "Sumber"}
                            </th>
                          ) : null}
                          {showAnyAction ? (
                            <th scope="col" className="w-24 text-right">
                              {locale === "en" ? "Actions" : "Aksi"}
                            </th>
                          ) : null}
                        </tr>
                      </thead>
                      <tbody>
                        {rows.map((row, idx) => (
                          <tr key={`${row.sourceScope}-${row.phrase}-${idx}`}>
                            <td
                              data-label="No."
                              className="font-mono-ui text-xs text-[var(--text-muted)]"
                            >
                              {idx + 1}
                            </td>
                            <td
                              data-label={locale === "en" ? "Phrase" : "Frasa"}
                              className="font-medium text-[var(--danger)]"
                            >
                              {row.phrase}
                            </td>
                            {activeTab === "effective" ? (
                              <td
                                data-label={locale === "en" ? "Source" : "Sumber"}
                                className="whitespace-nowrap"
                              >
                                <Badge
                                  tone={
                                    row.sourceScope === "global" ? "neutral" : "accent"
                                  }
                                >
                                  {row.sourceScope === "global"
                                    ? locale === "en"
                                      ? "Shared"
                                      : "Bersama"
                                    : locale === "en"
                                      ? "NGO"
                                      : "LSM"}
                                </Badge>
                              </td>
                            ) : null}
                            {showAnyAction ? (
                              <td
                                data-label={locale === "en" ? "Actions" : "Aksi"}
                                className="whitespace-nowrap text-right"
                              >
                                {row.canEditRow ? (
                                  <div className="inline-flex items-center justify-end gap-1">
                                    <button
                                      type="button"
                                      aria-label={`${t.common.edit} ${row.phrase}`}
                                      onClick={() =>
                                        openEditForbiddenModal(
                                          row.phrase,
                                          row.sourceScope,
                                        )
                                      }
                                      className="inline-flex h-8 w-8 items-center justify-center rounded-[6px] border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                                    >
                                      <Pencil
                                        size={13}
                                        strokeWidth={1.5}
                                        aria-hidden="true"
                                      />
                                    </button>
                                    <button
                                      type="button"
                                      aria-label={`${t.common.delete} ${row.phrase}`}
                                      onClick={() =>
                                        setDeleteForbiddenTarget({
                                          phrase: row.phrase,
                                          scope: row.sourceScope,
                                        })
                                      }
                                      className="inline-flex h-8 w-8 items-center justify-center rounded-[6px] border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:border-[var(--danger)] hover:text-[var(--danger)] cursor-pointer"
                                    >
                                      <Trash2
                                        size={13}
                                        strokeWidth={1.5}
                                        aria-hidden="true"
                                      />
                                    </button>
                                  </div>
                                ) : null}
                              </td>
                            ) : null}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                );
              })()}
            </Card>

            {/* Tabel padanan kalimat */}
            <Card className="overflow-hidden xl:col-span-7">
              <CardHeader>
                <h2 className="text-base font-medium text-[var(--text-primary)]">
                  {t.styleGuide.tabs.equivalents} ({displayedRuleSet.preferredPhrases.length})
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  {t.styleGuide.equivalentsHelp}
                </p>
              </CardHeader>
              {displayedRuleSet.preferredPhrases.length === 0 ? (
                <CardContent className="text-sm text-[var(--text-secondary)]">
                  Belum ada padanan kalimat pada lapisan ini.
                </CardContent>
              ) : (
                <div
                  tabIndex={0}
                  role="region"
                  aria-label="Tabel padanan kalimat baku"
                  className="data-table-wrapper"
                >
                  <table className="data-table data-table-responsive">
                    <thead>
                      <tr>
                        <th scope="col">Hindari ungkapan</th>
                        <th scope="col">Gunakan padanan baku</th>
                      </tr>
                    </thead>
                    <tbody>
                      {displayedRuleSet.preferredPhrases.map((pair, idx) => (
                        <tr key={`${pair.avoid}-${idx}`}>
                          <td data-label="Hindari" className="leading-5 text-[var(--danger)] line-through">
                            {pair.avoid}
                          </td>
                          <td data-label="Gunakan" className="leading-5 text-[var(--positive)]">
                            <span className="inline-flex items-start gap-1.5">
                              <ArrowRight
                                size={14}
                                strokeWidth={1.5}
                                className="mt-0.5 shrink-0"
                                aria-hidden="true"
                              />
                              <span>{pair.use}</span>
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          </div>
        </div>
      )}

      {/* Popup Dialog Form: Ubah Standar / Aturan LSM */}
      <ModalDialog
        open={editScope !== null}
        onClose={() => setEditScope(null)}
        title={t.styleGuide.modalTitle}
        description={t.styleGuide.modalDesc}
        size="xl"
      >
        <form onSubmit={handleSave} className="space-y-5">
          {editScope === "organization" ? (
            <label className="flex items-start gap-2.5 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-page)] p-3 text-sm text-[var(--text-primary)] cursor-pointer">
              <input
                type="checkbox"
                checked={editorForm.isActive}
                onChange={(e) =>
                  setEditorForm((prev) => ({ ...prev, isActive: e.target.checked }))
                }
                className="mt-0.5 h-4 w-4 rounded accent-[var(--accent)]"
              />
              <span>
                Aktifkan aturan tambahan khusus LSM ini (jika dimatikan, seluruh penyusunan draf hanya mengikuti Standar Bersama).
              </span>
            </label>
          ) : null}

          <div className="space-y-1.5">
            <label
              htmlFor="rule-name"
              className="block text-sm font-medium text-[var(--text-primary)]"
            >
              Nama standar atau aturan
            </label>
            <input
              id="rule-name"
              type="text"
              autoFocus
              required
              value={editorForm.name}
              onChange={(e) =>
                setEditorForm((prev) => ({ ...prev, name: e.target.value }))
              }
              className="ui-input"
            />
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="rule-voice"
                className="block text-sm font-medium text-[var(--text-primary)]"
              >
                Karakter suara &amp; pendekatan bahasa
              </label>
              <textarea
                id="rule-voice"
                rows={4}
                required
                value={editorForm.voiceSummary}
                onChange={(e) =>
                  setEditorForm((prev) => ({ ...prev, voiceSummary: e.target.value }))
                }
                className="ui-textarea"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="rule-structure"
                className="block text-sm font-medium text-[var(--text-primary)]"
              >
                Struktur baku penyusunan narasi
              </label>
              <textarea
                id="rule-structure"
                rows={4}
                required
                value={editorForm.structureRules}
                onChange={(e) =>
                  setEditorForm((prev) => ({ ...prev, structureRules: e.target.value }))
                }
                className="ui-textarea"
              />
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-sm font-medium text-[var(--text-primary)]">
              Aturan penulisan per platform
            </p>
            <div className="grid gap-3 md:grid-cols-2">
              {PLATFORMS.map((p) => (
                <div key={p.key} className="space-y-1">
                  <label
                    htmlFor={`rule-plat-${p.key}`}
                    className="block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    {p.label}
                  </label>
                  <input
                    id={`rule-plat-${p.key}`}
                    type="text"
                    value={editorForm.platformRules[p.key] ?? ""}
                    onChange={(e) =>
                      setEditorForm((prev) => ({
                        ...prev,
                        platformRules: {
                          ...prev.platformRules,
                          [p.key]: e.target.value,
                        },
                      }))
                    }
                    className="ui-input"
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="rule-forbidden"
              className="block text-sm font-medium text-[var(--text-primary)]"
            >
              Frasa yang dilarang (satu frasa per baris)
            </label>
            <textarea
              id="rule-forbidden"
              rows={4}
              value={editorForm.forbiddenText}
              onChange={(e) =>
                setEditorForm((prev) => ({ ...prev, forbiddenText: e.target.value }))
              }
              className="ui-textarea font-mono-ui"
            />
          </div>

          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-medium text-[var(--text-primary)]">
                Padanan kalimat baku (Hindari &rarr; Gunakan)
              </p>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() =>
                  setEditorForm((prev) => ({
                    ...prev,
                    preferredPhrases: [
                      ...prev.preferredPhrases,
                      { avoid: "", use: "" },
                    ],
                  }))
                }
              >
                <Plus size={14} strokeWidth={1.5} aria-hidden="true" />
                <span>Tambah padanan</span>
              </Button>
            </div>

            <div className="space-y-2">
              {editorForm.preferredPhrases.map((pair, idx) => (
                <div
                  key={idx}
                  className="grid items-start gap-2 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-page)] p-3 md:grid-cols-[1fr_1fr_auto]"
                >
                  <div>
                    <label
                      htmlFor={`rule-avoid-${idx}`}
                      className="mb-1 block text-xs text-[var(--text-muted)]"
                    >
                      Ungkapan yang dihindari
                    </label>
                    <input
                      id={`rule-avoid-${idx}`}
                      type="text"
                      value={pair.avoid}
                      onChange={(e) =>
                        setEditorForm((prev) => {
                          const next = [...prev.preferredPhrases];
                          next[idx] = { ...next[idx], avoid: e.target.value };
                          return { ...prev, preferredPhrases: next };
                        })
                      }
                      className="ui-input"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor={`rule-use-${idx}`}
                      className="mb-1 block text-xs text-[var(--text-muted)]"
                    >
                      Padanan baku sesuai standar
                    </label>
                    <input
                      id={`rule-use-${idx}`}
                      type="text"
                      value={pair.use}
                      onChange={(e) =>
                        setEditorForm((prev) => {
                          const next = [...prev.preferredPhrases];
                          next[idx] = { ...next[idx], use: e.target.value };
                          return { ...prev, preferredPhrases: next };
                        })
                      }
                      className="ui-input"
                    />
                  </div>
                  <div className="pt-5">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      aria-label={`Hapus padanan ${idx + 1}`}
                      onClick={() =>
                        setEditorForm((prev) => ({
                          ...prev,
                          preferredPhrases:
                            prev.preferredPhrases.length <= 1
                              ? [{ avoid: "", use: "" }]
                              : prev.preferredPhrases.filter((_, i) => i !== idx),
                        }))
                      }
                    >
                      <Trash2 size={14} strokeWidth={1.5} aria-hidden="true" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="rule-examples"
              className="block text-sm font-medium text-[var(--text-primary)]"
            >
              Contoh narasi acuan
            </label>
            <textarea
              id="rule-examples"
              rows={3}
              value={editorForm.sampleExamples}
              onChange={(e) =>
                setEditorForm((prev) => ({ ...prev, sampleExamples: e.target.value }))
              }
              className="ui-textarea"
            />
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--border-hairline)] pt-4">
            <Button
              variant="secondary"
              onClick={() => setEditScope(null)}
              disabled={saving}
            >
              {t.common.cancel}
            </Button>
            <Button type="submit" disabled={saving}>
              <Save size={15} strokeWidth={1.5} aria-hidden="true" />
              <span>{saving ? t.common.saving : t.styleGuide.saveBtn}</span>
            </Button>
          </div>
        </form>
      </ModalDialog>

      {/* Popup Dialog Form: Tambah / Edit Butir Checklist */}
      <ModalDialog
        open={checklistDialogOpen}
        onClose={() => setChecklistDialogOpen(false)}
        title={
          editingChecklistId
            ? locale === "en"
              ? `Edit Checklist Item (${chkCode})`
              : `Edit Butir Checklist (${chkCode})`
            : locale === "en"
              ? "Add Checklist Item"
              : "Tambah Butir Checklist"
        }
        description={
          locale === "en"
            ? "Changes take effect immediately on case verification and AI check workflows."
            : "Perubahan langsung berlaku pada tab Cek kasus serta pemeriksaan AI."
        }
        size="lg"
      >
        <form onSubmit={handleSaveChecklist} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <label
                htmlFor="chk-code"
                className="block text-sm font-medium text-[var(--text-primary)]"
              >
                {locale === "en" ? "Code" : "Kode unik"}
              </label>
              <input
                id="chk-code"
                type="text"
                autoFocus
                required
                value={chkCode}
                onChange={(e) => setChkCode(e.target.value.toUpperCase())}
                placeholder="AKR-04 / ETK-04"
                className="ui-input font-mono-ui uppercase"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="chk-category"
                className="block text-sm font-medium text-[var(--text-primary)]"
              >
                {locale === "en" ? "Category" : "Kategori"}
              </label>
              <SelectBox
                id="chk-category"
                value={chkCategory}
                onChange={(val) => setChkCategory(val as ChecklistCategory)}
                options={[
                  {
                    value: "akurasi",
                    label: locale === "en" ? "Accuracy" : "Akurasi",
                  },
                  {
                    value: "etika",
                    label: locale === "en" ? "Ethics" : "Etika",
                  },
                  { value: "gedsi", label: "GEDSI" },
                  {
                    value: "privasi",
                    label: locale === "en" ? "Privacy" : "Privasi",
                  },
                ]}
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="chk-order"
                className="block text-sm font-medium text-[var(--text-primary)]"
              >
                {locale === "en" ? "Sort order" : "Urutan"}
              </label>
              <input
                id="chk-order"
                type="number"
                min={0}
                max={999}
                required
                value={chkSortOrder}
                onChange={(e) => setChkSortOrder(e.target.value)}
                className="ui-input font-mono-ui"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="chk-title"
              className="block text-sm font-medium text-[var(--text-primary)]"
            >
              {locale === "en" ? "Item title" : "Judul butir checklist"}
            </label>
            <input
              id="chk-title"
              type="text"
              required
              minLength={4}
              maxLength={180}
              value={chkTitle}
              onChange={(e) => setChkTitle(e.target.value)}
              placeholder={
                locale === "en"
                  ? "Concise verification requirement..."
                  : "Kriteria kelayakan yang perlu dicek..."
              }
              className="ui-input"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="chk-desc"
              className="block text-sm font-medium text-[var(--text-primary)]"
            >
              {locale === "en" ? "Description / guidance" : "Deskripsi & panduan cek"}
            </label>
            <textarea
              id="chk-desc"
              rows={3}
              required
              minLength={10}
              maxLength={800}
              value={chkDescription}
              onChange={(e) => setChkDescription(e.target.value)}
              placeholder={
                locale === "en"
                  ? "Explain what editor/reviewer and AI should check for this criterion..."
                  : "Jelaskan hal spesifik yang wajib diperiksa manusia dan AI pada butir ini..."
              }
              className="ui-textarea"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex items-start gap-2.5 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-page)] p-3 text-xs text-[var(--text-primary)] cursor-pointer">
              <input
                type="checkbox"
                checked={chkRequired}
                onChange={(e) => setChkRequired(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[var(--accent)]"
              />
              <span>
                {locale === "en"
                  ? "Required before Ready to Publish / Export"
                  : "Wajib dicentang manusia sebelum Siap Terbit"}
              </span>
            </label>

            <label className="flex items-start gap-2.5 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-page)] p-3 text-xs text-[var(--text-primary)] cursor-pointer">
              <input
                type="checkbox"
                checked={chkActive}
                onChange={(e) => setChkActive(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[var(--accent)]"
              />
              <span>
                {locale === "en"
                  ? "Active in case verification workflow"
                  : "Aktif pada alur pemeriksaan kasus"}
              </span>
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--border-hairline)] pt-4">
            <Button
              variant="secondary"
              onClick={() => setChecklistDialogOpen(false)}
              disabled={savingChecklist}
            >
              {t.common.cancel}
            </Button>
            <Button type="submit" disabled={savingChecklist}>
              <Save size={15} strokeWidth={1.5} aria-hidden="true" />
              <span>
                {savingChecklist ? t.common.saving : t.common.save}
              </span>
            </Button>
          </div>
        </form>
      </ModalDialog>

      {/* Popup Dialog Konfirmasi Hapus Butir Checklist */}
      <ModalDialog
        open={deleteChecklistTarget !== null}
        onClose={() => setDeleteChecklistTarget(null)}
        title={
          locale === "en"
            ? `Delete ${deleteChecklistTarget?.code}?`
            : `Hapus butir ${deleteChecklistTarget?.code}?`
        }
        description={
          deleteChecklistTarget
            ? locale === "en"
              ? "Only items not yet referenced by existing cases can be permanently removed. For already-used items, deactivate instead."
              : "Hanya butir yang belum pernah dipakai di riwayat kasus yang dapat dihapus permanen. Jika sudah terpakai, gunakan tombol nonaktifkan agar jejak audit tetap utuh."
            : undefined
        }
        size="sm"
      >
        <form onSubmit={handleConfirmDeleteChecklist} className="space-y-4">
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--border-hairline)] pt-4">
            <Button
              variant="secondary"
              onClick={() => setDeleteChecklistTarget(null)}
              disabled={deletingChecklist}
            >
              {t.common.cancel}
            </Button>
            <Button
              type="submit"
              disabled={deletingChecklist}
              className="bg-[var(--danger)] text-white hover:opacity-90"
            >
              <Trash2 size={14} strokeWidth={1.5} aria-hidden="true" />
              <span>
                {deletingChecklist
                  ? locale === "en"
                    ? "Deleting..."
                    : "Menghapus..."
                  : t.common.delete}
              </span>
            </Button>
          </div>
        </form>
      </ModalDialog>

      {/* Popup Dialog Form: Tambah / Edit Aturan Sistem Inti AI */}
      <ModalDialog
        open={coreRuleDialogOpen}
        onClose={() => setCoreRuleDialogOpen(false)}
        title={
          editingCoreRuleId
            ? locale === "en"
              ? `Edit Core Rule (${crCode})`
              : `Edit Aturan Sistem Inti (${crCode})`
            : locale === "en"
              ? "Add System Core AI Rule"
              : "Tambah Aturan Sistem Inti AI"
        }
        description={
          locale === "en"
            ? "Active core rules are persisted in PostgreSQL & system-core-rules.json and injected into all AI prompts."
            : "Aturan inti yang aktif disimpan di database & system-core-rules.json serta disuntikkan ke seluruh alur prompt AI."
        }
        size="lg"
      >
        <form onSubmit={handleSaveCoreRule} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <label
                htmlFor="cr-code"
                className="block text-sm font-medium text-[var(--text-primary)]"
              >
                {t.styleGuide.coreRuleCols.code}
              </label>
              <input
                id="cr-code"
                type="text"
                autoFocus
                required
                value={crCode}
                onChange={(e) => setCrCode(e.target.value.toUpperCase())}
                placeholder="PRN-06"
                className="ui-input font-mono-ui uppercase"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="cr-domain-id"
                className="block text-sm font-medium text-[var(--text-primary)]"
              >
                {locale === "en" ? "Category (ID)" : "Kategori (Indonesia)"}
              </label>
              <input
                id="cr-domain-id"
                type="text"
                required
                minLength={3}
                value={crDomainId}
                onChange={(e) => setCrDomainId(e.target.value)}
                placeholder="Kendali manusia"
                className="ui-input"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="cr-order"
                className="block text-sm font-medium text-[var(--text-primary)]"
              >
                {locale === "en" ? "Sort order" : "Urutan"}
              </label>
              <input
                id="cr-order"
                type="number"
                min={0}
                max={999}
                required
                value={crSortOrder}
                onChange={(e) => setCrSortOrder(e.target.value)}
                className="ui-input font-mono-ui"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="cr-rule-id"
              className="block text-sm font-medium text-[var(--text-primary)]"
            >
              {locale === "en"
                ? "Core rule statement (Indonesian — injected to AI)"
                : "Isi aturan sistem inti (Indonesia — disuntikkan ke AI)"}
            </label>
            <textarea
              id="cr-rule-id"
              rows={3}
              required
              minLength={10}
              maxLength={1200}
              value={crRuleId}
              onChange={(e) => setCrRuleId(e.target.value)}
              className="ui-textarea"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="cr-domain-en"
                className="block text-sm font-medium text-[var(--text-primary)]"
              >
                {locale === "en"
                  ? "Category (English, optional)"
                  : "Kategori Inggris (opsional)"}
              </label>
              <input
                id="cr-domain-en"
                type="text"
                value={crDomainEn}
                onChange={(e) => setCrDomainEn(e.target.value)}
                placeholder={crDomainId || "English category"}
                className="ui-input"
              />
            </div>
            <div className="space-y-1.5">
              <label
                htmlFor="cr-rule-en"
                className="block text-sm font-medium text-[var(--text-primary)]"
              >
                {locale === "en"
                  ? "Core rule (English, optional)"
                  : "Isi aturan Inggris (opsional)"}
              </label>
              <input
                id="cr-rule-en"
                type="text"
                value={crRuleEn}
                onChange={(e) => setCrRuleEn(e.target.value)}
                placeholder="English version..."
                className="ui-input"
              />
            </div>
          </div>

          <label className="flex items-start gap-2.5 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-page)] p-3 text-xs text-[var(--text-primary)] cursor-pointer">
            <input
              type="checkbox"
              checked={crIsActive}
              onChange={(e) => setCrIsActive(e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-[var(--accent)]"
            />
            <span>
              {locale === "en"
                ? "Active and injected into AI workflow prompts"
                : "Aktif dan langsung disuntikkan ke seluruh system prompt AI"}
            </span>
          </label>

          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--border-hairline)] pt-4">
            <Button
              variant="secondary"
              onClick={() => setCoreRuleDialogOpen(false)}
              disabled={savingCoreRule}
            >
              {t.common.cancel}
            </Button>
            <Button type="submit" disabled={savingCoreRule}>
              <Save size={15} strokeWidth={1.5} aria-hidden="true" />
              <span>{savingCoreRule ? t.common.saving : t.common.save}</span>
            </Button>
          </div>
        </form>
      </ModalDialog>

      {/* Popup Dialog Konfirmasi Hapus Aturan Sistem Inti */}
      <ModalDialog
        open={deleteCoreRuleTarget !== null}
        onClose={() => setDeleteCoreRuleTarget(null)}
        title={
          locale === "en"
            ? `Delete ${deleteCoreRuleTarget?.code}?`
            : `Hapus aturan ${deleteCoreRuleTarget?.code}?`
        }
        description={
          locale === "en"
            ? "This rule will be removed from PostgreSQL and system-core-rules.json."
            : "Aturan akan dihapus dari tabel system_core_rules dan berkas system-core-rules.json."
        }
        size="sm"
      >
        <form onSubmit={handleConfirmDeleteCoreRule} className="space-y-4">
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--border-hairline)] pt-4">
            <Button
              variant="secondary"
              onClick={() => setDeleteCoreRuleTarget(null)}
              disabled={deletingCoreRule}
            >
              {t.common.cancel}
            </Button>
            <Button
              type="submit"
              disabled={deletingCoreRule}
              className="bg-[var(--danger)] text-white hover:opacity-90"
            >
              <Trash2 size={14} strokeWidth={1.5} aria-hidden="true" />
              <span>
                {deletingCoreRule
                  ? locale === "en"
                    ? "Deleting..."
                    : "Menghapus..."
                  : t.common.delete}
              </span>
            </Button>
          </div>
        </form>
      </ModalDialog>

      {/* Popup Dialog Tambah / Edit Frasa Terlarang */}
      <ModalDialog
        open={forbiddenDialogOpen}
        onClose={() => setForbiddenDialogOpen(false)}
        title={
          editingForbiddenOldPhrase
            ? locale === "en"
              ? "Edit forbidden phrase"
              : "Ubah frasa terlarang"
            : locale === "en"
              ? "Add forbidden phrase"
              : "Tambah frasa terlarang"
        }
        description={
          locale === "en"
            ? "Saved dynamically to style_guides in PostgreSQL and synced to ai/style-guide/default-style.json for Shared standards."
            : "Disimpan dinamis ke style_guides (PostgreSQL) dan disinkronkan ke ai/style-guide/default-style.json untuk Standar Bersama."
        }
        size="sm"
      >
        <form onSubmit={handleSaveForbiddenPhrase} className="space-y-4">
          {!editingForbiddenOldPhrase && canEditGlobal && canEditOrg && activeTab === "effective" ? (
            <div className="space-y-1.5">
              <label
                htmlFor="forbidden-scope-select"
                className="block text-sm font-medium text-[var(--text-primary)]"
              >
                {locale === "en" ? "Target rule layer" : "Lapisan aturan"}
              </label>
              <SelectBox
                id="forbidden-scope-select"
                value={forbiddenScope}
                onChange={(val) =>
                  setForbiddenScope(val as "global" | "organization")
                }
                options={[
                  {
                    value: "global",
                    label:
                      locale === "en"
                        ? "Shared Coalition Standard (5 NGOs)"
                        : "Standar Bersama (5 LSM)",
                  },
                  {
                    value: "organization",
                    label:
                      locale === "en"
                        ? `${organizationName} Override`
                        : `Tambahan khusus ${organizationName}`,
                  },
                ]}
              />
            </div>
          ) : (
            <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
              <span>{locale === "en" ? "Layer:" : "Lapisan:"}</span>
              <Badge tone={forbiddenScope === "global" ? "neutral" : "accent"}>
                {forbiddenScope === "global"
                  ? locale === "en"
                    ? "Shared Coalition (5 NGOs)"
                    : "Standar Bersama (5 LSM)"
                  : organizationName}
              </Badge>
            </div>
          )}

          <div className="space-y-1.5">
            <label
              htmlFor="forbidden-phrase-input"
              className="block text-sm font-medium text-[var(--text-primary)]"
            >
              {locale === "en"
                ? "Phrase to detect deterministically (ETK-03)"
                : "Frasa yang dilarang muncul (dicek di ETK-03)"}
            </label>
            <input
              id="forbidden-phrase-input"
              type="text"
              autoFocus
              required
              minLength={2}
              maxLength={120}
              value={forbiddenPhraseInput}
              onChange={(e) => setForbiddenPhraseInput(e.target.value)}
              placeholder={
                locale === "en"
                  ? "e.g., jangan bodoh"
                  : "Misal: jangan bodoh"
              }
              className="ui-input"
            />
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--border-hairline)] pt-4">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setForbiddenDialogOpen(false)}
              disabled={savingForbidden}
            >
              {t.common.cancel}
            </Button>
            <Button type="submit" disabled={savingForbidden}>
              <Save size={15} strokeWidth={1.5} aria-hidden="true" />
              <span>{savingForbidden ? t.common.saving : t.common.save}</span>
            </Button>
          </div>
        </form>
      </ModalDialog>

      {/* Popup Dialog Konfirmasi Hapus Frasa Terlarang */}
      <ModalDialog
        open={deleteForbiddenTarget !== null}
        onClose={() => setDeleteForbiddenTarget(null)}
        title={
          locale === "en"
            ? `Delete "${deleteForbiddenTarget?.phrase}"?`
            : `Hapus frasa "${deleteForbiddenTarget?.phrase}"?`
        }
        description={
          locale === "en"
            ? "This phrase will no longer be flagged deterministically on ETK-03."
            : "Frasa ini tidak lagi ditandai secara deterministik pada checklist ETK-03."
        }
        size="sm"
      >
        <form onSubmit={handleConfirmDeleteForbidden} className="space-y-4">
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--border-hairline)] pt-4">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setDeleteForbiddenTarget(null)}
              disabled={deletingForbidden}
            >
              {t.common.cancel}
            </Button>
            <Button
              type="submit"
              disabled={deletingForbidden}
              className="bg-[var(--danger)] text-white hover:opacity-90"
            >
              <Trash2 size={14} strokeWidth={1.5} aria-hidden="true" />
              <span>
                {deletingForbidden
                  ? locale === "en"
                    ? "Deleting..."
                    : "Menghapus..."
                  : t.common.delete}
              </span>
            </Button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
