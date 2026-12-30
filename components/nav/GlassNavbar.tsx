"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ArrowLeftRight,
  Briefcase,
  ChevronDown,
  Compass,
  LayoutGrid,
  LogOut,
  MessageSquare,
  Moon,
  Search,
  Settings,
  Sun,
} from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { CommandPalette } from "./CommandPalette";

export function GlassNavbar() {
  const pathname = usePathname();
  const router = useRouter();
  const {
    session,
    role,
    setRole,
    signOut,
    authReady,
    showToast,
    theme,
    setTheme,
    unreadCount,
    setCommandOpen,
  } = useApp();

  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  const dashboardLabel = role === "giver" ? "Requests" : "Briefs";
  const onSignInPage = pathname === "/signin";

  const handleToggleRole = () => {
    const next = role === "giver" ? "doer" : "giver";
    setRole(next);
    setMenuOpen(false);
    showToast(
      `Switched to ${next === "giver" ? "Task Giver" : "Task Doer"} view`,
      "info"
    );
  };

  const handleToggleTheme = () => {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
  };

  const handleSignOut = () => {
    setMenuOpen(false);
    void signOut().then(() => {
      router.push("/signin");
    });
  };

  const isDashActive =
    pathname === "/dashboard" ||
    pathname === "/briefs" ||
    pathname.startsWith("/workspace") ||
    pathname.startsWith("/request");

  const isTalentActive =
    pathname === "/explore" ||
    pathname === "/search" ||
    pathname.startsWith("/service") ||
    pathname.startsWith("/checkout");

  const isOrdersActive = pathname === "/orders";
  const isMessagesActive = pathname === "/messages";

  const navLinkClass = (active: boolean) =>
    `min-w-[40px] sm:min-w-0 min-h-[40px] sm:min-h-[36px] px-3 rounded-full text-[13.5px] font-medium inline-flex items-center justify-center gap-1.5 transition-hig focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
      active
        ? "text-[var(--accent)] font-semibold bg-[var(--accent-soft)] sm:bg-transparent"
        : "text-[var(--label-2)] hover:text-[var(--label)]"
    }`;

  return (
    <>
      <header className="sticky top-0 z-40 glass-bar">
        <nav
          aria-label="Primary"
          className="mx-auto max-w-[1280px] h-[56px] px-3 sm:px-6 flex items-center justify-between gap-2"
        >
          <div className="flex items-center gap-3 min-w-0">
            <Link
              href="/"
              className="inline-flex items-center gap-2 font-extrabold text-[16px] tracking-[0.02em] text-[var(--label)] min-h-[40px] rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] shrink-0"
            >
              <span
                className="text-[var(--accent)] text-[13px] leading-none -translate-y-px"
                aria-hidden="true"
              >
                ▲
              </span>
              <span className="hidden xs:inline sm:inline">BriefReady</span>
            </Link>

            <button
              type="button"
              onClick={() => setCommandOpen(true)}
              aria-label="Search"
              className="hidden lg:inline-flex items-center gap-2 h-[34px] w-[220px] px-3.5 rounded-full bg-[var(--surface)] border border-[var(--separator)] text-[13px] text-[var(--label-3)] hover:text-[var(--label)] hover:border-[var(--separator-strong)] transition-hig cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            >
              <Search className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="flex-1 text-left truncate">Search…</span>
              <kbd className="text-[11px] font-medium px-1.5 py-0.5 rounded bg-[var(--separator)] text-[var(--label-2)]">
                ⌘K
              </kbd>
            </button>
          </div>

          <div className="flex items-center gap-0.5 sm:gap-1.5">
            <button
              type="button"
              onClick={() => setCommandOpen(true)}
              aria-label="Search"
              className="lg:hidden min-w-[38px] min-h-[38px] rounded-full inline-flex items-center justify-center text-[var(--label-2)] hover:text-[var(--label)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            >
              <Search className="w-4 h-4" aria-hidden="true" />
            </button>

            <Link
              href="/dashboard"
              aria-label={dashboardLabel}
              className={navLinkClass(isDashActive)}
            >
              <LayoutGrid className="w-4 h-4 sm:hidden shrink-0" aria-hidden="true" />
              <span className="sr-only sm:not-sr-only">{dashboardLabel}</span>
            </Link>

            <Link
              href="/explore"
              aria-label="Talent"
              className={navLinkClass(isTalentActive)}
            >
              <Compass className="w-4 h-4 sm:hidden shrink-0" aria-hidden="true" />
              <span className="sr-only sm:not-sr-only">Talent</span>
            </Link>

            <Link
              href="/orders"
              aria-label="Orders"
              className={navLinkClass(isOrdersActive)}
            >
              <Briefcase className="w-4 h-4 sm:hidden shrink-0" aria-hidden="true" />
              <span className="sr-only sm:not-sr-only">Orders</span>
            </Link>

            <Link
              href="/messages"
              aria-label="Messages"
              className={`${navLinkClass(isMessagesActive)} relative`}
            >
              <MessageSquare className="w-4 h-4 sm:hidden shrink-0" aria-hidden="true" />
              <span className="sr-only sm:not-sr-only">Messages</span>
              {unreadCount > 0 && (
                <span className="inline-flex items-center justify-center min-w-[16px] h-[16px] px-1 rounded-full bg-[var(--accent)] text-[var(--on-accent)] text-[10px] font-bold leading-none">
                  {unreadCount}
                </span>
              )}
            </Link>

            {authReady && session ? (
              <div ref={menuRef} className="relative ml-1">
                <button
                  type="button"
                  aria-haspopup="menu"
                  aria-expanded={menuOpen}
                  aria-label="Account menu"
                  onClick={() => setMenuOpen((prev) => !prev)}
                  className="min-h-[38px] sm:min-h-[36px] pl-3 pr-2.5 rounded-full text-[13px] font-medium inline-flex items-center gap-1 text-[var(--label)] bg-[var(--surface)] border border-[var(--separator)] hover:border-[var(--separator-strong)] transition-hig cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                >
                  <span className="max-w-[84px] truncate">
                    {session.isGuest ? "Guest" : session.name}
                  </span>
                  <span className="hidden md:inline text-[var(--label-3)]">
                    · {role === "giver" ? "Giver" : "Doer"}
                  </span>
                  <ChevronDown
                    className="w-3.5 h-3.5 text-[var(--label-3)]"
                    aria-hidden="true"
                  />
                </button>

                {menuOpen && (
                  <div
                    role="menu"
                    aria-label="Account options"
                    className="absolute right-0 mt-2 w-[232px] sheet-surface rounded-[18px] p-1.5 z-50"
                  >
                    <div className="px-3 py-2 border-b border-[var(--separator)]">
                      <p className="text-[13.5px] font-semibold text-[var(--label)] truncate">
                        {session.name}
                      </p>
                      <p className="text-[12px] text-[var(--label-2)] truncate">
                        {session.isGuest ? "Guest" : session.email} ·{" "}
                        {role === "giver" ? "Giver" : "Doer"}
                      </p>
                    </div>

                    <div className="pt-1 space-y-0.5">
                      {session.isGuest && (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={handleToggleRole}
                          className="w-full min-h-[36px] px-3 rounded-[11px] text-[13px] font-medium text-[var(--label)] hover:bg-[var(--separator)] inline-flex items-center gap-2 transition-hig cursor-pointer"
                        >
                          <ArrowLeftRight
                            className="w-3.5 h-3.5 text-[var(--accent)]"
                            aria-hidden="true"
                          />
                          Switch Guest to {role === "giver" ? "Doer" : "Giver"}
                        </button>
                      )}
                      <button
                        type="button"
                        role="menuitem"
                        onClick={handleToggleTheme}
                        className="w-full min-h-[36px] px-3 rounded-[11px] text-[13px] font-medium text-[var(--label)] hover:bg-[var(--separator)] inline-flex items-center gap-2 transition-hig cursor-pointer"
                      >
                        {theme === "dark" ? (
                          <Sun className="w-3.5 h-3.5 text-[var(--label-2)]" aria-hidden="true" />
                        ) : (
                          <Moon className="w-3.5 h-3.5 text-[var(--label-2)]" aria-hidden="true" />
                        )}
                        {theme === "dark" ? "Light mode" : "Dark mode"}
                      </button>
                      <Link
                        href="/settings"
                        role="menuitem"
                        onClick={() => setMenuOpen(false)}
                        className="w-full min-h-[36px] px-3 rounded-[11px] text-[13px] font-medium text-[var(--label)] hover:bg-[var(--separator)] inline-flex items-center gap-2 transition-hig"
                      >
                        <Settings
                          className="w-3.5 h-3.5 text-[var(--label-2)]"
                          aria-hidden="true"
                        />
                        Settings
                      </Link>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={handleSignOut}
                        className="w-full min-h-[36px] px-3 rounded-[11px] text-[13px] font-medium text-[var(--status-review-fg)] hover:bg-[var(--status-review-bg)] inline-flex items-center gap-2 transition-hig cursor-pointer"
                      >
                        <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                        Sign Out
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : !onSignInPage ? (
              <Link
                href="/signin"
                className="btn-primary ml-1 min-h-[36px] px-4 rounded-full text-[13px] font-semibold inline-flex items-center hover:-translate-y-0.5 transition-hig focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] shrink-0"
              >
                Sign In
              </Link>
            ) : null}
          </div>
        </nav>
      </header>
      <CommandPalette />
    </>
  );
}
