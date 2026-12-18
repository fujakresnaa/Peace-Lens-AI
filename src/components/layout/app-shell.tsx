"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3,
  BookOpen,
  ChevronDown,
  Cpu,
  FileText,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  PenTool,
  Scale,
  User,
  Users,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { authClient } from "@/lib/auth-client";
import type { AppRole } from "@/lib/session";
import { cn, SIDEBAR_COOKIE_NAME } from "@/lib/utils";
import { useI18n } from "./i18n-provider";
import { LanguageSwitcher } from "./language-switcher";
import { ThemeToggle } from "./theme-toggle";

interface AppShellProps {
  initialSidebarCollapsed?: boolean;
  user: {
    name: string;
    email: string;
    role: AppRole;
    organizationName: string;
  };
  children: React.ReactNode;
}

type NavGroupKey = "main" | "admin";

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "PL";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function AppShell({
  initialSidebarCollapsed = false,
  user,
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { t } = useI18n();
  const [signingOut, setSigningOut] = useState(false);
  const [mobileMenuPath, setMobileMenuPath] = useState<string | null>(null);
  const mobileMenuOpen = mobileMenuPath === pathname;
  const setMobileMenuOpen = (next: boolean | ((prev: boolean) => boolean)) => {
    setMobileMenuPath((prevPath) => {
      const currentlyOpen = prevPath === pathname;
      const targetOpen =
        typeof next === "function" ? next(currentlyOpen) : next;
      return targetOpen ? pathname : null;
    });
  };
  const [sidebarCollapsed, setSidebarCollapsed] = useState(
    initialSidebarCollapsed,
  );
  const [collapsedGroups, setCollapsedGroups] = useState<
    Record<NavGroupKey, boolean>
  >({
    main: false,
    admin: false,
  });
  const [railTooltip, setRailTooltip] = useState<{
    label: string;
    top: number;
  } | null>(null);

  const mobileTriggerRef = useRef<HTMLButtonElement>(null);
  const mobileCloseRef = useRef<HTMLButtonElement>(null);
  const wasMobileOpenRef = useRef(false);

  const pageTitles: Array<{ match: (path: string) => boolean; label: string }> =
    [
      { match: (p) => p === "/", label: t.nav.cases },
      { match: (p) => p.startsWith("/kasus/"), label: t.nav.cases },
      { match: (p) => p === "/pustaka", label: t.nav.pustaka },
      { match: (p) => p === "/gaya", label: t.nav.styleGuide },
      { match: (p) => p === "/mel", label: t.nav.mel },
      { match: (p) => p === "/profil", label: t.nav.profile },
      { match: (p) => p === "/admin/pengguna", label: t.nav.adminUsers },
      { match: (p) => p === "/admin/model", label: t.nav.adminModels },
    ];

  const workspaceNav = [
    { href: "/", label: t.nav.cases, icon: FileText },
    { href: "/pustaka", label: t.nav.pustaka, icon: BookOpen },
    { href: "/gaya", label: t.nav.styleGuide, icon: PenTool },
    { href: "/mel", label: t.nav.mel, icon: BarChart3 },
    { href: "/profil", label: t.nav.profile, icon: User },
  ];

  const adminNav =
    user.role === "admin"
      ? [
          { href: "/admin/pengguna", label: t.nav.adminUsers, icon: Users },
          { href: "/admin/model", label: t.nav.adminModels, icon: Cpu },
        ]
      : [];

  const currentSectionLabel =
    pageTitles.find((item) => item.match(pathname))?.label ?? t.nav.cases;
  const roleLabel = t.roles[user.role];
  const userInitials = getInitials(user.name);

  function toggleDesktopSidebar() {
    setRailTooltip(null);
    setSidebarCollapsed((prev) => {
      const next = !prev;
      document.cookie = `${SIDEBAR_COOKIE_NAME}=${next ? "collapsed" : "expanded"}; path=/; max-age=31536000; samesite=lax`;
      return next;
    });
  }

  function toggleNavGroup(key: NavGroupKey) {
    setCollapsedGroups((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  function showRailTooltip(label: string, el: HTMLElement) {
    const rect = el.getBoundingClientRect();
    setRailTooltip({ label, top: rect.top + rect.height / 2 });
  }

  // Kunci scroll latar belakang + kelola fokus drawer mobile
  useEffect(() => {
    if (!mobileMenuOpen) {
      if (wasMobileOpenRef.current) {
        wasMobileOpenRef.current = false;
        mobileTriggerRef.current?.focus();
      }
      return;
    }

    wasMobileOpenRef.current = true;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    mobileCloseRef.current?.focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMobileMenuPath(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [mobileMenuOpen]);

  async function handleSignOut() {
    setSigningOut(true);
    try {
      await authClient.signOut();
      router.push("/login");
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  }

  function isNavActive(href: string) {
    if (href === "/") {
      return pathname === "/" || pathname.startsWith("/kasus/");
    }
    return pathname === href;
  }

  function renderNavGroup(
    groupKey: NavGroupKey,
    heading: string,
    items: Array<{ href: string; label: string; icon: typeof FileText }>,
    options: { collapsedRail?: boolean; touchComfortable?: boolean } = {},
  ) {
    const isRail = Boolean(options.collapsedRail);
    const isGroupCollapsed = !isRail && collapsedGroups[groupKey];

    return (
      <div className={groupKey !== "main" ? (isRail ? "pt-2" : "pt-6") : ""}>
        {isRail ? (
          groupKey !== "main" ? (
            <div
              className="mx-2 mb-3 border-t border-[var(--border-hairline)]"
              aria-hidden="true"
            />
          ) : null
        ) : (
          <button
            type="button"
            aria-expanded={!isGroupCollapsed}
            onClick={() => toggleNavGroup(groupKey)}
            className="mb-2 flex w-full items-center justify-between gap-2 rounded-[6px] px-2.5 py-1 text-left text-xs font-medium text-[var(--text-muted)] transition-[color] duration-150 ease-[var(--ease-ui)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <span className="truncate">{heading}</span>
            <ChevronDown
              size={14}
              strokeWidth={1.5}
              aria-hidden="true"
              className={cn(
                "shrink-0 transition-transform duration-150 ease-[var(--ease-ui)]",
                isGroupCollapsed ? "-rotate-90" : "rotate-0",
              )}
            />
          </button>
        )}

        {!isGroupCollapsed ? (
          <div className={isRail ? "flex flex-col items-center gap-1" : "space-y-1"}>
            {items.map((item) => {
              const Icon = item.icon;
              const active = isNavActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => {
                    setMobileMenuPath(null);
                    setRailTooltip(null);
                  }}
                  onMouseEnter={
                    isRail
                      ? (e) => showRailTooltip(item.label, e.currentTarget)
                      : undefined
                  }
                  onMouseLeave={isRail ? () => setRailTooltip(null) : undefined}
                  onFocus={
                    isRail
                      ? (e) => showRailTooltip(item.label, e.currentTarget)
                      : undefined
                  }
                  onBlur={isRail ? () => setRailTooltip(null) : undefined}
                  aria-current={active ? "page" : undefined}
                  aria-label={isRail ? item.label : undefined}
                  className={cn(
                    "relative flex items-center rounded-[8px] font-medium transition-[color,background-color,border-color] duration-150 ease-[var(--ease-ui)]",
                    isRail
                      ? "h-9 w-9 justify-center"
                      : options.touchComfortable
                        ? "min-h-11 gap-2.5 px-2.5 text-sm"
                        : "h-9 gap-2.5 px-2.5 text-sm",
                    active
                      ? "border border-[var(--border-hairline)] bg-[var(--bg-raised)] text-[var(--text-primary)] shadow-[var(--shadow-subtle)]"
                      : "border border-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-page)] hover:text-[var(--text-primary)]",
                  )}
                >
                  {active && !isRail ? (
                    <span
                      aria-hidden="true"
                      className="absolute left-0 h-4 w-0.5 rounded-r-full bg-[var(--accent)]"
                    />
                  ) : null}
                  <span className="flex w-5 shrink-0 items-center justify-center">
                    <Icon
                      size={16}
                      strokeWidth={1.5}
                      className={
                        active
                          ? "text-[var(--accent)]"
                          : "text-[var(--text-muted)]"
                      }
                      aria-hidden="true"
                    />
                  </span>
                  {!isRail ? <span className="truncate">{item.label}</span> : null}
                </Link>
              );
            })}
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <div className="flex min-h-screen w-full flex-col overflow-x-clip bg-[var(--bg-page)] text-[var(--text-primary)] lg:flex-row">
      <a href="#main-content" className="skip-link">
        Lewati ke konten utama
      </a>

      {/* Sidebar Desktop Expandable & Collapsible (Full 256px ↔ Icon Rail 68px) */}
      <aside
        id="desktop-sidebar"
        aria-label={t.nav.mainMenu}
        className={cn(
          "hidden border-r border-[var(--border-hairline)] bg-[var(--bg-deepest)] lg:sticky lg:top-0 lg:flex lg:h-screen lg:shrink-0 lg:flex-col lg:justify-between",
          sidebarCollapsed ? "lg:w-[68px]" : "lg:w-64",
        )}
      >
        {/* Brand Header sejajar dengan Top Header (h-14) */}
        <div
          className={cn(
            "flex h-14 shrink-0 items-center border-b border-[var(--border-hairline)]",
            sidebarCollapsed ? "justify-center px-2" : "px-4",
          )}
        >
          <Link
            href="/"
            onMouseEnter={
              sidebarCollapsed
                ? (e) => showRailTooltip("Peace Lens AI", e.currentTarget)
                : undefined
            }
            onMouseLeave={
              sidebarCollapsed ? () => setRailTooltip(null) : undefined
            }
            aria-label={sidebarCollapsed ? "Peace Lens AI" : undefined}
            className={cn(
              "flex min-w-0 items-center text-[15px] font-semibold tracking-tight text-[var(--text-primary)]",
              sidebarCollapsed ? "justify-center" : "gap-2.5",
            )}
          >
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[7px] bg-[var(--accent)] text-[var(--accent-fg)]">
              <Scale size={15} strokeWidth={1.5} aria-hidden="true" />
            </span>
            {!sidebarCollapsed ? (
              <span className="truncate">Peace Lens AI</span>
            ) : null}
          </Link>
        </div>

        {/* Menu Navigasi */}
        <div
          onScroll={
            sidebarCollapsed ? () => setRailTooltip(null) : undefined
          }
          className={cn(
            "flex-1 overflow-y-auto py-4",
            sidebarCollapsed ? "px-3" : "px-3",
          )}
        >
          <nav aria-label={t.nav.mainMenu} className="w-full">
            {renderNavGroup("main", t.nav.mainMenu, workspaceNav, {
              collapsedRail: sidebarCollapsed,
            })}
            {adminNav.length > 0
              ? renderNavGroup("admin", t.nav.adminSection, adminNav, {
                  collapsedRail: sidebarCollapsed,
                })
              : null}
          </nav>
        </div>

        {/* Footer Identitas & Keluar */}
        <div
          className={cn(
            "shrink-0 border-t border-[var(--border-hairline)]",
            sidebarCollapsed
              ? "flex flex-col items-center gap-2 p-3"
              : "p-3",
          )}
        >
          {sidebarCollapsed ? (
            <>
              <Link
                href="/profil"
                onMouseEnter={(e) =>
                  showRailTooltip(
                    `${t.nav.profile} · ${user.name}`,
                    e.currentTarget,
                  )
                }
                onMouseLeave={() => setRailTooltip(null)}
                onFocus={(e) =>
                  showRailTooltip(
                    `${t.nav.profile} · ${user.name}`,
                    e.currentTarget,
                  )
                }
                onBlur={() => setRailTooltip(null)}
                aria-label={`${t.nav.profile} — ${user.name}`}
                className="flex h-9 w-9 items-center justify-center rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-page)] font-mono-ui text-xs font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)]"
              >
                {userInitials}
              </Link>
              <button
                type="button"
                onClick={handleSignOut}
                disabled={signingOut}
                onMouseEnter={(e) =>
                  showRailTooltip(
                    signingOut ? t.common.signingOut : t.common.logout,
                    e.currentTarget,
                  )
                }
                onMouseLeave={() => setRailTooltip(null)}
                aria-label={signingOut ? t.common.signingOut : t.common.logout}
                className="flex h-9 w-9 items-center justify-center rounded-[8px] text-[var(--text-muted)] transition-[color,background-color] duration-150 ease-[var(--ease-ui)] hover:bg-[var(--bg-page)] hover:text-[var(--text-primary)] cursor-pointer disabled:opacity-50"
              >
                <LogOut size={16} strokeWidth={1.5} aria-hidden="true" />
              </button>
            </>
          ) : (
            <div className="flex items-center justify-between gap-2 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-page)] px-2.5 py-2">
              <Link
                href="/profil"
                title={t.nav.profile}
                className="flex min-w-0 flex-1 items-center gap-2.5 rounded-[7px] hover:opacity-85"
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[7px] border border-[var(--border-hairline)] bg-[var(--bg-card)] font-mono-ui text-xs font-medium text-[var(--text-primary)]">
                  {userInitials}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-xs font-medium text-[var(--text-primary)]">
                    {user.name}
                  </p>
                  <p className="truncate text-[11px] text-[var(--text-muted)]">
                    {roleLabel} · {user.organizationName}
                  </p>
                </div>
              </Link>
              <button
                type="button"
                onClick={handleSignOut}
                disabled={signingOut}
                title={signingOut ? t.common.signingOut : t.common.logout}
                aria-label={signingOut ? t.common.signingOut : t.common.logout}
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[7px] text-[var(--text-muted)] transition-[color,background-color] duration-150 ease-[var(--ease-ui)] hover:bg-[var(--bg-raised)] hover:text-[var(--danger)] cursor-pointer disabled:opacity-50"
              >
                <LogOut size={15} strokeWidth={1.5} aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Floating Tooltip Popover untuk Sidebar Rail Ringkas (Desktop) */}
      {sidebarCollapsed && railTooltip ? (
        <div
          role="tooltip"
          style={{ top: railTooltip.top }}
          className="pointer-events-none fixed left-[76px] z-40 hidden -translate-y-1/2 rounded-[7px] border border-[var(--border-hairline)] bg-[var(--bg-card)] px-2.5 py-1.5 text-xs font-medium whitespace-nowrap text-[var(--text-primary)] shadow-md lg:block"
        >
          {railTooltip.label}
        </div>
      ) : null}

      {/* Kolom Utama Full-Width */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Utility Header */}
        <header className="sticky top-0 z-30 border-b border-[var(--border-hairline)] bg-[var(--bg-deepest)]/95 backdrop-blur-sm">
          <div className="flex h-14 w-full items-center justify-between gap-2 px-3 sm:px-6 lg:px-8">
            <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
              {/* Tombol Buka Drawer Navigasi (Mobile & Tablet < 1024px) */}
              <button
                ref={mobileTriggerRef}
                type="button"
                aria-expanded={mobileMenuOpen}
                aria-controls="mobile-nav-drawer"
                aria-label={
                  mobileMenuOpen ? t.common.closeNavAria : t.common.openNavAria
                }
                onClick={() => setMobileMenuOpen((v) => !v)}
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-primary)] hover:border-[var(--border-strong)] lg:hidden cursor-pointer"
              >
                {mobileMenuOpen ? (
                  <X size={18} strokeWidth={1.5} aria-hidden="true" />
                ) : (
                  <Menu size={18} strokeWidth={1.5} aria-hidden="true" />
                )}
              </button>

              {/* Tombol Expand / Collapse Sidebar (Desktop >= 1024px) */}
              <button
                type="button"
                aria-expanded={!sidebarCollapsed}
                aria-controls="desktop-sidebar"
                aria-label={
                  sidebarCollapsed
                    ? t.common.expandSidebarAria
                    : t.common.collapseSidebarAria
                }
                title={
                  sidebarCollapsed
                    ? t.common.expandSidebarAria
                    : t.common.collapseSidebarAria
                }
                onClick={toggleDesktopSidebar}
                className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-secondary)] transition-[color,border-color] duration-150 ease-[var(--ease-ui)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] lg:inline-flex cursor-pointer"
              >
                {sidebarCollapsed ? (
                  <PanelLeftOpen size={15} strokeWidth={1.5} aria-hidden="true" />
                ) : (
                  <PanelLeftClose size={15} strokeWidth={1.5} aria-hidden="true" />
                )}
              </button>

              {/* Identitas & Halaman Aktif di Mobile/Tablet */}
              <div className="flex min-w-0 items-center gap-2 lg:hidden">
                <Link
                  href="/"
                  aria-label="Peace Lens AI"
                  className="inline-flex shrink-0 items-center gap-2 text-sm font-semibold text-[var(--text-primary)]"
                >
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[7px] bg-[var(--accent)] text-[var(--accent-fg)]">
                    <Scale size={14} strokeWidth={1.5} aria-hidden="true" />
                  </span>
                  <span className="hidden sm:inline">Peace Lens AI</span>
                </Link>
                <span
                  className="text-xs text-[var(--text-muted)]"
                  aria-hidden="true"
                >
                  /
                </span>
                <span className="truncate text-sm font-medium text-[var(--text-primary)]">
                  {currentSectionLabel}
                </span>
              </div>

              {/* Breadcrumb Desktop */}
              <div className="hidden min-w-0 items-center gap-2.5 text-sm lg:flex">
                <span className="truncate font-medium text-[var(--text-primary)]">
                  {currentSectionLabel}
                </span>
                <span className="text-[var(--text-muted)]" aria-hidden="true">
                  /
                </span>
                <span className="truncate text-[var(--text-secondary)]">
                  {user.organizationName}
                </span>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              <LanguageSwitcher />
              <ThemeToggle />
            </div>
          </div>
        </header>

        <main
          id="main-content"
          tabIndex={-1}
          className="w-full min-w-0 flex-1 px-4 py-5 sm:px-6 sm:py-6 lg:px-8 lg:py-7"
        >
          {children}
        </main>

        <footer className="border-t border-[var(--border-hairline)] px-4 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] text-xs text-[var(--text-muted)] sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span>{t.common.footerNote}</span>
            <span className="font-mono-ui">{roleLabel}</span>
          </div>
        </footer>
      </div>

      {/* Slide-Over Mobile & Tablet Navigation Drawer */}
      {mobileMenuOpen ? (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label={t.common.menu}
        >
          <div
            className="fixed inset-0 bg-black/55 backdrop-blur-[2px]"
            aria-hidden="true"
            onClick={() => setMobileMenuOpen(false)}
          />

          <aside
            id="mobile-nav-drawer"
            className="relative z-10 flex h-[100dvh] w-[min(86vw,300px)] max-w-full flex-col justify-between border-r border-[var(--border-hairline)] bg-[var(--bg-deepest)] shadow-xl"
          >
            <div className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-[var(--border-hairline)] px-4">
              <Link
                href="/"
                onClick={() => setMobileMenuOpen(false)}
                className="flex min-w-0 items-center gap-2.5 text-[15px] font-semibold tracking-tight text-[var(--text-primary)]"
              >
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[7px] bg-[var(--accent)] text-[var(--accent-fg)]">
                  <Scale size={15} strokeWidth={1.5} aria-hidden="true" />
                </span>
                <span className="truncate">Peace Lens AI</span>
              </Link>

              <button
                ref={mobileCloseRef}
                type="button"
                aria-label={t.common.closeNavAria}
                onClick={() => setMobileMenuOpen(false)}
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-primary)] hover:border-[var(--border-strong)] cursor-pointer"
              >
                <X size={18} strokeWidth={1.5} aria-hidden="true" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-3 py-4">
              <nav aria-label={t.common.menu} className="w-full">
                {renderNavGroup("main", t.nav.mainMenu, workspaceNav, {
                  touchComfortable: true,
                })}
                {adminNav.length > 0
                  ? renderNavGroup("admin", t.nav.adminSection, adminNav, {
                      touchComfortable: true,
                    })
                  : null}
              </nav>
            </div>

            <div className="shrink-0 border-t border-[var(--border-hairline)] p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
              <div className="flex items-center justify-between gap-2 rounded-[10px] border border-[var(--border-hairline)] bg-[var(--bg-page)] px-3 py-2.5">
                <Link
                  href="/profil"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex min-w-0 flex-1 items-center gap-2.5"
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[7px] border border-[var(--border-hairline)] bg-[var(--bg-card)] font-mono-ui text-xs font-medium text-[var(--text-primary)]">
                    {userInitials}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-medium text-[var(--text-primary)]">
                      {user.name}
                    </p>
                    <p className="truncate text-[11px] text-[var(--text-muted)]">
                      {roleLabel} · {user.organizationName}
                    </p>
                  </div>
                </Link>
                <button
                  type="button"
                  onClick={handleSignOut}
                  disabled={signingOut}
                  title={signingOut ? t.common.signingOut : t.common.logout}
                  aria-label={signingOut ? t.common.signingOut : t.common.logout}
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:border-[var(--danger)] hover:text-[var(--danger)] cursor-pointer disabled:opacity-50"
                >
                  <LogOut size={16} strokeWidth={1.5} aria-hidden="true" />
                </button>
              </div>
            </div>
          </aside>
        </div>
      ) : null}
    </div>
  );
}
