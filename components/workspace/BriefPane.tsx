"use client";

import React, { useState } from "react";
import { Ban } from "lucide-react";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { BriefItemRow } from "@/components/workspace/BriefItemRow";
import type { BriefItem, ItemStatus } from "@/lib/types";

type BriefFilter = "all" | "open" | "confirmed";

const SECTION_ORDER: ItemStatus[] = [
  "needs_review",
  "unclear",
  "confirmed",
  "missing",
];

export function BriefPane({
  items,
  activeItemId,
  readOnly = false,
  onFocusQuote,
  onSaveEdit,
  onApplySuggestion,
  onMarkOutOfScope,
  onReset,
}: {
  items: BriefItem[];
  activeItemId: string | null;
  readOnly?: boolean;
  onFocusQuote: (itemId: string) => void;
  onSaveEdit: (itemId: string, nextValue: string, nextStatus: ItemStatus) => void;
  onApplySuggestion: (itemId: string, suggestion: string) => void;
  onMarkOutOfScope: (itemId: string) => void;
  onReset: (itemId: string) => void;
}) {
  const [filter, setFilter] = useState<BriefFilter>("all");

  const activeItems = items.filter((i) => !i.outOfScope);
  const openCount = activeItems.filter((i) => i.status !== "confirmed").length;
  const confirmedCount = activeItems.filter((i) => i.status === "confirmed").length;
  const outOfScopeItems = items.filter((i) => i.outOfScope);

  const visibleStatuses = SECTION_ORDER.filter((status) => {
    if (filter === "open") return status !== "confirmed";
    if (filter === "confirmed") return status === "confirmed";
    return true;
  });

  return (
    <div className="space-y-6 pb-12">
      {/* Compact filter bar */}
      <div className="flex items-center justify-between gap-3">
        <SegmentedControl<BriefFilter>
          ariaLabel="Filter brief items"
          value={filter}
          onChange={setFilter}
          options={[
            { value: "all", label: "All", count: activeItems.length },
            { value: "open", label: "Open", count: openCount },
            { value: "confirmed", label: "Confirmed", count: confirmedCount },
          ]}
        />
      </div>

      {/* Grouped hairline sections (empty sections hidden for zero clutter) */}
      {visibleStatuses.map((status) => {
        const sectionItems = activeItems.filter((i) => i.status === status);
        if (sectionItems.length === 0) return null;

        return (
          <section key={status} aria-label={status}>
            <div className="flex items-center gap-2 mb-2 px-1">
              <StatusBadge status={status} />
              <span className="text-[12.5px] font-medium text-[var(--label-3)] tabular-nums">
                {sectionItems.length}
              </span>
            </div>

            <div className="surface-card rounded-[16px] divide-y divide-[var(--separator)] overflow-hidden">
              {sectionItems.map((item) => (
                <BriefItemRow
                  key={item.id}
                  item={item}
                  highlighted={activeItemId === item.id}
                  readOnly={readOnly}
                  onFocusQuote={onFocusQuote}
                  onSaveEdit={onSaveEdit}
                  onApplySuggestion={onApplySuggestion}
                  onMarkOutOfScope={onMarkOutOfScope}
                  onReset={onReset}
                />
              ))}
            </div>
          </section>
        );
      })}

      {filter === "all" && outOfScopeItems.length > 0 && (
        <section aria-label="Out of Scope">
          <div className="flex items-center gap-2 mb-2 px-1">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[12px] font-semibold border border-[var(--separator)] bg-[var(--surface-inset)] text-[var(--label-2)]">
              <Ban className="w-3.5 h-3.5" aria-hidden="true" />
              Out of Scope
            </span>
            <span className="text-[12.5px] font-medium text-[var(--label-3)] tabular-nums">
              {outOfScopeItems.length}
            </span>
          </div>

          <div className="surface-card rounded-[16px] divide-y divide-[var(--separator)] overflow-hidden">
            {outOfScopeItems.map((item) => (
              <BriefItemRow
                key={item.id}
                item={item}
                highlighted={activeItemId === item.id}
                readOnly={readOnly}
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
