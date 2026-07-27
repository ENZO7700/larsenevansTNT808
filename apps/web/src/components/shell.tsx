"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { SessionUser } from "@/lib/auth";
import { cn } from "@/lib/utils";

const nav = [
  { href: "/dashboard", label: "Fleet", exact: true },
  { href: "/dashboard/findings", label: "Findings" },
  { href: "/dashboard/jobs", label: "Scan jobs" },
  { href: "/dashboard/sites", label: "Sites" },
  { href: "/dashboard/sources", label: "Sources" },
  { href: "/dashboard/audit", label: "Audit" },
];

export function Shell({
  user,
  children,
}: {
  user: SessionUser;
  children: React.ReactNode;
}) {
  const pathname = usePathname();

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-40 border-b border-white/[0.06] bg-[#050507]/70 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-6 py-3.5">
          <div className="flex items-center gap-8">
            <Link
              href="/dashboard"
              className="text-lg font-semibold tracking-tight text-[#00e5a0] drop-shadow-[0_0_12px_rgba(0,229,160,0.35)]"
            >
              LEAVS
            </Link>
            <nav className="hidden items-center gap-1 sm:flex">
              {nav.map((item) => {
                const active = item.exact
                  ? pathname === item.href
                  : pathname === item.href || pathname.startsWith(item.href + "/");
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={cn(
                      "relative rounded-xl px-3 py-1.5 text-sm motion-spring",
                      active
                        ? "text-foreground"
                        : "text-muted-foreground hover:text-foreground hover:bg-white/[0.03]",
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
          </div>
          <div className="flex items-center gap-3 text-sm">
            <span className="hidden text-steel sm:inline">
              <span className="text-foreground/90">{user.email}</span>
              <span className="mx-1.5 text-white/20">·</span>
              <span className="label-caps !normal-case tracking-normal">{user.role}</span>
            </span>
            <form action="/api/v1/auth/logout" method="post">
              <button
                type="submit"
                className="rounded-xl border border-white/[0.06] bg-white/[0.03] px-3 py-1.5 text-xs text-muted-foreground motion-spring hover:text-foreground hover:bg-white/[0.06]"
              >
                Logout
              </button>
            </form>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-6 py-10">{children}</main>
    </div>
  );
}
