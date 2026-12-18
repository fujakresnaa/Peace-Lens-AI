"use client";

import { useState, type FormEvent } from "react";
import { Plus, UserPlus } from "lucide-react";
import { useI18n } from "@/components/layout/i18n-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ModalDialog } from "@/components/ui/modal-dialog";

interface OrgOption {
  id: string;
  name: string;
  slug: string;
}

interface UserRow {
  id: string;
  name: string;
  email: string;
  role: "admin" | "editor" | "reviewer";
  isActive: boolean;
  organizationId: string;
  organizationName: string;
}

export function AdminUsersPanel({
  initialOrganizations,
  initialUsers,
}: {
  initialOrganizations: OrgOption[];
  initialUsers: UserRow[];
}) {
  const { t } = useI18n();
  const [users, setUsers] = useState<UserRow[]>(initialUsers);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [organizationId, setOrganizationId] = useState(
    initialOrganizations[0]?.id ?? "",
  );
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<"admin" | "editor" | "reviewer">("editor");
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{
    tone: "positive" | "danger";
    text: string;
  } | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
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
      setDialogOpen(false);
      setFeedback({
        tone: "positive",
        text: `${data.email}`,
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

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-medium tracking-tight text-[var(--text-primary)] sm:text-[28px]">
            {t.adminUsers.pageTitle}
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            {t.adminUsers.pageDesc}
          </p>
        </div>

        <Button
          onClick={() => {
            setFeedback(null);
            setDialogOpen(true);
          }}
        >
          <Plus size={16} strokeWidth={1.5} aria-hidden="true" />
          <span>{t.adminUsers.addBtn}</span>
        </Button>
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

      <Card className="overflow-hidden">
        <div
          tabIndex={0}
          role="region"
          aria-label={t.adminUsers.pageTitle}
          className="data-table-wrapper"
        >
          <table className="data-table data-table-responsive">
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
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id}>
                  <th
                    scope="row"
                    data-label={t.adminUsers.tableCols.name}
                    className="font-medium text-[var(--text-primary)]"
                  >
                    {u.name}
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
                      {u.isActive ? t.adminUsers.active : t.adminUsers.inactive}
                    </Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Popup Dialog Form: Tambah Akun Baru */}
      <ModalDialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        title={t.adminUsers.modalTitle}
        description={t.adminUsers.modalDesc}
        size="md"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="org-select"
              className="block text-sm font-medium text-[var(--text-primary)]"
            >
              {t.adminUsers.orgLabel}
            </label>
            <select
              id="org-select"
              value={organizationId}
              onChange={(e) => setOrganizationId(e.target.value)}
              className="ui-select"
            >
              {initialOrganizations.map((org) => (
                <option key={org.id} value={org.id}>
                  {org.name}
                </option>
              ))}
            </select>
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
              <select
                id="user-role"
                value={role}
                onChange={(e) =>
                  setRole(e.target.value as "admin" | "editor" | "reviewer")
                }
                className="ui-select"
              >
                <option value="editor">{t.roles.editor}</option>
                <option value="reviewer">{t.roles.reviewer}</option>
                <option value="admin">{t.roles.admin}</option>
              </select>
            </div>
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
              <UserPlus size={15} strokeWidth={1.5} aria-hidden="true" />
              <span>{submitting ? t.common.saving : t.adminUsers.submitBtn}</span>
            </Button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
