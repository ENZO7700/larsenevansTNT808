import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Terms — LEAVS",
  description: "LEAVS terms of service for the operator control plane",
};

export default function TermsPage() {
  const support = process.env.SUPPORT_EMAIL || "support@example.com";

  return (
    <main className="mx-auto max-w-2xl overflow-x-hidden px-4 py-12 pb-[max(3rem,env(safe-area-inset-bottom))] sm:px-6">
      <Link href="/" className="text-sm text-[#00e5a0] hover:underline">
        ← LEAVS
      </Link>
      <h1 className="mt-6 text-3xl font-semibold tracking-tight">Terms of service</h1>
      <p className="mt-2 text-sm text-muted-foreground">Last updated: 2026-07-27</p>

      <div className="mt-8 space-y-6 text-base leading-relaxed text-muted-foreground sm:text-sm">
        <section>
          <h2 className="text-lg font-medium text-foreground">Acceptable use</h2>
          <p className="mt-2">
            Use LEAVS only on WordPress sites you are authorized to protect. Do not attempt to
            bypass tenant isolation, replay agent HMAC credentials across sites, or use the
            product to damage systems you do not own.
          </p>
        </section>
        <section>
          <h2 className="text-lg font-medium text-foreground">Remediation is human-approved</h2>
          <p className="mt-2">
            Quarantine and restore require an authorized operator. There is no automatic
            quarantine from AI or threat-intel providers. Core/plugin/theme paths require
            explicit step-up confirmation. You are responsible for maintenance windows and
            business impact of remediation.
          </p>
        </section>
        <section>
          <h2 className="text-lg font-medium text-foreground">Availability &amp; agents</h2>
          <p className="mt-2">
            The control plane depends on your hosting, Redis (queue only), and outbound WordPress
            agents. Redis loss may delay work but PostgreSQL remains the source of truth. Installable
            PWA offline mode caches the app shell only — live findings and mutations require
            network access.
          </p>
        </section>
        <section>
          <h2 className="text-lg font-medium text-foreground">Support</h2>
          <p className="mt-2">
            Contact:{" "}
            <a className="text-[#00e5a0] hover:underline" href={`mailto:${support}`}>
              {support}
            </a>
          </p>
        </section>
      </div>
    </main>
  );
}
