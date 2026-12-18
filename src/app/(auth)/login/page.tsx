import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { LoginScreen } from "@/components/auth/login-screen";
import { I18nProvider } from "@/components/layout/i18n-provider";
import { LOCALE_COOKIE_NAME, normalizeLocale } from "@/lib/i18n";
import { getCurrentSession } from "@/lib/session";

export default async function LoginPage() {
  const session = await getCurrentSession();
  if (session) {
    redirect("/");
  }

  const cookieStore = await cookies();
  const initialLocale = normalizeLocale(cookieStore.get(LOCALE_COOKIE_NAME)?.value);

  return (
    <I18nProvider initialLocale={initialLocale}>
      <LoginScreen />
    </I18nProvider>
  );
}
