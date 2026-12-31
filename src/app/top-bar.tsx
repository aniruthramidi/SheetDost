"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  Aricon, iconRefresh, iconSwap, iconHome, iconLayers, iconLogin,
  iconMenu, iconClose, iconContrast, iconPalette, iconEye, iconList,
} from "@aricons/react";

type Theme = "light" | "dark";

function applyTheme(theme: Theme) {
  document.documentElement.classList.toggle("dark", theme === "dark");
  document.documentElement.style.colorScheme = theme;
}

export default function TopBar() {
  const [theme, setTheme] = useState<Theme>("light");
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setTheme(document.documentElement.classList.contains("dark") ? "dark" : "light");
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const onClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setMenuOpen(false); };
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onClick); document.removeEventListener("keydown", onKey); };
  }, [menuOpen]);

  const toggleTheme = () => {
    const next: Theme = theme === "dark" ? "light" : "dark";
    setTheme(next);
    applyTheme(next);
    try { localStorage.setItem("sheetdost-theme", next); } catch { /* private mode */ }
  };

  const menuLinkCls = "flex items-center gap-3 rounded-lg px-4 py-3 text-base font-medium text-zinc-800 transition hover:bg-zinc-100 dark:text-zinc-100 dark:hover:bg-zinc-800";

  return (
    <header className="sticky top-0 z-40 border-b border-zinc-200 bg-white/95 backdrop-blur dark:border-zinc-800 dark:bg-zinc-950/95">
      <nav className="mx-auto flex h-20 max-w-5xl items-center gap-2 px-4 sm:gap-3 sm:px-6" aria-label="Main">
        <Link href="/" className="flex items-center gap-2.5 text-xl font-bold text-zinc-900 dark:text-white">
          <Aricon icon={iconRefresh} size={30} morph={{ states: { hover: iconSwap } }} />
          SheetDost
        </Link>

        <div className="ml-auto flex items-center gap-2 sm:gap-3">
          {/* 3-line hamburger menu — Aricons menu icon morphs to close */}
          <div className="relative" ref={menuRef}>
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              aria-label={menuOpen ? "Close menu" : "Open menu"}
              aria-expanded={menuOpen}
              aria-haspopup="menu"
              className="flex h-12 w-12 items-center justify-center rounded-xl border-2 border-zinc-300 bg-white text-zinc-900 shadow-sm transition hover:scale-[1.03] hover:border-zinc-400 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-white dark:hover:border-zinc-500 dark:hover:bg-zinc-800"
            >
              <Aricon
                icon={iconMenu}
                size={26}
                morph={{ state: menuOpen ? "open" : null, states: { open: iconClose } }}
              />
            </button>
            {menuOpen && (
              <div role="menu" className="sd-fade-slide absolute right-0 top-[calc(100%+10px)] w-64 rounded-2xl border border-zinc-200 bg-white p-2 shadow-xl dark:border-zinc-800 dark:bg-zinc-900">
                <Link href="/" role="menuitem" className={menuLinkCls} onClick={() => setMenuOpen(false)}>
                  <Aricon icon={iconHome} size={20} />Home
                </Link>
                <Link href="/dashboard" role="menuitem" className={menuLinkCls} onClick={() => setMenuOpen(false)}>
                  <Aricon icon={iconLayers} size={20} />Dashboard
                </Link>
                <Link href="/demo" role="menuitem" className={menuLinkCls} onClick={() => setMenuOpen(false)}>
                  <Aricon icon={iconEye} size={20} />See it in 30 seconds
                </Link>
                <Link href="/privacy" role="menuitem" className={menuLinkCls} onClick={() => setMenuOpen(false)}>
                  <Aricon icon={iconList} size={20} />Privacy
                </Link>
                <Link href="/terms" role="menuitem" className={menuLinkCls} onClick={() => setMenuOpen(false)}>
                  <Aricon icon={iconList} size={20} />Terms
                </Link>
                <Link href="/login" role="menuitem" className={menuLinkCls} onClick={() => setMenuOpen(false)}>
                  <Aricon icon={iconLogin} size={20} />Log in
                </Link>
                <div className="my-2 border-t border-zinc-200 dark:border-zinc-800" />
                <button type="button" role="menuitem" onClick={toggleTheme} className={`${menuLinkCls} w-full text-left`}>
                  <Aricon
                    icon={iconContrast}
                    size={20}
                    morph={{ state: theme === "dark" ? "dark" : null, states: { dark: iconPalette } }}
                  />
                  Theme: {theme === "dark" ? "Dark" : "Light"}
                  <span className="ml-auto text-sm font-normal text-zinc-500 dark:text-zinc-400">
                    Switch to {theme === "dark" ? "light" : "dark"}
                  </span>
                </button>
              </div>
            )}
          </div>
        </div>
      </nav>
    </header>
  );
}
