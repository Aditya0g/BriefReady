"use client";

import React, { useState } from "react";
import { CheckCircle2, HelpCircle, Send } from "lucide-react";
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

  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [notSureMap, setNotSureMap] = useState<Record<string, boolean>>({});
  const [savedOnce, setSavedOnce] = useState(false);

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
    setSavedOnce(true);
    setDrafts({});
    onOpenShareAnswers();
  };

  const handleChip = (item: BriefItem, option: string) => {
    if (CUSTOM_OPTION_PATTERN.test(option.trim())) {
      setNotSureMap((prev) => ({ ...prev, [item.id]: false }));
      const el = document.getElementById(`giver-input-${item.id}`);
      el?.focus();
      return;
    }
    setAnswer(item.id, option);
  };

  return (
    <div className="space-y-5 pb-32">
      {/* Confirmed summary */}
      <section aria-label="Confirmed details" className="surface-card rounded-[20px] p-5 sm:p-6">
        <h2 className="flex items-center gap-2 text-[17px] font-semibold text-[var(--label)] mb-1">
          <CheckCircle2
            className="w-5 h-5 text-[var(--status-confirmed-fg)]"
            aria-hidden="true"
          />
          <span>What’s Already Confirmed ({confirmedItems.length})</span>
        </h2>
        <p className="text-[13px] text-[var(--label-2)] mb-4">
          These details are locked in based on your original message or earlier answers.
        </p>

        {confirmedItems.length === 0 ? (
          <p className="text-[14px] text-[var(--label-3)] italic">
            No items are confirmed yet — answer the questions below to get started.
          </p>
        ) : (
          <div className="grid sm:grid-cols-2 gap-3">
            {confirmedItems.map((item) => (
              <div
                key={item.id}
                className="rounded-[14px] p-3.5 bg-[var(--surface-2)] border border-[var(--separator)]"
              >
                <p className="text-[12px] font-semibold uppercase tracking-[0.04em] text-[var(--label-3)]">
                  {item.dimension}
                </p>
                <p className="mt-1 text-[15px] font-medium text-[var(--label)]">
                  {item.value}
                </p>
                {item.quote && (
                  <p className="mt-1 text-[12px] font-mono text-[var(--label-2)]">
                    “{item.quote}”
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Answer Open Questions form */}
      <form
        onSubmit={handleSaveAndShare}
        className="surface-card rounded-[20px] p-5 sm:p-6 space-y-5"
      >
        <div>
          <h2 className="flex items-center gap-2 text-[17px] font-semibold text-[var(--label)]">
            <HelpCircle
              className="w-5 h-5 text-[var(--accent)]"
              aria-hidden="true"
            />
            <span>Answer Open Questions ({openItems.length})</span>
          </h2>
          <p className="mt-1 text-[13px] text-[var(--label-2)]">
            Pick an option, type your own answer, or choose “Not sure yet” — then send the answers link back.
          </p>
        </div>

        {openItems.length === 0 ? (
          <div className="rounded-[14px] p-6 bg-[var(--status-confirmed-bg)] border border-[var(--status-confirmed-border)] text-center">
            <p className="text-[15px] font-semibold text-[var(--status-confirmed-fg)]">
              All questions are answered!
            </p>
            <p className="mt-1 text-[13px] text-[var(--label-2)]">
              Share this aligned brief back with the person doing the task.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {openItems.map((item) => (
              <div
                key={item.id}
                className="rounded-[14px] p-4 bg-[var(--surface-2)] border border-[var(--separator)] space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor={`giver-input-${item.id}`}
                    className="text-[15px] font-semibold text-[var(--label)]"
                  >
                    {item.dimension}
                  </label>
                  <StatusBadge status={item.status} />
                </div>

                {item.quote && (
                  <p className="text-[13px] text-[var(--label-2)]">
                    You wrote: <span className="font-mono">“{item.quote}”</span>
                  </p>
                )}

                {item.reviewReason && (
                  <p className="text-[13px] text-[var(--status-review-fg)] bg-[var(--status-review-bg)] border border-[var(--status-review-border)] rounded-[10px] px-3 py-2">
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
                          className={`min-h-[38px] px-3.5 rounded-full text-[13px] font-medium border transition-hig cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
                            active
                              ? "bg-[var(--accent)] text-white border-transparent"
                              : "bg-[var(--surface)] text-[var(--label)] border-[var(--separator-strong)] hover:border-[var(--accent)]"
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
                      className={`min-h-[38px] px-3.5 rounded-full text-[13px] font-medium border transition-hig cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
                        notSureMap[item.id]
                          ? "bg-[var(--label)] text-[var(--bg)] border-transparent"
                          : "bg-[var(--surface)] text-[var(--label-2)] border-[var(--separator-strong)] hover:border-[var(--label)]"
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
                      : `Write your answer for ${item.dimension.toLowerCase()}…`
                  }
                />
              </div>
            ))}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--separator)]">
          <p className="text-[12px] text-[var(--label-2)]">
            {savedOnce
              ? "Saved! You can generate an updated link anytime."
              : "Any blank fields stay honestly marked “To be confirmed”."}
          </p>
          <Button type="submit" variant="primary">
            <Send className="w-4 h-4" aria-hidden="true" />
            Save &amp; Create Answers Link
          </Button>
        </div>
      </form>
    </div>
  );
}
