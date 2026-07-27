import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Privacy — LEAVS",
  description: "LEAVS privacy policy for the operator control plane",
};

export default function PrivacyPage() {
  const support = process.env.SUPPORT_EMAIL || "support@example.com";

  return (
    <main className="mx-auto max-w-2xl overflow-x-hidden px-4 py-12 pb-[max(3rem,env(safe-area-inset-bottom))] sm:px-6">
      <Link href="/" className="text-sm text-[#00e5a0] hover:underline">
        ← LEAVS
      </Link>
      <h1 className="mt-6 text-3xl font-semibold tracking-tight">Privacy policy</h1>
      <p className="mt-2 text-sm text-muted-foreground">Last updated: 2026-07-27</p>

      <div className="mt-8 space-y-6 text-base leading-relaxed text-muted-foreground sm:text-sm">
        <section>
          <h2 className="text-lg font-medium text-foreground">What LEAVS processes</h2>
          <p className="mt-2">
            LEAVS is a multi-tenant WordPress security control plane. For each tenant we store
            operator accounts (email, role, password hash), site metadata, scan job status,
            finding metadata (paths, hashes, verdicts), quarantine records, and append-only audit
            logs. Redacted snippets may be retained for a limited retention window.
          </p>
        </section>
        <section>
          <h2 className="text-lg font-medium text-foreground">What we do not do</h2>
          <p className="mt-2">
            We do not sell personal data. Agent credentials and pairing secrets are encrypted at
            rest. Notification webhooks never include file snippets, site secrets, or operator
            emails. Session cookies are httpOnly.
          </p>
        </section>
        <section>
          <h2 className="text-lg font-medium text-foreground">Operators &amp; tenants</h2>
          <p className="mt-2">
            Tenant isolation is enforced server-side from the authenticated session. Operators
            should use strong passwords and least-privilege roles (`viewer` / `readonly` cannot
            mutate).
          </p>
        </section>
        <section>
          <h2 className="text-lg font-medium text-foreground">Contact</h2>
          <p className="mt-2">
            Privacy questions:{" "}
            <a className="text-[#00e5a0] hover:underline" href={`mailto:${support}`}>
              {support}
            </a>
          </p>
        </section>
      </div>
    </main>
  );
}
