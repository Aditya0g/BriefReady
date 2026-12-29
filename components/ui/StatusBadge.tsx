"use client";

import React from "react";
import {
  AlertTriangle,
  CheckCircle2,
  HelpCircle,
  ShieldAlert,
} from "lucide-react";
import type { ItemStatus } from "@/lib/types";

export const STATUS_META: Record<
  ItemStatus,
  {
    label: string;
    Icon: typeof CheckCircle2;
    fg: string;
    bg: string;
    border: string;
  }
> = {
  confirmed: {
    label: "Confirmed",
    Icon: CheckCircle2,
    fg: "var(--status-confirmed-fg)",
    bg: "var(--status-confirmed-bg)",
    border: "var(--status-confirmed-border)",
  },
  unclear: {
    label: "Unclear",
    Icon: HelpCircle,
    fg: "var(--status-unclear-fg)",
    bg: "var(--status-unclear-bg)",
    border: "var(--status-unclear-border)",
  },
  missing: {
    label: "Missing",
    Icon: AlertTriangle,
    fg: "var(--status-missing-fg)",
    bg: "var(--status-missing-bg)",
    border: "var(--status-missing-border)",
  },
  needs_review: {
    label: "Needs Review",
    Icon: ShieldAlert,
    fg: "var(--status-review-fg)",
    bg: "var(--status-review-bg)",
    border: "var(--status-review-border)",
  },
};

export function StatusBadge({
  status,
  className = "",
}: {
  status: ItemStatus;
  className?: string;
}) {
  const { label, Icon, fg, bg, border } = STATUS_META[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[12px] font-semibold tracking-[-0.005em] whitespace-nowrap border ${className}`}
      style={{ color: fg, backgroundColor: bg, borderColor: border }}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}
