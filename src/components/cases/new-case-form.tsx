"use client";

import Link from "next/link";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { useI18n } from "@/components/layout/i18n-provider";
import { PrivacyNotice } from "@/components/layout/privacy-notice";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { SelectBox } from "@/components/ui/select-box";

export function NewCaseForm() {
  const router = useRouter();
  const { t } = useI18n();
  const [title, setTitle] = useState("");
  const [sourcePlatform, setSourcePlatform] = useState("instagram");
  const [rawText, setRawText] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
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

      router.push(`/kasus/${data.caseItem.id}`);
    } catch {
      setErrorMessage(t.common.networkError);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Link
          href="/"
          className="inline-flex min-h-8 items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          <ArrowLeft size={14} strokeWidth={1.5} aria-hidden="true" />
          <span>{t.newCase.backLink}</span>
        </Link>
        <div className="space-y-1">
          <h1 className="text-2xl font-medium tracking-tight text-[var(--text-primary)] sm:text-[28px]">
            {t.newCase.pageTitle}
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            {t.newCase.pageDesc}
          </p>
        </div>
      </div>

      <div className="grid items-start gap-6 xl:grid-cols-12">
        <Card className="xl:col-span-8">
          <CardHeader>
            <h2 className="text-lg font-medium text-[var(--text-primary)]">
              {t.newCase.cardTitle}
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              {t.newCase.cardDesc}
            </p>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-5">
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
                    htmlFor="case-title"
                    className="block text-sm font-medium text-[var(--text-primary)]"
                  >
                    {t.inbox.caseTitleLabel}
                  </label>
                  <input
                    id="case-title"
                    name="title"
                    type="text"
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
                    htmlFor="source-platform"
                    className="block text-sm font-medium text-[var(--text-primary)]"
                  >
                    {t.inbox.sourcePlatformLabel}
                  </label>
                  <SelectBox
                    id="source-platform"
                    name="sourcePlatform"
                    value={sourcePlatform}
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
                  htmlFor="raw-text"
                  className="block text-sm font-medium text-[var(--text-primary)]"
                >
                  {t.inbox.rawTextLabel}
                </label>
                <p id="raw-text-hint" className="text-xs text-[var(--text-muted)]">
                  {t.inbox.rawTextHelper}
                </p>
                <textarea
                  id="raw-text"
                  name="rawText"
                  rows={9}
                  required
                  minLength={10}
                  maxLength={8000}
                  aria-describedby="raw-text-hint"
                  value={rawText}
                  onChange={(e) => setRawText(e.target.value)}
                  placeholder={t.inbox.rawTextPlaceholder}
                  className="ui-textarea"
                />
              </div>

              <div className="flex flex-wrap items-center justify-end gap-3 border-t border-[var(--border-hairline)] pt-4">
                <Button type="submit" size="lg" disabled={submitting}>
                  <span>
                    {submitting
                      ? t.newCase.submittingBtn
                      : t.newCase.submitBtn}
                  </span>
                  <ArrowRight size={16} strokeWidth={1.5} aria-hidden="true" />
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        <aside className="space-y-4 xl:col-span-4">
          <PrivacyNotice />

          <Card>
            <CardHeader>
              <h2 className="text-sm font-medium text-[var(--text-primary)]">
                {t.login.eyebrow}
              </h2>
            </CardHeader>
            <CardContent className="space-y-3 text-xs leading-5 text-[var(--text-secondary)]">
              <div className="rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-page)] p-3">
                <p className="font-medium text-[var(--text-primary)]">
                  {t.workspace.step1}
                </p>
                <p className="mt-0.5">{t.workspace.tabAnalysis.desc}</p>
              </div>
              <div className="rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-page)] p-3">
                <p className="font-medium text-[var(--text-primary)]">
                  {t.workspace.step2}
                </p>
                <p className="mt-0.5">{t.workspace.tabDraft.desc}</p>
              </div>
              <div className="rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-page)] p-3">
                <p className="font-medium text-[var(--text-primary)]">
                  {t.workspace.step3} &amp; {t.workspace.step4}
                </p>
                <p className="mt-0.5">{t.workspace.tabCheck.desc}</p>
              </div>
            </CardContent>
          </Card>
        </aside>
      </div>
    </div>
  );
}
