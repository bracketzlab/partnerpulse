"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  AtSign,
  BarChart3,
  Inbox,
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

const NAV_ITEMS = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/prospects", label: "Prospects", icon: Users },
  { href: "/import", label: "Import Data", icon: Upload },
  { href: "/ai-research", label: "AI Research", icon: Sparkles },
  { href: "/email-generator", label: "Email Generator", icon: PenLine },
  { href: "/campaigns", label: "Campaigns", icon: Send },
  { href: "/email-accounts", label: "Email Accounts", icon: AtSign },
  { href: "/analytics", label: "Analytics", icon: BarChart3 },
  { href: "/settings", label: "Settings", icon: Settings },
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
  role: "ADMIN" | "MEMBER";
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
    <div className="flex h-full flex-col bg-gradient-to-b from-navy-950 via-navy-950 to-navy-900 text-white">
      <div className="flex items-center justify-between px-5 pb-5 pt-6">
        <Link href="/dashboard" className="flex items-center gap-3" onClick={() => setMobileOpen(false)}>
          <span className="relative flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-teal-400 to-teal-600 shadow-lg shadow-teal-900/40">
            <Activity className="h-5 w-5 text-white" strokeWidth={2.4} />
          </span>
          <span className="leading-tight">
            <span className="block text-[15px] font-semibold tracking-tight text-white">PartnerPulse</span>
            <span className="block text-[10px] font-medium uppercase tracking-[0.16em] text-teal-300/80">by BracketzLab</span>
          </span>
        </Link>
        <button
          type="button"
          className="rounded-lg p-1.5 text-navy-200 hover:bg-white/10 lg:hidden"
          onClick={() => setMobileOpen(false)}
          aria-label="Close navigation"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="px-3 pb-2">
        <p className="px-3 pb-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-navy-300/60">Workspace</p>
        <nav className="space-y-0.5" aria-label="Main navigation">
          {NAV_ITEMS.map((item) => {
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "group relative flex items-center gap-3 rounded-lg px-3 py-2 text-[13.5px] font-medium transition-colors",
                  active
                    ? "bg-white/[0.09] text-white shadow-sm"
                    : "text-navy-200/80 hover:bg-white/[0.05] hover:text-white",
                )}
              >
                {active ? <span className="absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full bg-teal-400" /> : null}
                <Icon
                  className={cn("h-[18px] w-[18px] shrink-0", active ? "text-teal-300" : "text-navy-300/70 group-hover:text-teal-300/90")}
                  strokeWidth={1.9}
                />
                {item.label}
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="mt-auto border-t border-white/10 p-4">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/10 text-xs font-semibold text-teal-200 ring-1 ring-white/15">
            {initials(user.name)}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-white">{user.name}</p>
            <p className="truncate text-[11px] text-navy-300">
              {user.role === "ADMIN" ? "Admin" : "Member"} · {user.organizationName}
            </p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            disabled={loggingOut}
            title="Sign out"
            aria-label="Sign out"
            className="rounded-lg p-2 text-navy-300 transition hover:bg-white/10 hover:text-white disabled:opacity-50"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#f6f8fb]">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[248px] lg:block">{sidebar}</aside>

      {mobileOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            className="absolute inset-0 bg-navy-950/50 backdrop-blur-[1px]"
            aria-label="Close navigation"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="absolute inset-y-0 left-0 w-[268px] shadow-elevated">{sidebar}</aside>
        </div>
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col lg:pl-[248px]">
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-3 border-b border-slate-200/80 bg-white/85 px-4 backdrop-blur-md lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              className="rounded-lg p-2 text-navy-800 hover:bg-slate-100 lg:hidden"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 text-sm">
              <Inbox className="hidden h-4 w-4 text-slate-400 sm:block" />
              <span className="hidden text-slate-400 sm:inline">PartnerPulse</span>
              <span className="hidden text-slate-300 sm:inline">/</span>
              <span className="font-medium text-navy-900">{pageTitle(pathname)}</span>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <span className="hidden max-w-[220px] truncate text-xs text-slate-500 md:block">{user.email}</span>
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-navy-900 text-[11px] font-semibold text-white">
              {initials(user.name)}
            </span>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">{children}</main>
      </div>
    </div>
  );
}
