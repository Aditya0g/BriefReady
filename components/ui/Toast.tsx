"use client";

import React from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Info,
  ShieldAlert,
  X,
} from "lucide-react";

export interface ToastMessage {
  id: string;
  message: string;
  tone: "info" | "success" | "warning" | "error";
}

export function ToastContainer({
  toasts,
  onDismiss,
}: {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}) {
  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed top-20 right-4 z-[60] flex flex-col gap-2 w-[calc(100%-32px)] max-w-[360px] pointer-events-none"
      aria-live="polite"
      aria-atomic="false"
    >
      {toasts.map((t) => {
        const Icon =
          t.tone === "success"
            ? CheckCircle2
            : t.tone === "warning"
            ? AlertTriangle
            : t.tone === "error"
            ? ShieldAlert
            : Info;
        const iconColor =
          t.tone === "success"
            ? "var(--status-confirmed-fg)"
            : t.tone === "warning"
            ? "var(--status-unclear-fg)"
            : t.tone === "error"
            ? "var(--status-review-fg)"
            : "var(--accent)";

        return (
          <div
            key={t.id}
            role="status"
            className="pointer-events-auto glass rounded-[14px] px-4 py-3 flex items-center gap-3 text-[14px] text-[var(--label)]"
          >
            <Icon
              className="w-4 h-4 shrink-0"
              style={{ color: iconColor }}
              aria-hidden="true"
            />
            <span className="flex-1 leading-snug">{t.message}</span>
            <button
              type="button"
              onClick={() => onDismiss(t.id)}
              aria-label="Dismiss notification"
              className="p-1 rounded-full text-[var(--label-2)] hover:text-[var(--label)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
