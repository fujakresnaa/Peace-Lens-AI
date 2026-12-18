"use client";

import { AlertTriangle, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";
import { useI18n } from "@/components/layout/i18n-provider";
import { Button } from "@/components/ui/button";

export default function AppRouteError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const { locale } = useI18n();

  useEffect(() => {
    console.error("[AppRouteError]", error);
  }, [error]);

  return (
    <div className="mx-auto max-w-xl py-12">
      <div className="rounded-[14px] border border-[var(--danger)]/40 bg-[var(--bg-card)] p-6 shadow-[var(--shadow-subtle)] space-y-4">
        <div className="flex items-start gap-3">
          <AlertTriangle
            size={20}
            strokeWidth={1.75}
            className="mt-0.5 shrink-0 text-[var(--danger)]"
            aria-hidden="true"
          />
          <div className="space-y-1">
            <h1 className="text-lg font-medium text-[var(--text-primary)]">
              {locale === "en"
                ? "Failed to load this page"
                : "Halaman gagal dimuat sementara"}
            </h1>
            <p className="text-sm leading-6 text-[var(--text-secondary)]">
              {locale === "en"
                ? "An unexpected error occurred while reading workspace or database configuration. Your existing data remains safe."
                : "Terjadi gangguan saat memuat data atau konfigurasi layanan. Data kasus Anda tetap aman."}
            </p>
            {error.digest ? (
              <p className="font-mono-ui text-xs text-[var(--text-muted)]">
                Digest: {error.digest}
              </p>
            ) : null}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <Button size="sm" onClick={() => reset()}>
            <RotateCcw size={14} strokeWidth={1.5} aria-hidden="true" />
            <span>{locale === "en" ? "Try again" : "Coba lagi"}</span>
          </Button>
          <Link
            href="/"
            className="inline-flex min-h-9 items-center rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-page)] px-3 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)]"
          >
            {locale === "en" ? "Back to Cases" : "Kembali ke Daftar Kasus"}
          </Link>
        </div>
      </div>
    </div>
  );
}
