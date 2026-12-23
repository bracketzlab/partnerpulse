"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  AtSign,
  BarChart3,
  Building2,
  ChevronRight,
  LayoutDashboard,
  LogOut,
  Menu,
  PenLine,
  Send,
  Settings,
  Sparkles,
  Upload,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { cn, initials } from "@/lib/utils";
import { postJson, errorMessage } from "@/lib/client-api";
import { roleLabel, type AppRole } from "@/lib/roles";

const NAV_SECTIONS = [
  {
    label: "Overview",
    items: [
      { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
      { href: "/analytics", label: "Analytics", icon: BarChart3 },
    ],
  },
  {
    label: "Prospecting",
    items: [
      { href: "/prospects", label: "Prospects", icon: Users },
      { href: "/import", label: "Import Data", icon: Upload },
      { href: "/ai-research", label: "AI Research", icon: Sparkles },
      { href: "/email-generator", label: "Email Generator", icon: PenLine },
    ],
  },
  {
    label: "Outreach",
    items: [
      { href: "/campaigns", label: "Campaigns", icon: Send },
      { href: "/email-accounts", label: "Email Accounts", icon: AtSign },
    ],
  },
  {
    label: "Workspace",
    items: [{ href: "/settings", label: "Settings", icon: Settings }],
  },
] as const;

const PAGE_TITLES: Record<string, string> = {
  "/dashboard": "Dashboard",
  "/prospects": "Prospects",
  "/import": "Import Data",
  "/ai-research": "AI Research",
  "/email-generator": "Email Generator",
  "/campaigns": "Campaigns",
  "/email-accounts": "Email Accounts",
  "/analytics": "Analytics",
  "/settings": "Settings",
};

function pageTitle(pathname: string): string {
  if (pathname.startsWith("/prospects/")) return "Prospect profile";
  if (pathname.startsWith("/campaigns/new")) return "New campaign";
  if (pathname.startsWith("/campaigns/")) return "Campaign";
  const exact = PAGE_TITLES[pathname];
  if (exact) return exact;
  const match = Object.entries(PAGE_TITLES)
    .filter(([href]) => pathname.startsWith(`${href}/`))
    .sort((a, b) => b[0].length - a[0].length)[0];
  return match?.[1] ?? "PartnerPulse";
}

export interface ShellUser {
  name: string;
  email: string;
  title: string;
  role: AppRole;
  organizationName: string;
}

export function AppShell({ user, children }: { user: ShellUser; children: React.ReactNode }) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  useEffect(() => {
    document.body.style.overflow = mobileOpen ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [mobileOpen]);

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await postJson("/api/auth/logout");
    } catch (error) {
      toast.error(errorMessage(error, "Could not sign out cleanly."));
    } finally {
      window.location.href = "/login";
    }
  }

  const sidebar = (
    <div className="relative flex h-full flex-col overflow-hidden bg-navy-950 text-white">
      {/* Layered aurora ambience */}
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <div className="absolute inset-0 grid-pattern-dark opacity-70" />
        <div className="animate-aurora absolute -left-24 -top-28 h-72 w-72 rounded-full bg-teal-500/25 blur-3xl" />
        <div className="absolute -right-24 top-1/3 h-64 w-64 rounded-full bg-sky-500/10 blur-3xl" />
        <div className="absolute -bottom-24 left-1/4 h-56 w-56 rounded-full bg-teal-400/10 blur-3xl" />
        <div className="absolute inset-0 bg-gradient-to-b from-navy-950/10 via-transparent to-black/40" />
      </div>

      <div className="relative flex min-h-0 flex-1 flex-col">
        {/* Brand */}
        <div className="flex items-center justify-between px-5 pb-5 pt-6">
          <Link
            href="/dashboard"
            className="group flex items-center gap-3"
            onClick={() => setMobileOpen(false)}
          >
            <span className="relative flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-teal-300 via-teal-400 to-teal-600 shadow-[0_10px_28px_-8px_rgba(17,184,156,0.75)] ring-1 ring-white/25 transition-transform duration-300 group-hover:scale-105">
              <span className="absolute inset-[1px] rounded-[14px] bg-gradient-to-b from-white/25 to-transparent" />
              <Activity className="relative h-5 w-5 text-navy-950" strokeWidth={2.6} />
            </span>
            <span className="leading-tight">
              <span className="block text-[15px] font-semibold tracking-[-0.01em] text-white">PartnerPulse</span>
              <span className="block text-[9.5px] font-semibold uppercase tracking-[0.22em] text-teal-300/80">
                by BracketzLab
              </span>
            </span>
          </Link>
          <button
            type="button"
            className="rounded-xl border border-white/10 bg-white/5 p-1.5 text-navy-200 transition hover:bg-white/10 hover:text-white lg:hidden"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Workspace switcher card */}
        <div className="mx-4 mb-5 flex items-center gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.04] px-3 py-2.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] backdrop-blur">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-white/15 to-white/[0.04] text-[11px] font-bold text-teal-200 ring-1 ring-white/10">
            {initials(user.organizationName) || <Building2 className="h-4 w-4" />}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[12.5px] font-semibold text-white">{user.organizationName}</p>
            <p className="truncate text-[9.5px] font-medium uppercase tracking-[0.16em] text-navy-300/70">
              {user.role === "SUPER_ADMIN"
                ? "Super admin workspace"
                : user.role === "ADMIN"
                  ? "Admin workspace"
                  : "Member workspace"}
            </p>
          </div>
          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-teal-400 shadow-[0_0_0_3px_rgba(52,211,181,0.16)]" />
        </div>

        {/* Grouped navigation */}
        <nav aria-label="Main navigation" className="min-h-0 flex-1 overflow-y-auto px-4 pb-5 scrollbar-dark">
          <div className="space-y-5">
            {NAV_SECTIONS.map((section) => (
              <div key={section.label}>
                <p className="mb-2 px-3 text-[9.5px] font-semibold uppercase tracking-[0.2em] text-navy-300/50">
                  {section.label}
                </p>
                <div className="space-y-1">
                  {section.items.map((item) => {
                    const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
                    const Icon = item.icon;
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        aria-current={active ? "page" : undefined}
                        className={cn(
                          "group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] font-medium transition-all duration-200",
                          active
                            ? "bg-gradient-to-r from-teal-400/[0.2] via-teal-400/[0.08] to-transparent text-white shadow-[inset_0_0_0_1px_rgba(110,231,207,0.16),0_8px_20px_-14px_rgba(17,184,156,0.8)]"
                            : "text-navy-200/70 hover:bg-white/[0.05] hover:text-white",
                        )}
                      >
                        {active ? (
                          <span className="absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full bg-teal-300 shadow-[0_0_14px_rgba(110,231,207,0.9)]" />
                        ) : null}
                        <Icon
                          className={cn(
                            "h-[17px] w-[17px] shrink-0 transition-colors duration-200",
                            active
                              ? "text-teal-300"
                              : "text-navy-300/55 group-hover:text-teal-300",
                          )}
                          strokeWidth={1.9}
                        />
                        <span className="truncate">{item.label}</span>
                        {active ? (
                          <span className="ml-auto flex items-center gap-1.5">
                            <span className="h-1 w-1 rounded-full bg-teal-300" />
                          </span>
                        ) : (
                          <ChevronRight className="ml-auto h-3.5 w-3.5 -translate-x-1 text-navy-300/0 transition-all duration-200 group-hover:translate-x-0 group-hover:text-navy-300/50" />
                        )}
                      </Link>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </nav>

        {/* User footer */}
        <div className="relative border-t border-white/[0.07] bg-black/15 px-4 py-4 backdrop-blur">
          <div className="flex items-center gap-3">
            <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-teal-400/30 to-teal-600/20 text-[11px] font-bold text-teal-100 ring-1 ring-teal-300/25">
              {initials(user.name)}
              <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-navy-950 bg-teal-400" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[12.5px] font-medium text-white">{user.name}</p>
              <p className="truncate text-[10.5px] text-navy-300/75">
                {user.title || roleLabel(user.role)}
              </p>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              disabled={loggingOut}
              title="Sign out"
              aria-label="Sign out"
              className="rounded-xl border border-white/[0.08] bg-white/[0.04] p-2 text-navy-300 transition hover:border-rose-400/30 hover:bg-rose-500/10 hover:text-rose-200 disabled:opacity-50"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-background">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[268px] shadow-sidebar lg:block">{sidebar}</aside>

      {mobileOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            className="absolute inset-0 bg-navy-950/60 backdrop-blur-sm animate-in fade-in-0"
            aria-label="Close navigation"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="absolute inset-y-0 left-0 w-[276px] shadow-elevated duration-200 animate-in slide-in-from-left-4">
            {sidebar}
          </aside>
        </div>
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col lg:pl-[268px]">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-slate-200/70 bg-white/80 px-5 backdrop-blur-xl supports-[backdrop-filter]:bg-white/70 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              className="rounded-xl border border-slate-200 bg-white p-2 text-slate-600 shadow-sm transition hover:bg-slate-50 hover:text-navy-900 lg:hidden"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation"
            >
              <Menu className="h-4 w-4" />
            </button>
            <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-2 text-[13px]">
              <span className="hidden items-center gap-1.5 text-slate-400 sm:inline-flex">
                <Activity className="h-3.5 w-3.5 text-teal-500" /> Workspace
              </span>
              <ChevronRight className="hidden h-3.5 w-3.5 shrink-0 text-slate-300 sm:block" />
              <span className="truncate font-medium text-navy-900">{pageTitle(pathname)}</span>
            </nav>
          </div>
          <div className="flex shrink-0 items-center gap-2.5">
            <span className="hidden items-center gap-1.5 rounded-full border border-slate-200/80 bg-white px-3 py-1.5 text-[11px] font-medium text-slate-600 shadow-sm md:inline-flex">
              <span className="h-1.5 w-1.5 rounded-full bg-teal-500 shadow-[0_0_0_3px_rgba(17,184,156,0.12)]" />
              {user.organizationName}
            </span>
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-teal-500 to-navy-800 text-[11px] font-semibold text-white shadow-sm ring-2 ring-white">
              {initials(user.name)}
            </span>
          </div>
        </header>

        <main className="relative mx-auto w-full max-w-[1500px] flex-1 px-5 py-6 lg:px-8 lg:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
