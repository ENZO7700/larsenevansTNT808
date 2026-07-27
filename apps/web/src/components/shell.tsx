"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import type { SessionUser } from "@/lib/auth";
import { cn } from "@/lib/utils";

const nav = [
  { href: "/dashboard", label: "Fleet", exact: true },
  { href: "/dashboard/findings", label: "Findings" },
  { href: "/dashboard/jobs", label: "Scan jobs" },
  { href: "/dashboard/sites", label: "Sites" },
  { href: "/dashboard/audit", label: "Audit" },
  { href: "/dashboard/settings/notifications", label: "Settings", adminOnly: true },
];

function NavLinks({
  pathname,
  isAdmin,
  onNavigate,
  className,
}: {
  pathname: string;
  isAdmin: boolean;
  onNavigate?: () => void;
  className?: string;
}) {
  return (
    <nav className={className}>
      {nav
        .filter((item) => !item.adminOnly || isAdmin)
        .map((item) => {
          const active = item.exact
            ? pathname === item.href
            : pathname === item.href || pathname.startsWith(item.href + "/");
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onNavigate}
              className={cn(
                "relative inline-flex min-h-11 min-w-11 touch-manipulation items-center rounded-xl px-3 py-2 text-base motion-spring sm:min-h-0 sm:py-1.5 sm:text-sm",
                active
                  ? "text-foreground"
                  : "text-muted-foreground hover:bg-white/[0.03] hover:text-foreground",
              )}
            >
              {item.label}
              {active && (
                <span className="absolute inset-x-2 -bottom-0.5 h-px bg-[#00e5a0] shadow-[0_0_8px_rgba(0,229,160,0.8)]" />
              )}
            </Link>
          );
        })}
    </nav>
  );
}

export function Shell({
  user,
  children,
}: {
  user: SessionUser;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const isAdmin = user.role === "owner" || user.role === "admin";
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menuOpen]);

  return (
    <div className="min-h-screen overflow-x-hidden">
      <header className="sticky top-0 z-40 border-b border-white/[0.06] bg-[#050507]/70 pt-[env(safe-area-inset-top)] backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6 sm:py-3.5">
          <div className="flex min-w-0 items-center gap-3 sm:gap-8">
            <button
              type="button"
              className="inline-flex min-h-11 min-w-11 touch-manipulation items-center justify-center rounded-xl border border-white/[0.08] bg-white/[0.03] text-foreground sm:hidden"
              aria-expanded={menuOpen}
              aria-controls="mobile-nav"
              aria-label={menuOpen ? "Close menu" : "Open menu"}
              onClick={() => setMenuOpen((v) => !v)}
            >
              <span className="sr-only">{menuOpen ? "Close" : "Menu"}</span>
              <span aria-hidden className="flex w-5 flex-col gap-1.5">
                <span
                  className={cn(
                    "block h-0.5 w-full bg-current transition-transform",
                    menuOpen && "translate-y-2 rotate-45",
                  )}
                />
                <span
                  className={cn(
                    "block h-0.5 w-full bg-current transition-opacity",
                    menuOpen && "opacity-0",
                  )}
                />
                <span
                  className={cn(
                    "block h-0.5 w-full bg-current transition-transform",
                    menuOpen && "-translate-y-2 -rotate-45",
                  )}
                />
              </span>
            </button>
            <Link
              href="/dashboard"
              className="touch-manipulation text-lg font-semibold tracking-tight text-[#00e5a0] drop-shadow-[0_0_12px_rgba(0,229,160,0.35)]"
            >
              LEAVS
            </Link>
            <NavLinks
              pathname={pathname}
              isAdmin={isAdmin}
              className="hidden items-center gap-1 sm:flex"
            />
          </div>
          <div className="flex items-center gap-2 text-sm sm:gap-3">
            <span className="hidden text-steel sm:inline">
              <span className="text-foreground/90">{user.email}</span>
              <span className="mx-1.5 text-white/20">·</span>
              <span className="label-caps !normal-case tracking-normal">{user.role}</span>
            </span>
            <form action="/api/v1/auth/logout" method="post">
              <button
                type="submit"
                className="inline-flex min-h-11 touch-manipulation items-center rounded-xl border border-white/[0.06] bg-white/[0.03] px-3 py-2 text-sm text-muted-foreground motion-spring hover:bg-white/[0.06] hover:text-foreground sm:min-h-0 sm:py-1.5 sm:text-xs"
              >
                Logout
              </button>
            </form>
          </div>
        </div>
        {menuOpen && (
          <div
            id="mobile-nav"
            className="border-t border-white/[0.06] bg-[#050507]/95 px-4 py-3 sm:hidden"
          >
            <p className="mb-2 truncate text-xs text-steel">
              {user.email} · {user.role}
            </p>
            <NavLinks
              pathname={pathname}
              isAdmin={isAdmin}
              onNavigate={() => setMenuOpen(false)}
              className="flex flex-col gap-1"
            />
          </div>
        )}
      </header>
      <main className="mx-auto max-w-7xl overflow-x-auto px-4 py-8 pb-[max(2.5rem,env(safe-area-inset-bottom))] sm:px-6 sm:py-10">
        {children}
      </main>
    </div>
  );
}
