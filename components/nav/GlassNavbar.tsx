"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ArrowLeftRight,
  FileCheck2,
  LayoutGrid,
  LogOut,
  Settings,
  User,
} from "lucide-react";
import { useApp } from "@/components/AppProvider";

export function GlassNavbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { session, role, setRole, signOut, authReady, showToast } = useApp();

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

  const dashboardLabel = role === "giver" ? "My Requests" : "Incoming Briefs";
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

  const handleSignOut = () => {
    setMenuOpen(false);
    signOut();
    router.push("/signin");
  };

  return (
    <header className="sticky top-0 z-40 px-3 sm:px-6 pt-2.5 pb-2 nav-backdrop-fade">
      <nav
        aria-label="Primary"
        className="mx-auto max-w-[1280px] min-h-[54px] px-3 sm:px-4 rounded-full glass flex items-center justify-between gap-2"
      >
        <Link
          href="/"
          className="inline-flex items-center gap-2 font-semibold text-[16px] tracking-[-0.02em] text-[var(--label)] rounded-full px-2 min-h-[44px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
        >
          <span className="w-7 h-7 rounded-[9px] bg-[var(--accent)] text-white inline-flex items-center justify-center shrink-0">
            <FileCheck2 className="w-4 h-4" aria-hidden="true" />
          </span>
          <span>BriefReady</span>
        </Link>

        <div className="flex items-center gap-1 sm:gap-1.5">
          <Link
            href="/dashboard"
            aria-label={dashboardLabel}
            className={`min-w-[44px] min-h-[44px] px-2.5 sm:px-3.5 rounded-full text-[14px] font-medium inline-flex items-center justify-center gap-1.5 transition-hig focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
              pathname === "/dashboard" || pathname.startsWith("/workspace") || pathname.startsWith("/request")
                ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                : "text-[var(--label-2)] hover:text-[var(--label)] hover:bg-[var(--separator)]"
            }`}
          >
            <LayoutGrid className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="sr-only sm:not-sr-only">{dashboardLabel}</span>
          </Link>

          <Link
            href="/settings"
            aria-label="Settings"
            className={`min-w-[44px] min-h-[44px] px-2.5 sm:px-3.5 rounded-full text-[14px] font-medium inline-flex items-center justify-center gap-1.5 transition-hig focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
              pathname === "/settings"
                ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                : "text-[var(--label-2)] hover:text-[var(--label)] hover:bg-[var(--separator)]"
            }`}
          >
            <Settings className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="sr-only sm:not-sr-only">Settings</span>
          </Link>

          {authReady && session ? (
            <div ref={menuRef} className="relative">
              <button
                type="button"
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                aria-label="Account menu"
                onClick={() => setMenuOpen((prev) => !prev)}
                className="min-h-[44px] px-3 rounded-full text-[13px] font-medium inline-flex items-center gap-1.5 bg-[var(--surface)] border border-[var(--separator-strong)] text-[var(--label)] hover:bg-[var(--surface-2)] transition-hig cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
              >
                <User
                  className="w-3.5 h-3.5 text-[var(--label-2)] shrink-0"
                  aria-hidden="true"
                />
                <span className="max-w-[92px] truncate">
                  {session.isGuest ? "Guest" : session.name}
                </span>
              </button>

              {menuOpen && (
                <div
                  role="menu"
                  aria-label="Account options"
                  className="absolute right-0 mt-2 w-[240px] sheet-surface rounded-[18px] p-2 z-50"
                >
                  <div className="px-3 py-2.5 border-b border-[var(--separator)]">
                    <p className="text-[14px] font-semibold text-[var(--label)] truncate">
                      {session.name}
                    </p>
                    <p className="text-[12px] text-[var(--label-2)] truncate">
                      {session.isGuest ? "Guest mode" : session.email}
                    </p>
                    <span className="mt-1.5 inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--accent-soft)] text-[var(--accent)]">
                      {role === "giver" ? "Task Giver" : "Task Doer"}
                    </span>
                  </div>

                  <div className="pt-1 space-y-0.5">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={handleToggleRole}
                      className="w-full min-h-[40px] px-3 rounded-[12px] text-[13px] font-medium text-[var(--label)] hover:bg-[var(--separator)] inline-flex items-center gap-2 transition-hig cursor-pointer"
                    >
                      <ArrowLeftRight className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
                      Switch to {role === "giver" ? "Task Doer" : "Task Giver"}
                    </button>
                    <Link
                      href="/settings"
                      role="menuitem"
                      onClick={() => setMenuOpen(false)}
                      className="w-full min-h-[40px] px-3 rounded-[12px] text-[13px] font-medium text-[var(--label)] hover:bg-[var(--separator)] inline-flex items-center gap-2 transition-hig"
                    >
                      <Settings className="w-4 h-4 text-[var(--label-2)]" aria-hidden="true" />
                      Preferences
                    </Link>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={handleSignOut}
                      className="w-full min-h-[40px] px-3 rounded-[12px] text-[13px] font-medium text-[var(--status-review-fg)] hover:bg-[var(--status-review-bg)] inline-flex items-center gap-2 transition-hig cursor-pointer"
                    >
                      <LogOut className="w-4 h-4" aria-hidden="true" />
                      Sign Out
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : !onSignInPage ? (
            <Link
              href="/signin"
              className="min-h-[44px] px-4 rounded-full text-[14px] font-medium inline-flex items-center bg-[var(--accent)] text-white hover:bg-[var(--accent-hover)] transition-hig focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            >
              Sign In
            </Link>
          ) : null}
        </div>
      </nav>
    </header>
  );
}
