"use client";

import React from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Info,
  ShieldAlert,
  X,
} from "lucide-react";

export interface ToastAction {
  label: string;
  onClick: () => void;
}

export interface ToastMessage {
  id: string;
  message: string;
  tone: "info" | "success" | "warning" | "error";
  action?: ToastAction;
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
      className="fixed bottom-24 left-1/2 -translate-x-1/2 sm:left-auto sm:translate-x-0 sm:right-5 z-[45] flex flex-col gap-2 w-[calc(100%-24px)] max-w-[380px] pointer-events-none"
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
            className="pointer-events-auto sheet-surface rounded-[16px] px-4 py-3 flex items-center gap-3 text-[14px] text-[var(--label)]"
          >
            <Icon
              className="w-4 h-4 shrink-0"
              style={{ color: iconColor }}
              aria-hidden="true"
            />
            <span className="flex-1 leading-snug">{t.message}</span>
            {t.action && (
              <button
                type="button"
                onClick={() => {
                  t.action?.onClick();
                  onDismiss(t.id);
                }}
                className="text-[13px] font-semibold text-[var(--accent)] px-2.5 py-1 rounded-full hover:bg-[var(--accent-soft)] transition-hig cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
              >
                {t.action.label}
              </button>
            )}
            <button
              type="button"
              onClick={() => onDismiss(t.id)}
              aria-label="Dismiss notification"
              className="min-w-[32px] min-h-[32px] rounded-full inline-flex items-center justify-center text-[var(--label-2)] hover:text-[var(--label)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
