"use client";

import React from "react";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { formatBlockingLabel } from "@/lib/types";

/**
 * Honest inline progress indicator — NEVER shows a fake readiness percentage.
 */
export function ProgressIndicator({ openCount }: { openCount: number }) {
  const clear = openCount === 0;
  return (
    <span
      role="status"
      aria-live="polite"
      className="inline-flex items-center gap-1.5 text-[13px] font-medium whitespace-nowrap"
      style={{
        color: clear ? "var(--status-confirmed-fg)" : "var(--status-unclear-fg)",
      }}
    >
      {clear ? (
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      ) : (
        <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      )}
      <span>{formatBlockingLabel(openCount)}</span>
    </span>
  );
}
