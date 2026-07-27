import Link from "next/link";
import { readSession } from "@/lib/auth";
import { redirect } from "next/navigation";

export default async function HomePage() {
  const session = await readSession();
  if (session) {
    redirect("/dashboard");
  }

  return (
    <main className="relative flex min-h-screen flex-col justify-center overflow-hidden px-6 py-20">
      <div className="orb-login left-[10%] top-[15%] opacity-60" aria-hidden />
      <div
        className="orb-login right-[5%] bottom-[10%] opacity-40"
        style={{ animationDelay: "-6s", width: 320, height: 320 }}
        aria-hidden
      />

      <div className="relative z-10 mx-auto w-full max-w-3xl animate-fade-up">
        <p className="text-3xl font-semibold tracking-tight text-[#00e5a0] drop-shadow-[0_0_20px_rgba(0,229,160,0.45)] sm:text-4xl">
          LEAVS
        </p>
        <h1 className="mt-4 max-w-xl text-2xl font-medium tracking-tight text-foreground/95 sm:text-3xl">
          Larsen Evans Remote Antivirus
        </h1>
        <p className="mt-4 max-w-lg text-base leading-relaxed text-muted-foreground">
          Deterministic detection decides. AI explains. Humans approve remediation.
        </p>

        <div className="mt-10 flex w-full flex-col gap-3 animate-fade-up-delay sm:w-auto sm:flex-row sm:flex-wrap">
          <Link
            href="/login"
            className="inline-flex min-h-11 touch-manipulation items-center justify-center rounded-2xl bg-[#00e5a0] px-5 py-3 text-base font-semibold text-[#050507] shadow-[0_0_28px_-4px_rgba(0,229,160,0.5)] motion-spring hover:brightness-110 active:scale-[0.98] sm:text-sm"
          >
            Operator login
          </Link>
          <Link
            href="/api/health"
            className="inline-flex min-h-11 touch-manipulation items-center justify-center rounded-2xl border border-white/[0.08] bg-white/[0.03] px-5 py-3 text-base text-muted-foreground motion-spring hover:bg-white/[0.06] hover:text-foreground sm:text-sm"
          >
            Health
          </Link>
        </div>

        <ul className="mt-14 grid gap-3 text-base text-steel sm:grid-cols-2 sm:text-sm">
          {[
            "Outbound-only WordPress agents (HMAC)",
            "Multi-tenant isolation + append-only audit",
            "Manual quarantine with hash recheck",
            "Mistral triage without full-file uploads",
          ].map((item) => (
            <li
              key={item}
              className="surface-glass rounded-2xl px-4 py-3 text-muted-foreground"
            >
              {item}
            </li>
          ))}
        </ul>

        <footer className="mt-16 flex flex-wrap gap-x-4 gap-y-2 text-sm text-muted-foreground">
          <Link href="/privacy" className="min-h-11 touch-manipulation inline-flex items-center hover:text-foreground">
            Privacy
          </Link>
          <Link href="/terms" className="min-h-11 touch-manipulation inline-flex items-center hover:text-foreground">
            Terms
          </Link>
        </footer>
      </div>
    </main>
  );
}
