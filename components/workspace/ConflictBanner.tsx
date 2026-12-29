"use client";

import React, { useState } from "react";
import { AlertTriangle, ChevronDown, ChevronUp, ShieldAlert } from "lucide-react";
import type { Conflict } from "@/lib/types";

/**
 * Single compact conflict strip — avoids stacking multiple tall red banners.
 */
export function ConflictBanner({
  conflicts,
  onSelectQuote,
}: {
  conflicts: Conflict[];
  onSelectQuote?: (quote: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  if (conflicts.length === 0) return null;

  const hasRisk = conflicts.some((c) => c.severity === "risk");
  const Icon = hasRisk ? ShieldAlert : AlertTriangle;
  const isSingle = conflicts.length === 1;

  const style = {
    backgroundColor: hasRisk
      ? "var(--status-review-bg)"
      : "var(--status-unclear-bg)",
    borderColor: hasRisk
      ? "var(--status-review-border)"
      : "var(--status-unclear-border)",
    color: hasRisk ? "var(--status-review-fg)" : "var(--status-unclear-fg)",
  };

  if (isSingle) {
    const c = conflicts[0];
    return (
      <div
        role="alert"
        className="rounded-[12px] px-4 py-2.5 border flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[13.5px]"
        style={style}
      >
        <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
        <p className="flex-1 min-w-[200px] text-[var(--label)]">
          <strong className="font-semibold" style={{ color: style.color }}>
            {hasRisk ? "Risk: " : "Note: "}
          </strong>
          {c.message}
        </p>
        {c.quotes.length > 0 && onSelectQuote && (
          <div className="flex flex-wrap items-center gap-2 text-[12px]">
            {c.quotes.slice(0, 3).map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => onSelectQuote(q)}
                className="underline decoration-dotted underline-offset-2 font-medium hover:opacity-80 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] rounded"
                style={{ color: style.color }}
              >
                “{q}”
              </button>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      role="alert"
      className="rounded-[12px] border overflow-hidden"
      style={style}
    >
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        aria-expanded={expanded}
        className="w-full px-4 py-2.5 flex items-center justify-between gap-3 text-left text-[13.5px] font-medium cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
      >
        <span className="inline-flex items-center gap-2">
          <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>
            <strong className="font-semibold">
              {conflicts.length} scope {hasRisk ? "risks" : "warnings"} detected
            </strong>
            <span className="hidden sm:inline text-[var(--label-2)] font-normal">
              {" "}
              — review before quoting
            </span>
          </span>
        </span>
        <span className="inline-flex items-center gap-1 text-[12.5px] font-semibold shrink-0">
          {expanded ? "Hide" : "Review"}
          {expanded ? (
            <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
          )}
        </span>
      </button>

      {expanded && (
        <ul className="px-4 pb-3 pt-1.5 border-t border-[var(--separator)] space-y-2 text-[13px] text-[var(--label)]">
          {conflicts.map((c) => (
            <li key={c.id} className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
              <span>• {c.message}</span>
              {c.quotes.length > 0 && onSelectQuote && (
                <span className="inline-flex flex-wrap items-center gap-2 text-[12px]">
                  {c.quotes.slice(0, 3).map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => onSelectQuote(q)}
                      className="underline decoration-dotted underline-offset-2 font-medium hover:opacity-80 cursor-pointer"
                      style={{ color: style.color }}
                    >
                      “{q}”
                    </button>
                  ))}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
