"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const res = await fetch("/api/v1/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        email: email.trim(),
        password,
      }),
      credentials: "same-origin",
    });
    setLoading(false);
    if (!res.ok) {
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        message?: string;
      };
      setError(
        data.error === "invalid_credentials"
          ? "Invalid email or password. Use the seed credentials from .env (h4ck3d@h4ck3d.me)."
          : data.message || data.error || `Login failed (${res.status})`,
      );
      return;
    }
    router.push("/dashboard");
    router.refresh();
  }

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden px-6 py-16">
      <div className="orb-login left-1/2 top-1/4 -translate-x-1/2" aria-hidden />
      <div
        className="orb-login bottom-0 right-0 opacity-40"
        style={{ animationDelay: "-4s", width: 280, height: 280 }}
        aria-hidden
      />

      <div className="relative z-10 w-full max-w-md animate-fade-up">
        <div className="mb-8 text-center">
          <Link
            href="/"
            className="text-2xl font-semibold tracking-tight text-[#00e5a0] drop-shadow-[0_0_16px_rgba(0,229,160,0.4)]"
          >
            LEAVS
          </Link>
          <p className="mt-2 text-sm text-muted-foreground">Operator control plane</p>
        </div>

        <div className="surface-glass surface-glow edge-specular rounded-3xl p-8">
          <h1 className="text-xl font-semibold tracking-tight">Sign in</h1>
          <p className="mt-1.5 text-sm text-muted-foreground">
            Tenant comes from your session — never from the request body.
          </p>

          <form onSubmit={onSubmit} className="mt-8 flex flex-col gap-5">
            <label className="flex flex-col gap-1.5 text-sm">
              <span className="label-caps">Email</span>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="min-h-11 touch-manipulation rounded-2xl border border-white/[0.08] bg-black/40 px-4 py-3 text-base text-foreground outline-none motion-spring placeholder:text-white/25 focus:border-[#00e5a0]/40 focus:ring-2 focus:ring-[#00e5a0]/20"
                autoComplete="username"
                placeholder="you@company.com"
              />
            </label>
            <label className="flex flex-col gap-1.5 text-sm">
              <span className="label-caps">Password</span>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="min-h-11 touch-manipulation rounded-2xl border border-white/[0.08] bg-black/40 px-4 py-3 text-base text-foreground outline-none motion-spring placeholder:text-white/25 focus:border-[#00e5a0]/40 focus:ring-2 focus:ring-[#00e5a0]/20"
                autoComplete="current-password"
              />
            </label>
            {error && (
              <p className="rounded-xl bg-red-500/10 px-3 py-2 text-sm text-red-400 ring-1 ring-red-400/20">
                {error}
              </p>
            )}
            <button
              type="submit"
              disabled={loading}
              className="mt-1 min-h-11 touch-manipulation rounded-2xl bg-[#00e5a0] px-4 py-3 text-base font-semibold text-[#050507] shadow-[0_0_28px_-4px_rgba(0,229,160,0.5)] motion-spring hover:brightness-110 active:scale-[0.98] disabled:opacity-50 sm:text-sm"
            >
              {loading ? "Signing in…" : "Sign in"}
            </button>
          </form>
        </div>
        <p className="mt-6 flex flex-wrap justify-center gap-x-4 gap-y-2 text-center text-sm text-muted-foreground">
          <Link href="/privacy" className="min-h-11 touch-manipulation inline-flex items-center hover:text-foreground">
            Privacy
          </Link>
          <Link href="/terms" className="min-h-11 touch-manipulation inline-flex items-center hover:text-foreground">
            Terms
          </Link>
        </p>
      </div>
    </main>
  );
}
