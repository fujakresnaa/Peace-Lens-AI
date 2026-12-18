"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Building2,
  Eye,
  EyeOff,
  KeyRound,
  Save,
  ShieldCheck,
  UserCheck,
  Users,
} from "lucide-react";
import { useState, type FormEvent } from "react";
import type { ManagedUserRow } from "@/lib/user-service";
import { formatWibDate } from "@/lib/utils";
import { useI18n } from "@/components/layout/i18n-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";

interface ProfilePanelProps {
  initialProfile: ManagedUserRow;
}

export function ProfilePanel({ initialProfile }: ProfilePanelProps) {
  const router = useRouter();
  const { locale, t } = useI18n();
  const [profile, setProfile] = useState<ManagedUserRow>(initialProfile);

  const [name, setName] = useState(initialProfile.name);
  const [email, setEmail] = useState(initialProfile.email);
  const [savingInfo, setSavingInfo] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showCurrentPass, setShowCurrentPass] = useState(false);
  const [showNewPass, setShowNewPass] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);

  const [feedback, setFeedback] = useState<{
    tone: "positive" | "danger";
    text: string;
  } | null>(null);

  async function handleSaveInfo(event: FormEvent) {
    event.preventDefault();
    setFeedback(null);
    setSavingInfo(true);
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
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
      if (payload.profile) {
        setProfile(payload.profile);
        setName(payload.profile.name);
        setEmail(payload.profile.email);
      }
      setFeedback({
        tone: "positive",
        text:
          locale === "en"
            ? "Your profile details were updated."
            : "Informasi profil Anda berhasil diperbarui.",
      });
      router.refresh();
    } catch {
      setFeedback({ tone: "danger", text: t.common.networkError });
    } finally {
      setSavingInfo(false);
    }
  }

  async function handleSavePassword(event: FormEvent) {
    event.preventDefault();
    setFeedback(null);

    if (newPassword.trim().length < 8) {
      setFeedback({
        tone: "danger",
        text:
          locale === "en"
            ? "New password must be at least 8 characters."
            : "Kata sandi baru minimal 8 karakter.",
      });
      return;
    }

    if (newPassword !== confirmPassword) {
      setFeedback({
        tone: "danger",
        text:
          locale === "en"
            ? "Password confirmation does not match."
            : "Konfirmasi kata sandi baru tidak cocok.",
      });
      return;
    }

    setSavingPassword(true);
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentPassword,
          newPassword: newPassword.trim(),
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
      if (payload.profile) {
        setProfile(payload.profile);
      }
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setFeedback({
        tone: "positive",
        text:
          locale === "en"
            ? "Password updated successfully."
            : "Kata sandi akun berhasil diperbarui.",
      });
    } catch {
      setFeedback({ tone: "danger", text: t.common.networkError });
    } finally {
      setSavingPassword(false);
    }
  }

  const initials = profile.name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("") || "PL";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-medium tracking-tight text-[var(--text-primary)] sm:text-[28px]">
            {locale === "en" ? "My Profile & Account Security" : "Profil Saya & Keamanan Akun"}
          </h1>
          <p className="max-w-2xl text-sm text-[var(--text-secondary)]">
            {locale === "en"
              ? "Manage your personal display name, sign-in email, and password."
              : "Perbarui nama tampilan, email masuk, serta kata sandi akun Anda secara mandiri."}
          </p>
        </div>

        {profile.role === "admin" ? (
          <Link
            href="/admin/pengguna"
            className="inline-flex min-h-10 items-center gap-2 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3.5 text-sm font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)]"
          >
            <Users size={15} strokeWidth={1.5} aria-hidden="true" />
            <span>{t.nav.adminUsers}</span>
          </Link>
        ) : null}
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

      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-4">
          <CardHeader>
            <div className="flex items-center gap-3.5">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-page)] font-mono-ui text-base font-semibold text-[var(--text-primary)]">
                {initials}
              </span>
              <div className="min-w-0">
                <h2 className="truncate text-base font-medium text-[var(--text-primary)]">
                  {profile.name}
                </h2>
                <p className="truncate font-mono-ui text-xs text-[var(--text-muted)]">
                  {profile.email}
                </p>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-3 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-page)] p-3.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[var(--text-muted)]">
                  <Building2 size={14} strokeWidth={1.5} aria-hidden="true" />
                  <span>{locale === "en" ? "Organization" : "Lembaga LSM"}</span>
                </span>
                <span className="font-medium text-[var(--text-primary)]">
                  {profile.organizationName}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[var(--text-muted)]">
                  <ShieldCheck size={14} strokeWidth={1.5} aria-hidden="true" />
                  <span>{locale === "en" ? "Access Role" : "Peran Akses"}</span>
                </span>
                <Badge tone={profile.role === "admin" ? "accent" : "neutral"}>
                  {t.roles[profile.role]}
                </Badge>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[var(--text-muted)]">
                  <UserCheck size={14} strokeWidth={1.5} aria-hidden="true" />
                  <span>Status</span>
                </span>
                <Badge tone={profile.isActive ? "positive" : "danger"}>
                  {profile.isActive ? t.adminUsers.active : t.adminUsers.inactive}
                </Badge>
              </div>
              <div className="border-t border-[var(--border-hairline)] pt-2.5 text-[11px] text-[var(--text-muted)]">
                <div className="flex justify-between gap-2">
                  <span>{locale === "en" ? "Joined" : "Terdaftar"}</span>
                  <span>
                    {formatWibDate(profile.createdAt, locale, {
                      includeTime: true,
                    })}
                  </span>
                </div>
                <div className="mt-1 flex justify-between gap-2">
                  <span>{locale === "en" ? "Last updated" : "Diperbarui"}</span>
                  <span>
                    {formatWibDate(profile.updatedAt, locale, {
                      includeTime: true,
                    })}
                  </span>
                </div>
              </div>
            </div>

            <p className="text-xs leading-relaxed text-[var(--text-muted)]">
              {locale === "en"
                ? "NGO membership and role assignments (Admin, Editor, Reviewer) are managed centrally by Bersinergi Admins via Manage Users."
                : "Keanggotaan LSM dan hak akses peran (Admin, Editor, Reviewer) dikelola terpusat oleh Admin Bersinergi di menu Kelola Pengguna."}
            </p>
          </CardContent>
        </Card>

        <div className="space-y-6 lg:col-span-8">
          <Card>
            <CardHeader>
              <h2 className="text-base font-medium text-[var(--text-primary)]">
                {locale === "en" ? "Basic Profile Information" : "Informasi Dasar Profil"}
              </h2>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSaveInfo} className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="profile-name"
                      className="block text-sm font-medium text-[var(--text-primary)]"
                    >
                      {t.adminUsers.nameLabel}
                    </label>
                    <input
                      id="profile-name"
                      type="text"
                      required
                      minLength={2}
                      maxLength={120}
                      autoComplete="name"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="ui-input"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label
                      htmlFor="profile-email"
                      className="block text-sm font-medium text-[var(--text-primary)]"
                    >
                      {t.adminUsers.emailLabel}
                    </label>
                    <input
                      id="profile-email"
                      type="email"
                      required
                      autoComplete="email"
                      autoCapitalize="none"
                      spellCheck={false}
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="ui-input"
                    />
                  </div>
                </div>

                <div className="flex justify-end border-t border-[var(--border-hairline)] pt-4">
                  <Button type="submit" disabled={savingInfo}>
                    <Save size={15} strokeWidth={1.5} aria-hidden="true" />
                    <span>
                      {savingInfo
                        ? t.common.saving
                        : locale === "en"
                          ? "Save profile"
                          : "Simpan profil"}
                    </span>
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <h2 className="text-base font-medium text-[var(--text-primary)]">
                {locale === "en" ? "Change Password" : "Ubah Kata Sandi"}
              </h2>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSavePassword} className="space-y-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="profile-current-password"
                    className="block text-sm font-medium text-[var(--text-primary)]"
                  >
                    {locale === "en"
                      ? "Current password"
                      : "Kata sandi saat ini"}
                  </label>
                  <div className="relative">
                    <input
                      id="profile-current-password"
                      type={showCurrentPass ? "text" : "password"}
                      required
                      autoComplete="current-password"
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      className="ui-input pr-11"
                    />
                    <button
                      type="button"
                      aria-pressed={showCurrentPass}
                      aria-label={
                        showCurrentPass
                          ? locale === "en"
                            ? "Hide password"
                            : "Sembunyikan sandi"
                          : locale === "en"
                            ? "Show password"
                            : "Tampilkan sandi"
                      }
                      onClick={() => setShowCurrentPass((v) => !v)}
                      className="absolute right-2 top-1/2 -translate-y-1/2 inline-flex h-8 w-8 items-center justify-center rounded-[6px] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      {showCurrentPass ? (
                        <EyeOff size={15} strokeWidth={1.5} aria-hidden="true" />
                      ) : (
                        <Eye size={15} strokeWidth={1.5} aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="profile-new-password"
                      className="block text-sm font-medium text-[var(--text-primary)]"
                    >
                      {locale === "en" ? "New password" : "Kata sandi baru"}
                    </label>
                    <div className="relative">
                      <input
                        id="profile-new-password"
                        type={showNewPass ? "text" : "password"}
                        required
                        minLength={8}
                        maxLength={128}
                        autoComplete="new-password"
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        className="ui-input pr-11"
                      />
                      <button
                        type="button"
                        aria-pressed={showNewPass}
                        aria-label={
                          showNewPass
                            ? locale === "en"
                              ? "Hide new password"
                              : "Sembunyikan sandi baru"
                            : locale === "en"
                              ? "Show new password"
                              : "Tampilkan sandi baru"
                        }
                        onClick={() => setShowNewPass((v) => !v)}
                        className="absolute right-2 top-1/2 -translate-y-1/2 inline-flex h-8 w-8 items-center justify-center rounded-[6px] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                      >
                        {showNewPass ? (
                          <EyeOff size={15} strokeWidth={1.5} aria-hidden="true" />
                        ) : (
                          <Eye size={15} strokeWidth={1.5} aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <label
                      htmlFor="profile-confirm-password"
                      className="block text-sm font-medium text-[var(--text-primary)]"
                    >
                      {locale === "en"
                        ? "Confirm new password"
                        : "Ulangi kata sandi baru"}
                    </label>
                    <input
                      id="profile-confirm-password"
                      type={showNewPass ? "text" : "password"}
                      required
                      minLength={8}
                      maxLength={128}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      className="ui-input"
                    />
                  </div>
                </div>

                <div className="flex justify-end border-t border-[var(--border-hairline)] pt-4">
                  <Button type="submit" variant="secondary" disabled={savingPassword}>
                    <KeyRound size={15} strokeWidth={1.5} aria-hidden="true" />
                    <span>
                      {savingPassword
                        ? t.common.saving
                        : locale === "en"
                          ? "Update password"
                          : "Perbarui kata sandi"}
                    </span>
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
