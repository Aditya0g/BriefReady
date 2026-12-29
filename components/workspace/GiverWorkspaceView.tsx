"use client";

import React, { useState } from "react";
import { CheckCircle2, ChevronDown, ChevronUp, Send } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { StatusBadge } from "@/components/ui/StatusBadge";
import type { Brief, BriefItem } from "@/lib/types";

const CUSTOM_OPTION_PATTERN = /^(something else|other|custom)\.?$/i;

export function GiverWorkspaceView({
  brief,
  onSaveAnswers,
  onOpenShareAnswers,
}: {
  brief: Brief;
  onSaveAnswers: (answers: Record<string, { value: string; notSure?: boolean }>) => void;
  onOpenShareAnswers: () => void;
}) {
  const openItems = brief.items.filter(
    (i) => i.status !== "confirmed" && !i.outOfScope
  );
  const confirmedItems = brief.items.filter((i) => i.status === "confirmed");

  const [showConfirmed, setShowConfirmed] = useState(openItems.length === 0);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [notSureMap, setNotSureMap] = useState<Record<string, boolean>>({});

  const setAnswer = (itemId: string, val: string) => {
    setNotSureMap((prev) => ({ ...prev, [itemId]: false }));
    setDrafts((prev) => ({ ...prev, [itemId]: val }));
  };

  const handleSaveAndShare = (e: React.FormEvent) => {
    e.preventDefault();
    const payload: Record<string, { value: string; notSure?: boolean }> = {};
    for (const item of openItems) {
      if (notSureMap[item.id]) {
        payload[item.id] = { value: "To be confirmed", notSure: true };
      } else if (drafts[item.id]?.trim()) {
        payload[item.id] = { value: drafts[item.id].trim() };
      }
    }
    onSaveAnswers(payload);
    setDrafts({});
    onOpenShareAnswers();
  };

  const handleChip = (item: BriefItem, option: string) => {
    if (CUSTOM_OPTION_PATTERN.test(option.trim())) {
      setNotSureMap((prev) => ({ ...prev, [item.id]: false }));
      document.getElementById(`giver-input-${item.id}`)?.focus();
      return;
    }
    setAnswer(item.id, option);
  };

  return (
    <div className="max-w-[720px] mx-auto w-full space-y-5 pb-12">
      {/* Collapsible confirmed summary */}
      {confirmedItems.length > 0 && (
        <div className="surface-card rounded-[16px] overflow-hidden">
          <button
            type="button"
            onClick={() => setShowConfirmed((prev) => !prev)}
            aria-expanded={showConfirmed}
            className="w-full px-5 py-3.5 flex items-center justify-between gap-3 text-left cursor-pointer hover:bg-[var(--surface-2)] transition-hig"
          >
            <span className="inline-flex items-center gap-2 text-[14px] font-semibold text-[var(--label)]">
              <CheckCircle2
                className="w-4 h-4 text-[var(--status-confirmed-fg)]"
                aria-hidden="true"
              />
              Confirmed details ({confirmedItems.length})
            </span>
            {showConfirmed ? (
              <ChevronUp className="w-4 h-4 text-[var(--label-3)]" aria-hidden="true" />
            ) : (
              <ChevronDown className="w-4 h-4 text-[var(--label-3)]" aria-hidden="true" />
            )}
          </button>

          {showConfirmed && (
            <dl className="divide-y divide-[var(--separator)] border-t border-[var(--separator)]">
              {confirmedItems.map((item) => (
                <div
                  key={item.id}
                  className="px-5 py-3 flex flex-col sm:flex-row sm:items-baseline gap-1 sm:gap-4 text-[14px]"
                >
                  <dt className="sm:w-[140px] shrink-0 text-[13px] font-medium text-[var(--label-2)]">
                    {item.dimension}
                  </dt>
                  <dd className="text-[var(--label)]">{item.value}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      )}

      {/* Open questions clean hairline form */}
      <form
        onSubmit={handleSaveAndShare}
        className="surface-card rounded-[18px] overflow-hidden"
      >
        <div className="px-5 sm:px-6 py-4 border-b border-[var(--separator)]">
          <h2 className="text-[17px] font-semibold text-[var(--label)]">
            Open Questions ({openItems.length})
          </h2>
          <p className="mt-0.5 text-[13px] text-[var(--label-2)]">
            Answer what you can. Anything left blank stays “To be confirmed”.
          </p>
        </div>

        {openItems.length === 0 ? (
          <div className="px-6 py-10 text-center space-y-1">
            <CheckCircle2
              className="w-6 h-6 mx-auto text-[var(--status-confirmed-fg)] mb-2"
              aria-hidden="true"
            />
            <p className="text-[15px] font-semibold text-[var(--label)]">
              Everything is answered.
            </p>
            <p className="text-[13px] text-[var(--label-2)]">
              Share this aligned brief back with the person doing the task.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[var(--separator)]">
            {openItems.map((item) => (
              <div key={item.id} className="px-5 sm:px-6 py-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor={`giver-input-${item.id}`}
                    className="text-[14.5px] font-semibold text-[var(--label)]"
                  >
                    {item.dimension}
                  </label>
                  <StatusBadge status={item.status} />
                </div>

                {item.quote && (
                  <p className="text-[13px] text-[var(--label-2)] italic">
                    You wrote: “{item.quote}”
                  </p>
                )}

                {item.reviewReason && (
                  <p className="text-[12.5px] text-[var(--status-review-fg)]">
                    {item.reviewReason}
                  </p>
                )}

                {item.suggestions && item.suggestions.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {item.suggestions.map((opt) => {
                      const active = drafts[item.id] === opt && !notSureMap[item.id];
                      return (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => handleChip(item, opt)}
                          className={`min-h-[34px] px-3 rounded-full text-[12.5px] font-medium transition-hig cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
                            active
                              ? "bg-[var(--accent)] text-white"
                              : "bg-[var(--surface-inset)] text-[var(--label)] hover:bg-[var(--accent-soft)]"
                          }`}
                        >
                          {opt}
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      onClick={() => {
                        setNotSureMap((prev) => ({ ...prev, [item.id]: true }));
                        setDrafts((prev) => ({ ...prev, [item.id]: "" }));
                      }}
                      className={`min-h-[34px] px-3 rounded-full text-[12.5px] font-medium transition-hig cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
                        notSureMap[item.id]
                          ? "bg-[var(--label)] text-[var(--bg)]"
                          : "bg-[var(--surface-inset)] text-[var(--label-2)] hover:text-[var(--label)]"
                      }`}
                    >
                      Not sure yet
                    </button>
                  </div>
                )}

                <Input
                  id={`giver-input-${item.id}`}
                  value={notSureMap[item.id] ? "" : drafts[item.id] ?? ""}
                  onChange={(e) => setAnswer(item.id, e.target.value)}
                  placeholder={
                    notSureMap[item.id]
                      ? "Marked as To be confirmed"
                      : `Your answer for ${item.dimension.toLowerCase()}…`
                  }
                />
              </div>
            ))}
          </div>
        )}

        <div className="px-5 sm:px-6 py-4 border-t border-[var(--separator)] bg-[var(--surface-2)] flex justify-end">
          <Button type="submit" variant="primary">
            <Send className="w-4 h-4" aria-hidden="true" />
            Save &amp; Share Answers
          </Button>
        </div>
      </form>
    </div>
  );
}
