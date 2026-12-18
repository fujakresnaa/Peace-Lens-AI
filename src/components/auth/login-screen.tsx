"use client";

import { Scale } from "lucide-react";
import { LoginForm } from "@/components/auth/login-form";
import { useI18n } from "@/components/layout/i18n-provider";
import { LanguageSwitcher } from "@/components/layout/language-switcher";
import { ThemeToggle } from "@/components/layout/theme-toggle";

export function LoginScreen() {
  const { t } = useI18n();

  return (
    <div className="grid min-h-screen w-full lg:grid-cols-12">
      <section className="flex flex-col justify-between border-b border-[var(--border-hairline)] bg-[var(--bg-deepest)] p-6 sm:p-10 lg:col-span-7 lg:border-r lg:border-b-0 lg:p-12 xl:p-16">
        <div className="space-y-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center gap-2.5 text-base font-semibold tracking-tight text-[var(--text-primary)]">
              <span className="flex h-9 w-9 items-center justify-center rounded-[8px] bg-[var(--accent)] text-[var(--accent-fg)]">
                <Scale size={18} strokeWidth={1.5} aria-hidden="true" />
              </span>
              <div className="leading-tight">
                <span>Peace Lens AI</span>
                <p className="text-xs font-normal text-[var(--text-muted)]">
                  {t.login.eyebrow}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 lg:hidden">
              <LanguageSwitcher />
              <ThemeToggle />
            </div>
          </div>

          <div className="max-w-2xl space-y-3">
            <h1 className="text-2xl font-medium tracking-tight text-[var(--text-primary)] sm:text-3xl lg:text-4xl lg:leading-[1.15]">
              {t.login.title}
            </h1>
            <p className="text-sm leading-6 text-[var(--text-secondary)] sm:text-base">
              {t.login.subtitle}
            </p>
          </div>

          <ol className="grid gap-3 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3">
            {t.login.highlights.map((item, idx) => (
              <li
                key={item.title}
                className="rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-page)] p-4"
              >
                <span className="font-mono-ui text-xs font-medium text-[var(--accent)]">
                  0{idx + 1}
                </span>
                <h2 className="mt-1 text-sm font-medium text-[var(--text-primary)]">
                  {item.title}
                </h2>
                <p className="mt-1 text-xs leading-5 text-[var(--text-secondary)]">
                  {item.desc}
                </p>
              </li>
            ))}
          </ol>
        </div>

        <p className="mt-8 text-xs text-[var(--text-muted)]">
          Bersinergi · Pelita Cirebon · Suara Warga · Setara Pantura · Ruang Damai · Sahabat Inklusi
        </p>
      </section>

      <section className="flex flex-col justify-between bg-[var(--bg-page)] p-6 sm:p-10 lg:col-span-5 lg:p-12">
        <div className="hidden items-center justify-end gap-2 lg:flex">
          <LanguageSwitcher />
          <ThemeToggle />
        </div>

        <main
          id="main-content"
          className="mx-auto flex w-full max-w-[440px] flex-1 items-center py-6"
        >
          <LoginForm />
        </main>

        <p className="text-center text-xs text-[var(--text-muted)] lg:text-left">
          {t.login.footerHelp}
        </p>
      </section>
    </div>
  );
}
