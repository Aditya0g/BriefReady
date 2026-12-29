"use client";

import React from "react";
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
  onReject,
  onReset,
}: {
  items: BriefItem[];
  activeItemId: string | null;
  onFocusQuote: (itemId: string) => void;
  onSaveEdit: (itemId: string, nextValue: string, nextStatus: ItemStatus) => void;
  onReject: (itemId: string) => void;
  onReset: (itemId: string) => void;
}) {
  return (
    <div className="space-y-5 pb-28">
      {SECTION_ORDER.map(({ status, title, subtitle }) => {
        const sectionItems = items.filter((i) => i.status === status);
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
                    onReject={onReject}
                    onReset={onReset}
                  />
                ))}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
