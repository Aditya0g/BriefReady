"use client";

import React from "react";
import { AlertTriangle, LocateFixed, ShieldAlert } from "lucide-react";
import type { Conflict } from "@/lib/types";

export function ConflictBanner({
  conflicts,
  onSelectQuote,
}: {
  conflicts: Conflict[];
  onSelectQuote?: (quote: string) => void;
}) {
  if (conflicts.length === 0) return null;

  return (
    <section
      aria-label="Conflicts and risk warnings"
      className="space-y-2.5"
    >
      {conflicts.map((conflict) => {
        const isRisk = conflict.severity === "risk";
        const Icon = isRisk ? ShieldAlert : AlertTriangle;
        return (
          <div
            key={conflict.id}
            role="alert"
            className="rounded-[16px] px-4 py-3.5 border flex items-start gap-3"
            style={{
              backgroundColor: isRisk
                ? "var(--status-review-bg)"
                : "var(--status-unclear-bg)",
              borderColor: isRisk
                ? "var(--status-review-border)"
                : "var(--status-unclear-border)",
              color: isRisk
                ? "var(--status-review-fg)"
                : "var(--status-unclear-fg)",
            }}
          >
            <Icon className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="text-[14px] font-semibold">
                {isRisk ? "Scope Risk Detected" : "Warning"}
              </p>
              <p className="text-[14px] mt-0.5 text-[var(--label)]">
                {conflict.message}
              </p>
              {conflict.quotes.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {conflict.quotes.map((q) =>
                    onSelectQuote ? (
                      <button
                        key={q}
                        type="button"
                        onClick={() => onSelectQuote(q)}
                        title="Jump to this quote in the source message"
                        className="inline-flex items-center gap-1 text-[12px] font-mono px-2.5 py-1 rounded-[8px] bg-[var(--surface)] border border-[var(--separator-strong)] text-[var(--label-2)] hover:text-[var(--accent)] hover:border-[var(--accent)] transition-hig cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                      >
                        <LocateFixed className="w-3 h-3 shrink-0" aria-hidden="true" />
                        “{q}”
                      </button>
                    ) : (
                      <span
                        key={q}
                        className="text-[12px] font-mono px-2 py-0.5 rounded-[6px] bg-[var(--surface)] border border-[var(--separator)] text-[var(--label-2)]"
                      >
                        “{q}”
                      </span>
                    )
                  )}
                </div>
              )}
            </div>
          </div>
        );
      })}
    </section>
  );
}
