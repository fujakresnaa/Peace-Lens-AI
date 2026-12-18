"use client";

import { ShieldAlert } from "lucide-react";
import { useI18n } from "@/components/layout/i18n-provider";

export function PrivacyNotice({
  removedCount,
  categories,
}: {
  removedCount?: number;
  categories?: string[];
}) {
  const { t } = useI18n();

  return (
    <div
      role="note"
      className="flex items-start gap-3 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-raised)] px-4 py-3 text-xs leading-5 text-[var(--text-secondary)]"
    >
      <ShieldAlert
        size={16}
        strokeWidth={1.5}
        className="mt-0.5 shrink-0 text-[var(--warning)]"
        aria-hidden="true"
      />
      <div className="space-y-1">
        <p className="font-medium text-[var(--text-primary)]">
          {t.privacy.title}
        </p>
        <p>{t.privacy.freeTierWarning}</p>
        {typeof removedCount === "number" && removedCount > 0 ? (
          <p className="font-mono-ui text-[var(--positive)]">
            {t.privacy.redactedPrefix} {removedCount} ({categories?.join(", ")}) — {t.privacy.redactedSuffix}
          </p>
        ) : null}
      </div>
    </div>
  );
}
