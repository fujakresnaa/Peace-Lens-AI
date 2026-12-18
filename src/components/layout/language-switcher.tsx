"use client";

import { useI18n } from "@/components/layout/i18n-provider";
import type { Locale } from "@/lib/i18n";

function FlagIndonesiaIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      className="rounded-full shrink-0 border border-[var(--border-hairline)]"
      aria-hidden="true"
    >
      <clipPath id="flag-id-circle">
        <circle cx="12" cy="12" r="11" />
      </clipPath>
      <g clipPath="url(#flag-id-circle)">
        <rect x="1" y="1" width="22" height="11" fill="#CE1126" />
        <rect x="1" y="12" width="22" height="11" fill="#F8FAFC" />
      </g>
    </svg>
  );
}

function FlagEnglishIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      className="rounded-full shrink-0 border border-[var(--border-hairline)]"
      aria-hidden="true"
    >
      <clipPath id="flag-en-circle">
        <circle cx="12" cy="12" r="11" />
      </clipPath>
      <g clipPath="url(#flag-en-circle)">
        <rect x="1" y="1" width="22" height="22" fill="#012169" />
        <path d="M1 1 L23 23 M23 1 L1 23" stroke="#FFFFFF" strokeWidth="4" />
        <path d="M1 1 L23 23 M23 1 L1 23" stroke="#C8102E" strokeWidth="2" />
        <path d="M12 1 V23 M1 12 H23" stroke="#FFFFFF" strokeWidth="6" />
        <path d="M12 1 V23 M1 12 H23" stroke="#C8102E" strokeWidth="3.5" />
      </g>
    </svg>
  );
}

export function LanguageSwitcher() {
  const { locale, setLocale, t } = useI18n();

  const items: Array<{ code: Locale; label: string; icon: React.ReactNode }> = [
    {
      code: "id",
      label: "Bahasa Indonesia",
      icon: <FlagIndonesiaIcon />,
    },
    {
      code: "en",
      label: "English",
      icon: <FlagEnglishIcon />,
    },
  ];

  return (
    <div
      className="inline-flex h-9 items-center gap-1 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-0.5"
      role="group"
      aria-label={t.common.switchLanguageAria}
    >
      {items.map((item) => {
        const active = locale === item.code;
        return (
          <button
            key={item.code}
            type="button"
            onClick={() => setLocale(item.code)}
            aria-label={item.label}
            aria-pressed={active}
            title={item.label}
            className={`inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-[6px] transition-[background-color,box-shadow,opacity] duration-150 ease-[var(--ease-ui)] ${
              active
                ? "bg-[var(--bg-raised)] ring-1 ring-[var(--accent)] opacity-100"
                : "opacity-65 hover:bg-[var(--bg-subtle)] hover:opacity-100"
            }`}
          >
            {item.icon}
          </button>
        );
      })}
    </div>
  );
}
