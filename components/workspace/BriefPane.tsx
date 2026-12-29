"use client";

import React from "react";
import { Ban } from "lucide-react";
import { STATUS_META } from "@/components/ui/StatusBadge";
import { BriefItemRow } from "@/components/workspace/BriefItemRow";
import type { BriefItem, ItemStatus } from "@/lib/types";

const SECTION_ORDER: Array<{
  status: ItemStatus;
  title: string;
  subtitle: string;
}> = [
  {
    status: "confirmed",
    title: "Confirmed",
    subtitle: "Directly stated by the client with verified verbatim quote proof.",
  },
  {
    status: "unclear",
    title: "Unclear",
    subtitle: "Mentioned vaguely — clarify with the client before quoting.",
  },
  {
    status: "needs_review",
    title: "Needs Review",
    subtitle: "Contains negation, hedging, or failed quote verification.",
  },
  {
    status: "missing",
    title: "Missing",
    subtitle: "Not stated anywhere in the message — strictly marked To be confirmed.",
  },
];

export function BriefPane({
  items,
  activeItemId,
  onFocusQuote,
  onSaveEdit,
  onApplySuggestion,
  onMarkOutOfScope,
  onReset,
}: {
  items: BriefItem[];
  activeItemId: string | null;
  onFocusQuote: (itemId: string) => void;
  onSaveEdit: (itemId: string, nextValue: string, nextStatus: ItemStatus) => void;
  onApplySuggestion: (itemId: string, suggestion: string) => void;
  onMarkOutOfScope: (itemId: string) => void;
  onReset: (itemId: string) => void;
}) {
  const outOfScopeItems = items.filter((i) => i.outOfScope);

  return (
    <div className="space-y-5 pb-32">
      {SECTION_ORDER.map(({ status, title, subtitle }) => {
        const sectionItems = items.filter(
          (i) => i.status === status && !i.outOfScope
        );
        const { Icon, fg } = STATUS_META[status];
        return (
          <section
            key={status}
            aria-label={title}
            className="surface-card rounded-[20px] p-5"
          >
            <div className="flex items-start justify-between gap-3 mb-3.5">
              <div>
                <h3 className="flex items-center gap-2 text-[16px] font-semibold text-[var(--label)]">
                  <Icon
                    className="w-4 h-4 shrink-0"
                    style={{ color: fg }}
                    aria-hidden="true"
                  />
                  <span>{title}</span>
                  <span className="text-[13px] font-medium text-[var(--label-3)] tabular-nums">
                    ({sectionItems.length})
                  </span>
                </h3>
                <p className="mt-0.5 text-[13px] text-[var(--label-2)]">
                  {subtitle}
                </p>
              </div>
            </div>

            {sectionItems.length === 0 ? (
              <p className="text-[13px] text-[var(--label-3)] italic py-2">
                No items in {title.toLowerCase()}.
              </p>
            ) : (
              <div className="space-y-2.5">
                {sectionItems.map((item) => (
                  <BriefItemRow
                    key={item.id}
                    item={item}
                    highlighted={activeItemId === item.id}
                    onFocusQuote={onFocusQuote}
                    onSaveEdit={onSaveEdit}
                    onApplySuggestion={onApplySuggestion}
                    onMarkOutOfScope={onMarkOutOfScope}
                    onReset={onReset}
                  />
                ))}
              </div>
            )}
          </section>
        );
      })}

      {outOfScopeItems.length > 0 && (
        <section
          aria-label="Out of Scope"
          className="surface-card rounded-[20px] p-5"
        >
          <div className="mb-3.5">
            <h3 className="flex items-center gap-2 text-[16px] font-semibold text-[var(--label)]">
              <Ban className="w-4 h-4 text-[var(--label-2)]" aria-hidden="true" />
              <span>Out of Scope</span>
              <span className="text-[13px] font-medium text-[var(--label-3)] tabular-nums">
                ({outOfScopeItems.length})
              </span>
            </h3>
            <p className="mt-0.5 text-[13px] text-[var(--label-2)]">
              Explicitly excluded from this project. Use Reset to bring any item back.
            </p>
          </div>
          <div className="space-y-2.5">
            {outOfScopeItems.map((item) => (
              <BriefItemRow
                key={item.id}
                item={item}
                highlighted={activeItemId === item.id}
                onFocusQuote={onFocusQuote}
                onSaveEdit={onSaveEdit}
                onApplySuggestion={onApplySuggestion}
                onMarkOutOfScope={onMarkOutOfScope}
                onReset={onReset}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
