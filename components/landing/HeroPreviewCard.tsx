"use client";

import React, { useState } from "react";
import { AlertTriangle, CheckCircle2, HelpCircle, Quote } from "lucide-react";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { StatusBadge } from "@/components/ui/StatusBadge";

type PreviewTab = "unclear" | "missing" | "confirmed";

const SOURCE = "Build a modern website quickly.";

interface PreviewEntry {
  id: string;
  dimension: string;
  value: string;
  quote: string | null;
  status: PreviewTab;
  suggestions?: string[];
}

// Matches CORE_DIMENSIONS.Website (11 blocking questions open: 2 Unclear + 9 Missing)
const PREVIEW_ITEMS: PreviewEntry[] = [
  {
    id: "p-goal",
    dimension: "Goal",
    value: 'Style described as "modern website" — aesthetic references missing',
    quote: "modern website",
    status: "unclear",
    suggestions: ["Minimal & clean", "Bold & editorial", "Share 2–3 reference sites"],
  },
  {
    id: "p-timeline",
    dimension: "Timeline",
    value: 'Requested "quickly" — exact date unclear',
    quote: "quickly",
    status: "unclear",
    suggestions: ["1 week", "2–3 weeks", "A fixed calendar date"],
  },
  { id: "p-audience", dimension: "Audience", value: "To be confirmed", quote: null, status: "missing" },
  { id: "p-budget", dimension: "Budget", value: "To be confirmed", quote: null, status: "missing" },
  { id: "p-deliverables", dimension: "Deliverables", value: "To be confirmed", quote: null, status: "missing" },
  { id: "p-decision", dimension: "Decision-maker", value: "To be confirmed", quote: null, status: "missing" },
  { id: "p-pages", dimension: "Pages", value: "To be confirmed", quote: null, status: "missing" },
  { id: "p-content", dimension: "Content Source", value: "To be confirmed", quote: null, status: "missing" },
  { id: "p-login", dimension: "Login/Accounts", value: "To be confirmed", quote: null, status: "missing" },
  { id: "p-payments", dimension: "Payments", value: "To be confirmed", quote: null, status: "missing" },
  { id: "p-hosting", dimension: "Hosting/Domain", value: "To be confirmed", quote: null, status: "missing" },
];

function renderHighlighted(source: string, activeQuote: string | null, tab: PreviewTab) {
  if (!activeQuote) return source;
  const idx = source.indexOf(activeQuote);
  if (idx === -1) return source;
  const bg = tab === "confirmed" ? "var(--mark-confirmed)" : "var(--mark-unclear)";
  return (
    <>
      {source.slice(0, idx)}
      <mark
        className="rounded-[6px] px-1 py-0.5 text-[var(--label)] transition-hig quote-active"
        style={{ backgroundColor: bg }}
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
    <div className="surface-card rounded-[24px] overflow-hidden max-w-[920px] mx-auto w-full text-left">
      <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-b border-[var(--separator)] bg-[var(--surface-2)]">
        <div className="flex items-center gap-2 text-[13px] font-medium text-[var(--label-2)]">
          <Quote className="w-4 h-4" aria-hidden="true" />
          <span>Interactive Preview · Website</span>
        </div>
        <div className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[var(--status-unclear-fg)]">
          <AlertTriangle className="w-4 h-4" aria-hidden="true" />
          <span>11 blocking questions open</span>
        </div>
      </div>

      <div className="grid md:grid-cols-12">
        <div className="md:col-span-5 p-6 border-b md:border-b-0 md:border-r border-[var(--separator)]">
          <p className="text-[12px] font-semibold uppercase tracking-[0.06em] text-[var(--label-3)] mb-3">
            Source Client Message
          </p>
          <p className="text-[22px] font-medium leading-[1.35] tracking-[-0.02em] text-[var(--label)]">
            “{renderHighlighted(SOURCE, hoveredQuote, tab)}”
          </p>
          <p className="mt-4 text-[13px] text-[var(--label-2)]">
            Hover or focus an item on the right to highlight the exact client words it came from.
          </p>
        </div>

        <div className="md:col-span-7 p-6">
          <div className="mb-4">
            <SegmentedControl<PreviewTab>
              ariaLabel="Filter preview brief items"
              value={tab}
              onChange={(next) => {
                setTab(next);
                const firstWithQuote = PREVIEW_ITEMS.find(
                  (i) => i.status === next && i.quote
                );
                setHoveredQuote(firstWithQuote?.quote ?? null);
              }}
              options={[
                { value: "unclear", label: "Unclear", count: 2 },
                { value: "missing", label: "Missing", count: 9 },
                { value: "confirmed", label: "Confirmed", count: 0 },
              ]}
            />
          </div>

          {filtered.length === 0 ? (
            <div className="rounded-[14px] border border-dashed border-[var(--separator-strong)] p-6 text-center">
              <CheckCircle2
                className="w-6 h-6 mx-auto text-[var(--label-3)] mb-2"
                aria-hidden="true"
              />
              <p className="text-[15px] font-medium text-[var(--label)]">
                Nothing is confirmed yet.
              </p>
              <p className="mt-1 text-[13px] text-[var(--label-2)]">
                BriefReady refuses to guess details from a vague five-word message.
              </p>
            </div>
          ) : (
            <ul className="space-y-2.5 max-h-[340px] overflow-y-auto pr-1">
              {filtered.map((item) => (
                <li
                  key={item.id}
                  onMouseEnter={() => setHoveredQuote(item.quote)}
                  onFocus={() => setHoveredQuote(item.quote)}
                  tabIndex={item.quote ? 0 : undefined}
                  className={`rounded-[14px] p-3.5 border border-[var(--separator)] bg-[var(--surface-2)] transition-hig ${
                    item.quote
                      ? "hover:border-[var(--accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                      : ""
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                    <span className="text-[14px] font-semibold text-[var(--label)]">
                      {item.dimension}
                    </span>
                    <StatusBadge status={item.status} />
                  </div>
                  <p className={`text-[14px] ${item.status === "missing" ? "text-[var(--label-3)] italic" : "text-[var(--label-2)]"}`}>
                    {item.value}
                  </p>
                  {item.quote && (
                    <p className="mt-1.5 text-[12px] text-[var(--label-2)] font-mono">
                      Quote: “{item.quote}”
                    </p>
                  )}
                  {item.suggestions && (
                    <p className="mt-2 text-[12px] text-[var(--label-3)] inline-flex items-center gap-1.5 flex-wrap">
                      <HelpCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>Example options: {item.suggestions.join(" · ")}</span>
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
