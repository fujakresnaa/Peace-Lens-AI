"use client";

import { useMemo, useState, type FormEvent } from "react";
import {
  Pencil,
  Plus,
  Power,
  RotateCcw,
  Save,
  Search,
  UserPlus,
} from "lucide-react";
import type { ManagedUserRow } from "@/lib/user-service";
import { formatWibDate } from "@/lib/utils";
import { useI18n } from "@/components/layout/i18n-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ModalDialog } from "@/components/ui/modal-dialog";
import { SelectBox } from "@/components/ui/select-box";

interface OrgOption {
  id: string;
  name: string;
  slug: string;
}

export function AdminUsersPanel({
  initialOrganizations,
  initialUsers,
  currentUserId,
}: {
  initialOrganizations: OrgOption[];
  initialUsers: ManagedUserRow[];
  currentUserId: string;
}) {
  const { locale, t } = useI18n();
  const [users, setUsers] = useState<ManagedUserRow[]>(initialUsers);

  // Filter state
  const [query, setQuery] = useState("");
  const [orgFilter, setOrgFilter] = useState("all");
  const [roleFilter, setRoleFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");

  // Modal tambah user baru
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [organizationId, setOrganizationId] = useState(
    initialOrganizations[0]?.id ?? "",
  );
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<"admin" | "editor" | "reviewer">("editor");
  const [submitting, setSubmitting] = useState(false);

  // Modal edit user
  const [editTarget, setEditTarget] = useState<ManagedUserRow | null>(null);
  const [editOrgId, setEditOrgId] = useState("");
  const [editName, setEditName] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [editRole, setEditRole] = useState<"admin" | "editor" | "reviewer">(
    "editor",
  );
  const [editIsActive, setEditIsActive] = useState(true);
  const [editNewPassword, setEditNewPassword] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);
  const [busyUserId, setBusyUserId] = useState<string | null>(null);

  const [feedback, setFeedback] = useState<{
    tone: "positive" | "danger";
    text: string;
  } | null>(null);

  const filteredUsers = useMemo(() => {
    const q = query.trim().toLowerCase();
    return users.filter((u) => {
      if (orgFilter !== "all" && u.organizationId !== orgFilter) return false;
      if (roleFilter !== "all" && u.role !== roleFilter) return false;
      if (statusFilter === "active" && !u.isActive) return false;
      if (statusFilter === "inactive" && u.isActive) return false;
      if (!q) return true;
      return (
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.organizationName.toLowerCase().includes(q)
      );
    });
  }, [users, query, orgFilter, roleFilter, statusFilter]);

  const activeCount = useMemo(
    () => users.filter((u) => u.isActive).length,
    [users],
  );
  const adminCount = useMemo(
    () => users.filter((u) => u.role === "admin" && u.isActive).length,
    [users],
  );
  const hasFilters =
    Boolean(query.trim()) ||
    orgFilter !== "all" ||
    roleFilter !== "all" ||
    statusFilter !== "all";

  function openCreateModal() {
    setFeedback(null);
    setOrganizationId(initialOrganizations[0]?.id ?? "");
    setName("");
    setEmail("");
    setPassword("");
    setRole("editor");
    setCreateDialogOpen(true);
  }

  function openEditModal(userRow: ManagedUserRow) {
    setFeedback(null);
    setEditTarget(userRow);
    setEditOrgId(userRow.organizationId);
    setEditName(userRow.name);
    setEditEmail(userRow.email);
    setEditRole(userRow.role);
    setEditIsActive(userRow.isActive);
    setEditNewPassword("");
  }

  async function handleCreateSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFeedback(null);
    setSubmitting(true);

    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          organizationId,
          name,
          email,
          password,
          role,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({
          tone: "danger",
          text: data.error || t.common.unknownError,
        });
        return;
      }

      const refreshRes = await fetch("/api/admin/users");
      if (refreshRes.ok) {
        const refreshed = await refreshRes.json();
        setUsers(refreshed.users);
      }

      setName("");
      setEmail("");
      setPassword("");
      setCreateDialogOpen(false);
      setFeedback({
        tone: "positive",
        text:
          locale === "en"
            ? `Account created for ${data.email}.`
            : `Akun pengguna ${data.email} berhasil dibuat.`,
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

  async function handleEditSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editTarget) return;
    setFeedback(null);

    if (editNewPassword.trim() && editNewPassword.trim().length < 8) {
      setFeedback({
        tone: "danger",
        text:
          locale === "en"
            ? "New password must be at least 8 characters."
            : "Kata sandi baru minimal 8 karakter.",
      });
      return;
    }

    setSavingEdit(true);
    try {
      const res = await fetch(`/api/admin/users/${editTarget.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          organizationId: editOrgId,
          name: editName.trim(),
          email: editEmail.trim(),
          role: editRole,
          isActive: editIsActive,
          ...(editNewPassword.trim()
            ? { password: editNewPassword.trim() }
            : {}),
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

      if (Array.isArray(payload.users)) {
        setUsers(payload.users);
      }
      const updatedEmail = payload.user?.email ?? editEmail;
      setEditTarget(null);
      setFeedback({
        tone: "positive",
        text: payload.passwordUpdated
          ? locale === "en"
            ? `Account ${updatedEmail} and its password were updated.`
            : `Data akun dan kata sandi ${updatedEmail} berhasil diperbarui.`
          : locale === "en"
            ? `Account ${updatedEmail} updated.`
            : `Data akun ${updatedEmail} berhasil diperbarui.`,
      });
    } catch {
      setFeedback({
        tone: "danger",
        text: t.common.networkError,
      });
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleToggleActive(userRow: ManagedUserRow) {
    setFeedback(null);
    setBusyUserId(userRow.id);
    try {
      const res = await fetch(`/api/admin/users/${userRow.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !userRow.isActive }),
      });
      const payload = await res.json();
      if (!res.ok) {
        setFeedback({
          tone: "danger",
          text: payload.error || t.common.unknownError,
        });
        return;
      }

      if (Array.isArray(payload.users)) {
        setUsers(payload.users);
      }
      setFeedback({
        tone: "positive",
        text: !userRow.isActive
          ? locale === "en"
            ? `${userRow.name} reactivated.`
            : `Akun ${userRow.name} diaktifkan kembali.`
          : locale === "en"
            ? `${userRow.name} disabled.`
            : `Akun ${userRow.name} dinonaktifkan.`,
      });
    } catch {
      setFeedback({
        tone: "danger",
        text: t.common.networkError,
      });
    } finally {
      setBusyUserId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-medium tracking-tight text-[var(--text-primary)] sm:text-[28px]">
            {t.adminUsers.pageTitle}
          </h1>
          <p className="max-w-3xl text-sm text-[var(--text-secondary)]">
            {t.adminUsers.pageDesc}
          </p>
        </div>

        <Button onClick={openCreateModal}>
          <Plus size={16} strokeWidth={1.5} aria-hidden="true" />
          <span>{t.adminUsers.addBtn}</span>
        </Button>
      </div>

      {/* Ringkasan Akun */}
      <div className="grid gap-3 sm:grid-cols-3">
        <Card>
          <CardContent className="py-4">
            <p className="text-xs font-medium text-[var(--text-muted)]">
              {t.adminUsers.totalLabel}
            </p>
            <p className="mt-1 font-display text-2xl font-semibold text-[var(--text-primary)] tabular-nums">
              {users.length}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="py-4">
            <p className="text-xs font-medium text-[var(--text-muted)]">
              {locale === "en" ? "Active Accounts" : "Akun Aktif"}
            </p>
            <p className="mt-1 font-display text-2xl font-semibold text-[var(--positive)] tabular-nums">
              {activeCount}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="py-4">
            <p className="text-xs font-medium text-[var(--text-muted)]">
              {locale === "en"
                ? "Active Admins / Coalition NGOs"
                : "Admin Aktif / Lembaga LSM"}
            </p>
            <p className="mt-1 font-display text-2xl font-semibold text-[var(--text-primary)] tabular-nums">
              {adminCount} / {initialOrganizations.length}
            </p>
          </CardContent>
        </Card>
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

      {/* Filter & Pencarian */}
      <Card>
        <CardContent className="grid gap-3 py-4 sm:grid-cols-2 lg:grid-cols-12 lg:items-center">
          <div className="relative lg:col-span-4">
            <Search
              size={14}
              strokeWidth={1.5}
              className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[var(--text-muted)]"
              aria-hidden="true"
            />
            <input
              type="search"
              aria-label={t.adminUsers.searchPlaceholder}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t.adminUsers.searchPlaceholder}
              className="ui-input pl-9"
            />
          </div>

          <div className="lg:col-span-3">
            <SelectBox
              ariaLabel={t.adminUsers.orgLabel}
              value={orgFilter}
              searchable="auto"
              searchThreshold={5}
              onChange={setOrgFilter}
              options={[
                { value: "all", label: t.adminUsers.allOrgs },
                ...initialOrganizations.map((org) => ({
                  value: org.id,
                  label: org.name,
                  keywords: org.slug,
                })),
              ]}
            />
          </div>

          <div className="lg:col-span-2">
            <SelectBox
              ariaLabel={t.adminUsers.roleLabel}
              value={roleFilter}
              onChange={setRoleFilter}
              options={[
                { value: "all", label: t.adminUsers.allRoles },
                { value: "admin", label: t.roles.admin },
                { value: "editor", label: t.roles.editor },
                { value: "reviewer", label: t.roles.reviewer },
              ]}
            />
          </div>

          <div className="flex items-center gap-2 lg:col-span-3">
            <SelectBox
              ariaLabel={t.adminUsers.tableCols.status}
              value={statusFilter}
              onChange={setStatusFilter}
              className="flex-1"
              options={[
                { value: "all", label: t.adminUsers.allStatuses },
                { value: "active", label: t.adminUsers.active },
                { value: "inactive", label: t.adminUsers.inactive },
              ]}
            />
            {hasFilters ? (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                title={locale === "en" ? "Reset filters" : "Reset filter"}
                onClick={() => {
                  setQuery("");
                  setOrgFilter("all");
                  setRoleFilter("all");
                  setStatusFilter("all");
                }}
              >
                <RotateCcw size={14} strokeWidth={1.5} aria-hidden="true" />
              </Button>
            ) : null}
          </div>
        </CardContent>
      </Card>

      <Card className="overflow-hidden">
        <div
          tabIndex={0}
          role="region"
          aria-label={t.adminUsers.pageTitle}
          className="data-table-wrapper"
        >
          <table className="data-table data-table-responsive sm:min-w-[880px]">
            <caption className="visually-hidden">
              {t.adminUsers.pageTitle}
            </caption>
            <thead>
              <tr>
                <th scope="col">{t.adminUsers.tableCols.name}</th>
                <th scope="col">{t.adminUsers.tableCols.email}</th>
                <th scope="col">{t.adminUsers.tableCols.org}</th>
                <th scope="col">{t.adminUsers.tableCols.role}</th>
                <th scope="col">{t.adminUsers.tableCols.status}</th>
                <th scope="col">{t.adminUsers.tableCols.joinedAt}</th>
                <th scope="col" className="text-right">
                  {t.adminUsers.tableCols.action}
                </th>
              </tr>
            </thead>
            <tbody>
              {filteredUsers.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="py-8 text-center text-sm text-[var(--text-muted)]"
                  >
                    {locale === "en"
                      ? "No user accounts match the current filter."
                      : "Tidak ada akun pengguna yang cocok dengan filter ini."}
                  </td>
                </tr>
              ) : (
                filteredUsers.map((u) => {
                  const isSelf = u.id === currentUserId;
                  return (
                    <tr
                      key={u.id}
                      className={!u.isActive ? "opacity-70" : undefined}
                    >
                      <th
                        scope="row"
                        data-label={t.adminUsers.tableCols.name}
                        className="font-medium text-[var(--text-primary)]"
                      >
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span>{u.name}</span>
                          {isSelf ? (
                            <Badge tone="accent">
                              {locale === "en" ? "You" : "Saya"}
                            </Badge>
                          ) : null}
                        </div>
                      </th>
                      <td
                        data-label={t.adminUsers.tableCols.email}
                        className="font-mono-ui text-xs text-[var(--text-secondary)]"
                      >
                        {u.email}
                      </td>
                      <td
                        data-label={t.adminUsers.tableCols.org}
                        className="text-[var(--text-secondary)]"
                      >
                        {u.organizationName}
                      </td>
                      <td
                        data-label={t.adminUsers.tableCols.role}
                        className="whitespace-nowrap"
                      >
                        <Badge tone={u.role === "admin" ? "accent" : "neutral"}>
                          {t.roles[u.role]}
                        </Badge>
                      </td>
                      <td
                        data-label={t.adminUsers.tableCols.status}
                        className="whitespace-nowrap"
                      >
                        <Badge tone={u.isActive ? "positive" : "danger"}>
                          {u.isActive
                            ? t.adminUsers.active
                            : t.adminUsers.inactive}
                        </Badge>
                      </td>
                      <td
                        data-label={t.adminUsers.tableCols.joinedAt}
                        className="text-xs text-[var(--text-secondary)]"
                      >
                        <div>
                          {formatWibDate(u.createdAt, locale, {
                            includeTime: true,
                          })}
                        </div>
                        <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                          {locale === "en" ? "Updated:" : "Diperbarui:"}{" "}
                          {formatWibDate(u.updatedAt, locale, {
                            includeTime: true,
                          })}
                        </div>
                      </td>
                      <td
                        data-label={t.adminUsers.tableCols.action}
                        className="whitespace-nowrap text-right"
                      >
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            onClick={() => openEditModal(u)}
                          >
                            <Pencil
                              size={13}
                              strokeWidth={1.5}
                              aria-hidden="true"
                            />
                            <span>{t.adminUsers.editBtn}</span>
                          </Button>
                          <button
                            type="button"
                            disabled={busyUserId === u.id || isSelf}
                            title={
                              isSelf
                                ? locale === "en"
                                  ? "Cannot disable your own active account"
                                  : "Tidak dapat menonaktifkan akun Anda sendiri"
                                : u.isActive
                                  ? t.adminUsers.deactivateBtn
                                  : t.adminUsers.activateBtn
                            }
                            aria-label={`${
                              u.isActive
                                ? t.adminUsers.deactivateBtn
                                : t.adminUsers.activateBtn
                            } ${u.name}`}
                            onClick={() => void handleToggleActive(u)}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-[7px] border border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
                          >
                            <Power
                              size={13}
                              strokeWidth={1.5}
                              className={
                                u.isActive
                                  ? "text-[var(--positive)]"
                                  : "text-[var(--danger)]"
                              }
                              aria-hidden="true"
                            />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Popup Dialog Form: Tambah Akun Baru */}
      <ModalDialog
        open={createDialogOpen}
        onClose={() => setCreateDialogOpen(false)}
        title={t.adminUsers.modalTitle}
        description={t.adminUsers.modalDesc}
        size="md"
      >
        <form onSubmit={handleCreateSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="org-select"
              className="block text-sm font-medium text-[var(--text-primary)]"
            >
              {t.adminUsers.orgLabel}
            </label>
            <SelectBox
              id="org-select"
              value={organizationId}
              searchable="auto"
              searchThreshold={5}
              onChange={setOrganizationId}
              options={initialOrganizations.map((org) => ({
                value: org.id,
                label: org.name,
                keywords: org.slug,
              }))}
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="user-name"
              className="block text-sm font-medium text-[var(--text-primary)]"
            >
              {t.adminUsers.nameLabel}
            </label>
            <input
              id="user-name"
              type="text"
              autoFocus
              required
              minLength={2}
              maxLength={120}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="ui-input"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="user-email"
              className="block text-sm font-medium text-[var(--text-primary)]"
            >
              {t.adminUsers.emailLabel}
            </label>
            <input
              id="user-email"
              type="email"
              spellCheck={false}
              autoCapitalize="none"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="ui-input"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="user-password"
                className="block text-sm font-medium text-[var(--text-primary)]"
              >
                {t.adminUsers.passwordLabel}
              </label>
              <input
                id="user-password"
                type="password"
                minLength={8}
                maxLength={128}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="ui-input"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="user-role"
                className="block text-sm font-medium text-[var(--text-primary)]"
              >
                {t.adminUsers.roleLabel}
              </label>
              <SelectBox
                id="user-role"
                value={role}
                onChange={(val) =>
                  setRole(val as "admin" | "editor" | "reviewer")
                }
                options={[
                  { value: "editor", label: t.roles.editor },
                  { value: "reviewer", label: t.roles.reviewer },
                  { value: "admin", label: t.roles.admin },
                ]}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--border-hairline)] pt-4">
            <Button
              variant="secondary"
              onClick={() => setCreateDialogOpen(false)}
              disabled={submitting}
            >
              {t.common.cancel}
            </Button>
            <Button type="submit" disabled={submitting}>
              <UserPlus size={15} strokeWidth={1.5} aria-hidden="true" />
              <span>{submitting ? t.common.saving : t.adminUsers.submitBtn}</span>
            </Button>
          </div>
        </form>
      </ModalDialog>

      {/* Popup Dialog Form: Edit Akun Pengguna (Khusus Admin) */}
      <ModalDialog
        open={editTarget !== null}
        onClose={() => setEditTarget(null)}
        title={t.adminUsers.editModalTitle}
        description={t.adminUsers.editModalDesc}
        size="md"
      >
        <form onSubmit={handleEditSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="edit-org-select"
              className="block text-sm font-medium text-[var(--text-primary)]"
            >
              {t.adminUsers.orgLabel}
            </label>
            <SelectBox
              id="edit-org-select"
              value={editOrgId}
              searchable="auto"
              searchThreshold={5}
              onChange={setEditOrgId}
              options={initialOrganizations.map((org) => ({
                value: org.id,
                label: org.name,
                keywords: org.slug,
              }))}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="edit-user-name"
                className="block text-sm font-medium text-[var(--text-primary)]"
              >
                {t.adminUsers.nameLabel}
              </label>
              <input
                id="edit-user-name"
                type="text"
                autoFocus
                required
                minLength={2}
                maxLength={120}
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="ui-input"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="edit-user-email"
                className="block text-sm font-medium text-[var(--text-primary)]"
              >
                {t.adminUsers.emailLabel}
              </label>
              <input
                id="edit-user-email"
                type="email"
                spellCheck={false}
                autoCapitalize="none"
                required
                value={editEmail}
                onChange={(e) => setEditEmail(e.target.value)}
                className="ui-input"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="edit-user-role"
                className="block text-sm font-medium text-[var(--text-primary)]"
              >
                {t.adminUsers.roleLabel}
              </label>
              <SelectBox
                id="edit-user-role"
                value={editRole}
                onChange={(val) =>
                  setEditRole(val as "admin" | "editor" | "reviewer")
                }
                options={[
                  { value: "editor", label: t.roles.editor },
                  { value: "reviewer", label: t.roles.reviewer },
                  { value: "admin", label: t.roles.admin },
                ]}
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="edit-user-status"
                className="block text-sm font-medium text-[var(--text-primary)]"
              >
                {t.adminUsers.tableCols.status}
              </label>
              <SelectBox
                id="edit-user-status"
                value={editIsActive ? "active" : "inactive"}
                disabled={editTarget?.id === currentUserId}
                onChange={(val) => setEditIsActive(val === "active")}
                options={[
                  { value: "active", label: t.adminUsers.active },
                  { value: "inactive", label: t.adminUsers.inactive },
                ]}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="edit-user-password"
              className="block text-sm font-medium text-[var(--text-primary)]"
            >
              {t.adminUsers.optionalPasswordLabel}
            </label>
            <input
              id="edit-user-password"
              type="password"
              minLength={8}
              maxLength={128}
              autoComplete="new-password"
              value={editNewPassword}
              onChange={(e) => setEditNewPassword(e.target.value)}
              placeholder="••••••••"
              className="ui-input"
            />
            <p className="text-xs text-[var(--text-muted)]">
              {t.adminUsers.optionalPasswordHint}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--border-hairline)] pt-4">
            <Button
              variant="secondary"
              onClick={() => setEditTarget(null)}
              disabled={savingEdit}
            >
              {t.common.cancel}
            </Button>
            <Button type="submit" disabled={savingEdit}>
              <Save size={15} strokeWidth={1.5} aria-hidden="true" />
              <span>
                {savingEdit ? t.common.saving : t.adminUsers.saveChangesBtn}
              </span>
            </Button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
