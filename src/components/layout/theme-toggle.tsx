"use client";

import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";
import { useI18n } from "@/components/layout/i18n-provider";

const STORAGE_KEY = "color-scheme";

function getSystemPrefersDark(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

function getStoredScheme(): "light" | "dark" | null {
  if (typeof window === "undefined") return null;
  try {
    const val = localStorage.getItem(STORAGE_KEY);
    return val === "light" || val === "dark" ? val : null;
  } catch {
    return null;
  }
}

function applyMetaColorScheme(value: "light" | "dark" | null, effectiveDark?: boolean) {
  if (value) {
    document.documentElement.setAttribute("data-color-scheme", value);
  } else {
    document.documentElement.removeAttribute("data-color-scheme");
  }
  const effectiveScheme = value ?? (effectiveDark === undefined ? "light dark" : effectiveDark ? "dark" : "light");
  document.documentElement.style.colorScheme = effectiveScheme;
  const meta = document.querySelector('meta[name="color-scheme"]');
  if (meta) {
    meta.setAttribute("content", value ?? "light dark");
  }
}

export function ThemeToggle() {
  const { t } = useI18n();
  const [renderedDark, setRenderedDark] = useState(false);

  useEffect(() => {
    const syncState = () => {
      const stored = getStoredScheme();
      const dark = stored ? stored === "dark" : getSystemPrefersDark();
      setRenderedDark(dark);
      applyMetaColorScheme(stored, dark);
    };

    syncState();

    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onSystemChange = () => {
      if (!getStoredScheme()) {
        setRenderedDark(mq.matches);
        applyMetaColorScheme(null, mq.matches);
      }
    };
    const onStorageChange = (event: StorageEvent) => {
      if (event.key === STORAGE_KEY) {
        syncState();
      }
    };

    mq.addEventListener("change", onSystemChange);
    window.addEventListener("storage", onStorageChange);
    return () => {
      mq.removeEventListener("change", onSystemChange);
      window.removeEventListener("storage", onStorageChange);
    };
  }, []);

  function handleToggle() {
    const target: "light" | "dark" = renderedDark ? "light" : "dark";
    const systemDark = getSystemPrefersDark();
    const systemMatchesTarget =
      (target === "dark" && systemDark) || (target === "light" && !systemDark);

    try {
      if (systemMatchesTarget) {
        localStorage.removeItem(STORAGE_KEY);
      } else {
        localStorage.setItem(STORAGE_KEY, target);
      }
    } catch {
      // Abaikan jika penyimpanan lokal dibatasi browser
    }

    applyMetaColorScheme(systemMatchesTarget ? null : target, target === "dark");
    setRenderedDark(target === "dark");
  }

  return (
    <button
      type="button"
      onClick={handleToggle}
      className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-secondary)] transition-[color,background-color,border-color] duration-150 ease-[var(--ease-ui)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] cursor-pointer"
      aria-label={renderedDark ? t.common.themeLightAria : t.common.themeDarkAria}
      title={renderedDark ? t.common.themeLight : t.common.themeDark}
    >
      {renderedDark ? (
        <Sun size={16} strokeWidth={1.5} aria-hidden="true" />
      ) : (
        <Moon size={16} strokeWidth={1.5} aria-hidden="true" />
      )}
    </button>
  );
}
