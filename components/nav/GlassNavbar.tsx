"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { FileCheck2, LayoutGrid, Settings, User } from "lucide-react";
import { useApp } from "@/components/AppProvider";

export function GlassNavbar() {
  const pathname = usePathname();
  const { session, authReady } = useApp();

  const navItems = [
    { href: "/dashboard", label: "Dashboard", Icon: LayoutGrid },
    { href: "/settings", label: "Settings", Icon: Settings },
  ];

  return (
    <header className="sticky top-0 z-40 px-3 sm:px-6 pt-2.5 pb-1">
      <nav
        aria-label="Primary"
        className="mx-auto max-w-[1280px] h-[54px] px-4 rounded-full glass flex items-center justify-between gap-3"
      >
        <Link
          href="/"
          className="inline-flex items-center gap-2 font-semibold text-[16px] tracking-[-0.02em] text-[var(--label)] rounded-full px-2 py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
        >
          <span className="w-7 h-7 rounded-[9px] bg-[var(--accent)] text-white inline-flex items-center justify-center shrink-0">
            <FileCheck2 className="w-4 h-4" aria-hidden="true" />
          </span>
          <span>BriefReady</span>
        </Link>

        <div className="flex items-center gap-1 sm:gap-2">
          {navItems.map(({ href, label, Icon }) => {
            const active =
              pathname === href || pathname.startsWith(`${href}/`);
            return (
              <Link
                key={href}
                href={href}
                className={`min-h-[38px] px-3 rounded-full text-[14px] font-medium inline-flex items-center gap-1.5 transition-hig focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
                  active
                    ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                    : "text-[var(--label-2)] hover:text-[var(--label)] hover:bg-[var(--separator)]"
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline">{label}</span>
              </Link>
            );
          })}

          {authReady && session ? (
            <Link
              href="/settings"
              className="min-h-[38px] px-3 rounded-full text-[13px] font-medium inline-flex items-center gap-1.5 bg-[var(--surface)] border border-[var(--separator-strong)] text-[var(--label)] hover:bg-[var(--surface-2)] transition-hig focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
              title={`Signed in as ${session.email}`}
            >
              <User className="w-3.5 h-3.5 text-[var(--label-2)]" aria-hidden="true" />
              <span className="max-w-[110px] truncate">
                {session.isGuest ? "Guest" : session.name}
              </span>
            </Link>
          ) : (
            <Link
              href="/signin"
              className="min-h-[38px] px-4 rounded-full text-[14px] font-medium inline-flex items-center bg-[var(--accent)] text-white hover:bg-[var(--accent-hover)] transition-hig focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            >
              Sign In
            </Link>
          )}
        </div>
      </nav>
    </header>
  );
}
