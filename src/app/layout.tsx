import "./globals.css";
import type { ReactNode } from "react";
import Link from "next/link";
import { Aricon, iconRefresh, iconSwap, iconHome, iconLayers } from "@aricons/react";
export const metadata = { title: "SheetDost", description: "Sync Google Sheets contacts to Zoho CRM" };
export default function RootLayout({ children }: { children: ReactNode }) {
  return (<html lang="en"><body className="bg-zinc-50 text-zinc-900 antialiased">
    <header className="border-b bg-white"><nav className="mx-auto flex max-w-4xl items-center gap-5 px-6 py-3 text-sm">
      <Link href="/" className="flex items-center gap-2 font-bold"><Aricon icon={iconRefresh} size={20} morph={{ states: { hover: iconSwap } }} />SheetDost</Link>
      <Link href="/" className="flex items-center gap-1 text-zinc-600 hover:text-zinc-900"><Aricon icon={iconHome} size={16} />Home</Link>
      <Link href="/dashboard" className="flex items-center gap-1 text-zinc-600 hover:text-zinc-900"><Aricon icon={iconLayers} size={16} morph={{ states: { hover: iconRefresh } }} />Dashboard</Link>
    </nav></header>{children}</body></html>);
}
