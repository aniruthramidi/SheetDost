import Link from "next/link";
export const metadata = { title: "Terms — SheetDost" };
// DRAFT: replace placeholders and get legal review before launch.
export default function Terms() {
  return (<main className="mx-auto max-w-3xl px-6 py-12">
    <h1 className="text-3xl font-bold">Terms of Service</h1>
    <p className="mt-2 rounded bg-amber-50 p-3 text-sm text-amber-800">
      Draft — not legal advice. Review with a lawyer and fill in the bracketed
      details before accepting real users.</p>
    <div className="mt-6 space-y-5 text-zinc-700">
      <section><h2 className="font-semibold text-zinc-900">The service</h2>
        <p>SheetDost syncs contacts/leads one-way from Google Sheets to Zoho CRM.
        Beta features may change; two-way sync and other integrations are not included
        unless stated.</p></section>
      <section><h2 className="font-semibold text-zinc-900">Your responsibilities</h2>
        <p>You must have the right to process the contacts you sync, keep your account
        credentials secure, and review dry-run previews before running syncs. You are
        responsible for data quality in your spreadsheet and CRM.</p></section>
      <section><h2 className="font-semibold text-zinc-900">Acceptable use</h2>
        <p>No unlawful, spam, or infringing use; no attempts to bypass rate limits,
        access other workspaces, or reverse-engineer the service.</p></section>
      <section><h2 className="font-semibold text-zinc-900">Availability & liability</h2>
        <p>The service is provided “as is” during beta without uptime guarantees.
        To the extent permitted by law, liability is capped at [amount / fees paid in
        the last 12 months]. SheetDost never deletes CRM records, but you should keep
        your own backups of business data.</p></section>
      <section><h2 className="font-semibold text-zinc-900">Termination</h2>
        <p>You may stop using SheetDost and delete your workspace at any time. We may
        suspend accounts that violate these terms. Governing law: [jurisdiction].</p></section>
      <p className="text-sm text-zinc-500">Effective date: [date] · Operator: [legal name, address] · Contact: [support@yourdomain]</p>
    </div>
    <p className="mt-8 text-sm"><Link href="/" className="underline">← Back</Link></p>
  </main>);
}
