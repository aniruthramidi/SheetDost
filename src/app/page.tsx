import Link from "next/link";
import { Aricon, iconCopy, iconCheck, iconEye, iconSearch, iconRefresh, iconBolt, iconBadgeCheck, iconList, iconGrid, iconArrowRight, iconLogin, iconSwap } from "@aricons/react";
const ICONS = [[iconCopy, iconCheck], [iconEye, iconSearch], [iconRefresh, iconBolt], [iconBadgeCheck, iconCheck], [iconList, iconRefresh], [iconGrid, iconSwap]] as const;
const FEATURES = [
  ["No duplicates, ever", "Each contact is matched by email (or your chosen key). Re-runs update the same record instead of creating copies."],
  ["Preview before sending", "See exactly how many contacts will be created or updated before anything touches Zoho."],
  ["Only what changed", "SheetDost remembers every row, so scheduled runs send just new and edited rows."],
  ["Safe by default", "Blank cells never erase Zoho data, nothing is ever deleted, and one bad row never stops the rest."],
  ["Plain-language history", "Every run shows what happened row by row, with one-click retry for failed rows."],
  ["Works with your Zoho region", "India, EU, US and other Zoho data centers are detected automatically when you connect."],
];
export default function Home() {
  return (
    <main className="mx-auto max-w-4xl px-6 py-20">
      <header className="text-center">
        <h1 className="flex items-center justify-center gap-3 text-4xl font-bold"><Aricon icon={iconRefresh} size={36} morph={{ states: { hover: iconSwap } }} />SheetDost</h1>
        <p className="mx-auto mt-4 max-w-2xl text-lg text-zinc-600">
          Keep Zoho CRM contacts and leads updated from Google Sheets — automatically,
          without duplicates, and without touching a spreadsheet export ever again.</p>
        <div className="mt-8 flex justify-center gap-3">
          <Link href="/signup" className="flex items-center gap-2 rounded-lg bg-zinc-900 px-5 py-2.5 text-white">Get started free<Aricon icon={iconArrowRight} size={16} morph={{ states: { hover: iconCheck } }} /></Link>
          <Link href="/demo" className="flex items-center gap-2 rounded-lg border bg-white px-5 py-2.5 transition hover:scale-[1.03]">▶ See it in 30 seconds</Link>
          <Link href="/login" className="flex items-center gap-2 rounded-lg border bg-white px-5 py-2.5"><Aricon icon={iconLogin} size={16} />Log in</Link>
        </div>
        <p className="mt-3 text-sm text-zinc-500">Connect Google → connect Zoho → match columns → preview → run. About 5 minutes.</p>
      </header>
      <section className="mt-16 grid gap-4 sm:grid-cols-2">
        {FEATURES.map(([t, d], i) => (
          <article key={t} className="rounded-lg border bg-white p-5">
            <h2 className="flex items-center gap-2 font-semibold"><Aricon icon={ICONS[i][0]} size={20} morph={{ states: { hover: ICONS[i][1] } }} />{t}</h2><p className="mt-1 text-sm text-zinc-600">{d}</p>
          </article>))}
      </section>
      <footer className="mt-16 flex justify-center gap-6 text-sm text-zinc-500">
        <Link href="/privacy" className="underline">Privacy</Link>
        <Link href="/terms" className="underline">Terms</Link>
      </footer>
    </main>
  );
}
