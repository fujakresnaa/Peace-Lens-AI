"use client";

import { Eye, EyeOff } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { useI18n } from "@/components/layout/i18n-provider";
import { authClient } from "@/lib/auth-client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";

export function LoginForm() {
  const router = useRouter();
  const { t } = useI18n();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setSubmitting(true);

    try {
      const result = await authClient.signIn.email({
        email: email.trim(),
        password,
      });

      if (result.error) {
        setErrorMessage(result.error.message || t.login.errorInvalid);
        return;
      }

      router.push("/");
      router.refresh();
    } catch {
      setErrorMessage(t.login.errorGeneric);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Card className="w-full">
      <CardHeader className="space-y-1.5">
        <h2 className="text-xl font-medium tracking-tight text-[var(--text-primary)]">
          {t.login.formTitle}
        </h2>
        <p className="text-sm text-[var(--text-secondary)]">
          {t.login.formDesc}
        </p>
      </CardHeader>

      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          {errorMessage ? (
            <div
              role="alert"
              className="rounded-[8px] border border-[var(--danger)] bg-[var(--danger-tint)] px-3 py-2.5 text-sm text-[var(--danger)]"
            >
              {errorMessage}
            </div>
          ) : null}

          <div className="space-y-1.5">
            <label
              htmlFor="email"
              className="block text-sm font-medium text-[var(--text-primary)]"
            >
              {t.login.emailLabel}
            </label>
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="username"
              spellCheck={false}
              autoCapitalize="none"
              enterKeyHint="next"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={t.login.emailPlaceholder}
              className="ui-input"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="current-password"
                className="block text-sm font-medium text-[var(--text-primary)]"
              >
                {t.login.passwordLabel}
              </label>
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-pressed={showPassword}
                aria-label={showPassword ? t.common.close : t.common.yes}
                className="inline-flex min-h-8 items-center gap-1.5 rounded-[6px] px-2 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-raised)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                {showPassword ? (
                  <EyeOff size={14} strokeWidth={1.5} aria-hidden="true" />
                ) : (
                  <Eye size={14} strokeWidth={1.5} aria-hidden="true" />
                )}
              </button>
            </div>
            <input
              id="current-password"
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              placeholder={t.login.passwordPlaceholder}
              enterKeyHint="done"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="ui-input"
            />
          </div>

          <Button
            type="submit"
            size="lg"
            disabled={submitting}
            className="w-full"
          >
            {submitting ? t.login.submitLoading : t.login.submitIdle}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
