import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/layout/app-shell";
import { I18nProvider } from "@/components/layout/i18n-provider";
import { LOCALE_COOKIE_NAME, normalizeLocale } from "@/lib/i18n";
import { getCurrentSession } from "@/lib/session";
import { SIDEBAR_COOKIE_NAME } from "@/lib/utils";

export default async function AuthenticatedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getCurrentSession();
  if (!session) {
    redirect("/login");
  }

  const cookieStore = await cookies();
  const initialLocale = normalizeLocale(cookieStore.get(LOCALE_COOKIE_NAME)?.value);
  const initialSidebarCollapsed =
    cookieStore.get(SIDEBAR_COOKIE_NAME)?.value === "collapsed";

  return (
    <I18nProvider initialLocale={initialLocale}>
      <AppShell
        initialSidebarCollapsed={initialSidebarCollapsed}
        user={{
          name: session.name,
          email: session.email,
          role: session.role,
          organizationName: session.organizationName,
        }}
      >
        {children}
      </AppShell>
    </I18nProvider>
  );
}
