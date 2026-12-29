"use client";

import React from "react";
import Link from "next/link";
import { RotateCcw, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/Button";

/**
 * In-place Apple HIG error boundary. Recovers cleanly without wiping local
 * auth state or forcing the user back to /signin.
 */
export default function GlobalRouteError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="flex-1 flex items-center justify-center px-4 py-20">
      <div className="surface-card rounded-[22px] p-8 max-w-[440px] w-full text-center space-y-4">
        <div className="w-11 h-11 rounded-[14px] bg-[var(--status-review-bg)] text-[var(--status-review-fg)] inline-flex items-center justify-center mx-auto">
          <ShieldAlert className="w-5 h-5" aria-hidden="true" />
        </div>
        <div className="space-y-1.5">
          <h1 className="text-[22px] font-semibold tracking-[-0.02em] text-[var(--label)]">
            Something interrupted this view
          </h1>
          <p className="text-[14px] text-[var(--label-2)]">
            {error.message || "Your session is still saved."}
          </p>
        </div>
        <div className="flex items-center justify-center gap-2.5 pt-2">
          <Button variant="primary" size="sm" onClick={() => reset()}>
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            Try Again
          </Button>
          <Link
            href="/dashboard"
            className="inline-flex items-center justify-center h-[36px] px-4 rounded-full border border-[var(--separator-strong)] text-[13.5px] font-medium text-[var(--label)] hover:bg-[var(--surface-2)] transition-hig"
          >
            Dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}
