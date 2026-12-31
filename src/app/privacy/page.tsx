import Link from "next/link";
export const metadata = { title: "Privacy — SheetDost" };
// DRAFT: replace placeholders and get legal review before launch.
export default function Privacy() {
  return (<main className="mx-auto max-w-3xl px-6 py-12">
    <h1 className="text-3xl font-bold">Privacy Policy</h1>
    <p className="mt-2 rounded bg-amber-50 p-3 text-sm text-amber-800">
      Draft — not legal advice. Review with a lawyer and fill in the bracketed
      details before accepting real users.</p>
    <div className="mt-6 space-y-5 text-zinc-700">
      <section><h2 className="font-semibold text-zinc-900">What SheetDost does</h2>
        <p>SheetDost copies contacts/leads one-way from a Google Sheet you choose into
        your Zoho CRM. It never deletes CRM records.</p></section>
      <section><h2 className="font-semibold text-zinc-900">Data we access</h2>
        <p>Google: only spreadsheets you explicitly open with SheetDost (drive.file
        scope), read-only. Zoho: Contacts/Leads create, update and read, plus field
        metadata — no delete permission is requested. OAuth tokens are encrypted at
        rest (AES-256-GCM) and never written to logs.</p></section>
      <section><h2 className="font-semibold text-zinc-900">Data we store</h2>
        <p>Your account email, workspace settings, encrypted connection tokens, sync
        configuration, and sync history (row counts, the unique key of each row, and
        a hash of row contents used to detect changes). We do not store full copies
        of your spreadsheet or CRM records.</p></section>
      <section><h2 className="font-semibold text-zinc-900">Sharing</h2>
        <p>We do not sell personal data. Data is shared only with Google and Zoho as
        needed to run your syncs, and with infrastructure providers [list hosting,
        database, email providers] that process data on our behalf.</p></section>
      <section><h2 className="font-semibold text-zinc-900">Your controls</h2>
        <p>You can disconnect Google or Zoho at any time (tokens are revoked and
        deleted) and delete your workspace, which removes its connections, syncs and
        history. Contact [privacy@yourdomain] for access or deletion requests.</p></section>
      <section><h2 className="font-semibold text-zinc-900">Retention & security</h2>
        <p>Sync history is kept while your workspace exists [set a retention period].
        Backups are encrypted and rotated [state period]. Report security issues to
        [security@yourdomain].</p></section>
      <p className="text-sm text-zinc-500">Effective date: [date] · Operator: [legal name, address]</p>
    </div>
    <p className="mt-8 text-sm"><Link href="/" className="underline">← Back</Link></p>
  </main>);
}
