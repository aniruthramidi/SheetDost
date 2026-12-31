import "./globals.css";
import type { ReactNode } from "react";
import TopBar from "./top-bar";
export const metadata = { title: "SheetDost", description: "Sync Google Sheets contacts to Zoho CRM" };
// Runs before first paint so the saved theme never flashes the wrong colours.
const themeInit = `(function(){try{var q=new URLSearchParams(location.search).get("theme");var t=q==="dark"||q==="light"?q:localStorage.getItem("sheetdost-theme");if(t!=="dark"&&t!=="light"){t=window.matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";}if(t==="dark"){document.documentElement.classList.add("dark");}document.documentElement.style.colorScheme=t;}catch(e){}})();`;
export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInit }} />
      </head>
      <body className="bg-zinc-50 text-zinc-900 antialiased dark:bg-zinc-950 dark:text-zinc-50">
        <TopBar />
        {children}
      </body>
    </html>
  );
}
