import { cn } from "@/lib/utils";
import type { ReactNode } from "react";

export function Card({
  children,
  className,
  interactive = false,
}: {
  children: ReactNode;
  className?: string;
  interactive?: boolean;
}) {
  return (
    <div
      className={cn(
        "surface-glass edge-specular rounded-2xl p-5 motion-spring",
        interactive && "hover-lift hover:surface-glow cursor-default",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function Badge({
  children,
  tone = "default",
}: {
  children: ReactNode;
  tone?: "default" | "ok" | "warn" | "danger" | "muted";
}) {
  const tones = {
    default:
      "bg-white/[0.06] text-steel ring-1 ring-white/[0.08]",
    ok:
      "bg-emerald-500/15 text-[#00e5a0] ring-1 ring-emerald-400/25 shadow-[0_0_12px_-2px_rgba(0,229,160,0.35)]",
    warn:
      "bg-amber-500/15 text-amber-300 ring-1 ring-amber-400/25 shadow-[0_0_12px_-2px_rgba(251,191,36,0.3)]",
    danger:
      "bg-red-500/15 text-red-400 ring-1 ring-red-400/30 shadow-[0_0_14px_-2px_rgba(239,68,68,0.4)]",
    muted: "bg-white/[0.04] text-muted-foreground ring-1 ring-white/[0.05]",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-medium tracking-wide",
        tones[tone],
      )}
    >
      {children}
    </span>
  );
}

export function Button({
  children,
  className,
  variant = "primary",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "danger";
}) {
  const variants = {
    primary:
      "bg-[#00e5a0] text-[#050507] shadow-[0_0_20px_-4px_rgba(0,229,160,0.45)] hover:brightness-110 active:scale-[0.98]",
    secondary:
      "border border-white/[0.08] bg-white/[0.04] text-foreground hover:bg-white/[0.07] active:scale-[0.98]",
    danger:
      "bg-destructive text-destructive-foreground shadow-[0_0_16px_-4px_rgba(239,68,68,0.4)] hover:brightness-110 active:scale-[0.98]",
  };
  return (
    <button
      className={cn(
        "inline-flex min-h-11 touch-manipulation items-center justify-center rounded-2xl px-4 py-2.5 text-sm font-semibold motion-spring disabled:opacity-50",
        variants[variant],
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-8 flex flex-wrap items-start justify-between gap-4 animate-fade-up">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight text-foreground">{title}</h1>
        {description && (
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">
            {description}
          </p>
        )}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  );
}
