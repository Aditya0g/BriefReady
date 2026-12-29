"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Loader2, MessageSquareText, Reply, Sparkles } from "lucide-react";
import { buildHighlightSegments, type QuoteTarget } from "@/lib/highlight";
import { Textarea } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import type { BriefItem, ReplyEntry, SupersededQuote } from "@/lib/types";

export function SourcePane({
  sourceMessage,
  items,
  replies,
  supersededQuotes,
  activeItemId,
  onSelectMark,
  onAnalyzeNewMessage,
  reanalyzing = false,
}: {
  sourceMessage: string;
  items: BriefItem[];
  replies: ReplyEntry[];
  supersededQuotes?: Record<string, SupersededQuote>;
  activeItemId: string | null;
  onSelectMark: (itemId: string) => void;
  onAnalyzeNewMessage?: (text: string) => Promise<void>;
  reanalyzing?: boolean;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [freshText, setFreshText] = useState("");
  const [freshError, setFreshError] = useState<string | null>(null);

  const originalTargets = useMemo<QuoteTarget[]>(() => {
    const active = items
      .filter((i) => i.quote && i.quoteSource !== "reply")
      .map((i) => ({
        id: i.id,
        quote: i.quote as string,
        status: i.status,
        label: i.dimension,
      }));

    // Keep superseded original quotes highlighted so the audit trail never disappears
    const superseded = Object.entries(supersededQuotes ?? {}).map(
      ([itemId, entry]) => {
        const match = items.find((i) => i.id === itemId);
        return {
          id: itemId,
          quote: entry.oldQuote,
          status: match?.status ?? "needs_review",
          superseded: true,
          label: `${match?.dimension ?? "Field"} (updated by reply)`,
        };
      }
    );

    return [...active, ...superseded];
  }, [items, supersededQuotes]);

  const replyTargets = useMemo<QuoteTarget[]>(
    () =>
      items
        .filter((i) => i.quote && i.quoteSource === "reply")
        .map((i) => ({
          id: i.id,
          quote: i.quote as string,
          status: i.status,
          label: i.dimension,
        })),
    [items]
  );

  const segments = useMemo(
    () => buildHighlightSegments(sourceMessage, originalTargets),
    [sourceMessage, originalTargets]
  );

  useEffect(() => {
    if (!activeItemId || !containerRef.current) return;
    const marks = Array.from(
      containerRef.current.querySelectorAll<HTMLElement>("[data-quote-ids]")
    );
    const matching = marks.filter((el) =>
      (el.getAttribute("data-quote-ids") ?? "").split(" ").includes(activeItemId)
    );
    if (matching.length > 0) {
      matching[0].scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [activeItemId]);

  const markBg = (status?: BriefItem["status"], superseded?: boolean) => {
    if (superseded) return "var(--mark-superseded)";
    if (status === "confirmed") return "var(--mark-confirmed)";
    if (status === "needs_review") return "var(--mark-review)";
    return "var(--mark-unclear)";
  };

  const handleMarkKeyDown = (
    e: React.KeyboardEvent<HTMLElement>,
    itemId: string
  ) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onSelectMark(itemId);
    }
  };

  const handleFreshSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = freshText.trim();
    if (cleaned.length < 3) {
      setFreshError("Please paste a client message first.");
      return;
    }
    setFreshError(null);
    await onAnalyzeNewMessage?.(cleaned);
    setFreshText("");
  };

  return (
    <section
      ref={containerRef}
      aria-label="Original source message"
      className="surface-card rounded-[20px] p-5 sm:p-6 flex flex-col gap-5 lg:sticky lg:top-[86px] lg:max-h-[calc(100vh-196px)] lg:overflow-y-auto"
    >
      <div className="flex items-center justify-between gap-2 border-b border-[var(--separator)] pb-3">
        <div className="flex items-center gap-2">
          <MessageSquareText
            className="w-4 h-4 text-[var(--label-2)]"
            aria-hidden="true"
          />
          <h2 className="text-[15px] font-semibold text-[var(--label)]">
            Source Client Message
          </h2>
        </div>
        <span className="text-[12px] text-[var(--label-3)]">
          Preserved verbatim
        </span>
      </div>

      {sourceMessage.trim().length === 0 ? (
        <form onSubmit={handleFreshSubmit} className="space-y-3">
          <p className="text-[14px] text-[var(--label-2)]">
            This workspace is empty. Paste a new client message below to analyze it right here.
          </p>
          <Textarea
            rows={5}
            aria-label="New client message"
            placeholder="Paste WhatsApp, email, or DM text exactly as received…"
            value={freshText}
            onChange={(e) => setFreshText(e.target.value)}
            disabled={reanalyzing}
          />
          {freshError && (
            <p className="text-[13px] text-[var(--status-review-fg)]">
              {freshError}
            </p>
          )}
          <Button type="submit" variant="primary" size="sm" disabled={reanalyzing}>
            {reanalyzing ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                Analyzing…
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" aria-hidden="true" />
                Analyze Message
              </>
            )}
          </Button>
        </form>
      ) : (
        <>
          <div className="text-[16px] leading-[1.72] text-[var(--label)] whitespace-pre-wrap break-words font-normal">
            {segments.map((seg, idx) => {
              if (!seg.isHighlight || seg.itemIds.length === 0) {
                return <React.Fragment key={idx}>{seg.text}</React.Fragment>;
              }
              const isActive =
                activeItemId !== null && seg.itemIds.includes(activeItemId);
              const primaryTargetId = isActive
                ? activeItemId!
                : seg.itemIds[0];
              const tooltip = seg.superseded
                ? `${seg.labels.join(", ")} — replaced by reply`
                : `Jump to ${seg.labels.join(", ") || "field"}`;

              return (
                <mark
                  key={`${primaryTargetId}-${idx}`}
                  role="button"
                  tabIndex={0}
                  data-quote-ids={seg.itemIds.join(" ")}
                  aria-label={tooltip}
                  title={tooltip}
                  onClick={() => onSelectMark(primaryTargetId)}
                  onKeyDown={(e) => handleMarkKeyDown(e, primaryTargetId)}
                  className={`rounded-[5px] px-0.5 py-0.5 text-[var(--label)] cursor-pointer transition-hig focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
                    isActive ? "quote-active" : ""
                  } ${
                    seg.superseded
                      ? "underline decoration-dashed decoration-[var(--label-3)] underline-offset-4"
                      : ""
                  }`}
                  style={{ backgroundColor: markBg(seg.status, seg.superseded) }}
                >
                  {seg.text}
                </mark>
              );
            })}
          </div>

          {/* Legend */}
          <div className="flex flex-wrap items-center gap-3 pt-3 border-t border-[var(--separator)] text-[12px] text-[var(--label-2)]">
            <span className="inline-flex items-center gap-1.5">
              <span
                className="w-3 h-3 rounded-[4px]"
                style={{ backgroundColor: "var(--mark-confirmed)" }}
              />
              Confirmed
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className="w-3 h-3 rounded-[4px]"
                style={{ backgroundColor: "var(--mark-unclear)" }}
              />
              Unclear
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className="w-3 h-3 rounded-[4px]"
                style={{ backgroundColor: "var(--mark-review)" }}
              />
              Needs review
            </span>
            {Object.keys(supersededQuotes ?? {}).length > 0 && (
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="w-3 h-3 rounded-[4px] border border-dashed border-[var(--label-3)]"
                  style={{ backgroundColor: "var(--mark-superseded)" }}
                />
                Updated by reply
              </span>
            )}
          </div>
        </>
      )}

      {/* Replies history */}
      {replies.length > 0 && (
        <div className="pt-4 border-t border-[var(--separator)] space-y-4">
          <div className="flex items-center gap-2 text-[13px] font-semibold text-[var(--label-2)]">
            <Reply className="w-4 h-4" aria-hidden="true" />
            <span>Client Replies ({replies.length})</span>
          </div>
          {replies.map((reply, idx) => {
            const replySegs = buildHighlightSegments(reply.text, replyTargets);
            return (
              <div
                key={reply.id}
                className="rounded-[14px] p-4 bg-[var(--surface-2)] border border-[var(--separator)]"
              >
                <div className="flex items-center justify-between gap-2 text-[12px] text-[var(--label-3)] mb-2">
                  <span>Reply #{idx + 1}</span>
                  <span>{new Date(reply.at).toLocaleString()}</span>
                </div>
                <p className="text-[14px] leading-[1.6] text-[var(--label)] whitespace-pre-wrap break-words">
                  {replySegs.map((seg, i) => {
                    if (!seg.isHighlight || seg.itemIds.length === 0) {
                      return <React.Fragment key={i}>{seg.text}</React.Fragment>;
                    }
                    const isActive =
                      activeItemId !== null && seg.itemIds.includes(activeItemId);
                    const targetId = isActive ? activeItemId! : seg.itemIds[0];
                    return (
                      <mark
                        key={`${targetId}-r-${i}`}
                        role="button"
                        tabIndex={0}
                        data-quote-ids={seg.itemIds.join(" ")}
                        aria-label={`Jump to ${seg.labels.join(", ") || "field"}`}
                        onClick={() => onSelectMark(targetId)}
                        onKeyDown={(e) => handleMarkKeyDown(e, targetId)}
                        className={`rounded-[5px] px-0.5 py-0.5 text-[var(--label)] cursor-pointer transition-hig focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
                          isActive ? "quote-active" : ""
                        }`}
                        style={{ backgroundColor: markBg(seg.status, false) }}
                      >
                        {seg.text}
                      </mark>
                    );
                  })}
                </p>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
