"use client";

import React from "react";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { formatBlockingLabel } from "@/lib/types";

/**
 * Honest progress indicator — NEVER shows a fake readiness percentage.
 */
export function ProgressIndicator({ openCount }: { openCount: number }) {
  const clear = openCount === 0;
  return (
    <div
      role="status"
      aria-live="polite"
      className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border text-[13px] font-semibold whitespace-nowrap"
      style={{
        color: clear ? "var(--status-confirmed-fg)" : "var(--status-unclear-fg)",
        backgroundColor: clear
          ? "var(--status-confirmed-bg)"
          : "var(--status-unclear-bg)",
        borderColor: clear
          ? "var(--status-confirmed-border)"
          : "var(--status-unclear-border)",
      }}
    >
      {clear ? (
        <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
      ) : (
        <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
      )}
      <span>{formatBlockingLabel(openCount)}</span>
    </div>
  );
}
