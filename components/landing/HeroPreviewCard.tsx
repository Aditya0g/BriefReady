"use client";

import React, { useState } from "react";
import { AlertTriangle, CornerDownRight } from "lucide-react";
import { SegmentedControl } from "@/components/ui/SegmentedControl";

type PreviewTab = "unclear" | "missing";

const SOURCE = "Build a modern website quickly.";

const PREVIEW_ITEMS = [
  {
    id: "p-goal",
    dimension: "Goal",
    value: "Style described as “modern website” — references missing",
    quote: "modern website",
    status: "unclear" as const,
  },
  {
    id: "p-timeline",
    dimension: "Timeline",
    value: "Requested “quickly” — exact date unclear",
    quote: "quickly",
    status: "unclear" as const,
  },
  { id: "p-audience", dimension: "Audience", value: "To be confirmed", quote: null, status: "missing" as const },
  { id: "p-budget", dimension: "Budget", value: "To be confirmed", quote: null, status: "missing" as const },
  { id: "p-deliverables", dimension: "Deliverables", value: "To be confirmed", quote: null, status: "missing" as const },
  { id: "p-decision", dimension: "Decision-maker", value: "To be confirmed", quote: null, status: "missing" as const },
  { id: "p-pages", dimension: "Pages", value: "To be confirmed", quote: null, status: "missing" as const },
  { id: "p-content", dimension: "Content Source", value: "To be confirmed", quote: null, status: "missing" as const },
  { id: "p-login", dimension: "Login/Accounts", value: "To be confirmed", quote: null, status: "missing" as const },
  { id: "p-payments", dimension: "Payments", value: "To be confirmed", quote: null, status: "missing" as const },
  { id: "p-hosting", dimension: "Hosting/Domain", value: "To be confirmed", quote: null, status: "missing" as const },
];

function renderHighlighted(source: string, activeQuote: string | null) {
  if (!activeQuote) return source;
  const idx = source.indexOf(activeQuote);
  if (idx === -1) return source;
  return (
    <>
      {source.slice(0, idx)}
      <mark
        className="rounded-[4px] px-0.5 text-[var(--label)] transition-hig quote-active"
        style={{
          backgroundColor: "var(--mark-unclear)",
          borderBottom: "1.5px solid var(--mark-unclear-line)",
        }}
      >
        {activeQuote}
      </mark>
      {source.slice(idx + activeQuote.length)}
    </>
  );
}

export function HeroPreviewCard() {
  const [tab, setTab] = useState<PreviewTab>("unclear");
  const [hoveredQuote, setHoveredQuote] = useState<string | null>("modern website");

  const filtered = PREVIEW_ITEMS.filter((item) => item.status === tab);

  return (
    <div className="surface-card rounded-[20px] overflow-hidden max-w-[860px] mx-auto w-full text-left">
      <div className="grid md:grid-cols-12">
        <div className="md:col-span-5 p-6 sm:p-7 border-b md:border-b-0 md:border-r border-[var(--separator)] flex flex-col justify-between gap-6">
          <div>
            <p className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-[var(--label-3)] mb-3">
              Client Message
            </p>
            <p className="text-[22px] font-medium leading-[1.4] tracking-[-0.02em] text-[var(--label)]">
              “{renderHighlighted(SOURCE, hoveredQuote)}”
            </p>
          </div>
          <p className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[var(--status-unclear-fg)]">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            11 blocking questions open
          </p>
        </div>

        <div className="md:col-span-7 flex flex-col">
          <div className="px-5 py-3.5 border-b border-[var(--separator)] flex items-center justify-between gap-3">
            <SegmentedControl<PreviewTab>
              ariaLabel="Filter preview brief items"
              value={tab}
              onChange={(next) => {
                setTab(next);
                const first = PREVIEW_ITEMS.find((i) => i.status === next && i.quote);
                setHoveredQuote(first?.quote ?? null);
              }}
              options={[
                { value: "unclear", label: "Unclear", count: 2 },
                { value: "missing", label: "Missing", count: 9 },
              ]}
            />
          </div>

          <ul className="divide-y divide-[var(--separator)] max-h-[280px] overflow-y-auto">
            {filtered.map((item) => (
              <li
                key={item.id}
                onMouseEnter={() => setHoveredQuote(item.quote)}
                onFocus={() => setHoveredQuote(item.quote)}
                tabIndex={item.quote ? 0 : undefined}
                className={`px-5 py-3.5 flex items-start gap-4 transition-hig ${
                  item.quote
                    ? "hover:bg-[var(--surface-2)] focus-visible:outline-none focus-visible:bg-[var(--accent-soft)]"
                    : ""
                }`}
              >
                <span className="w-[108px] shrink-0 text-[12.5px] font-medium text-[var(--label-2)] pt-0.5">
                  {item.dimension}
                </span>
                <div className="min-w-0 flex-1">
                  <p
                    className={`text-[14px] leading-snug ${
                      item.status === "missing"
                        ? "text-[var(--label-3)]"
                        : "text-[var(--label)]"
                    }`}
                  >
                    {item.value}
                  </p>
                  {item.quote && (
                    <p className="mt-1 inline-flex items-center gap-1 text-[12.5px] text-[var(--label-2)] italic">
                      <CornerDownRight className="w-3 h-3 opacity-60" aria-hidden="true" />
                      “{item.quote}”
                    </p>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
