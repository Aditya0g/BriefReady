"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Loader2, LogIn } from "lucide-react";
import { useApp } from "@/components/AppProvider";

export function AuthGuard({ children }: { children: React.ReactNode }) {
  const { session, authReady } = useApp();
  const router = useRouter();
  const pathname = usePathname();

  const nextUrl = pathname && pathname !== "/signin" ? pathname : "/dashboard";
  const signInHref = `/signin?next=${encodeURIComponent(nextUrl)}`;

  useEffect(() => {
    if (authReady && !session) {
      router.replace(signInHref);
    }
  }, [authReady, session, router, signInHref]);

  if (!authReady) {
    return (
      <div className="flex-1 flex items-center justify-center p-12 text-[var(--label-2)]">
        <div className="flex items-center gap-2.5 text-[15px]">
          <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
          <span>Loading workspace…</span>
        </div>
      </div>
    );
  }

  if (!session) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center px-4 py-16 text-center gap-4">
        <p className="text-[16px] font-medium text-[var(--label)]">
          Sign in to access this workspace
        </p>
        <p className="text-[14px] text-[var(--label-2)]">
          Redirecting you to sign in…
        </p>
        <Link
          href={signInHref}
          className="inline-flex items-center gap-2 min-h-[44px] px-5 rounded-full bg-[var(--accent)] text-[var(--on-accent)] font-medium text-[15px] hover:bg-[var(--accent-hover)] transition-hig focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
        >
          <LogIn className="w-4 h-4" aria-hidden="true" />
          Continue to Sign In
        </Link>
      </div>
    );
  }

  return <>{children}</>;
}
