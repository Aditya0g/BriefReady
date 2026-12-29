"use client";

import React, { useEffect, useMemo, useRef } from "react";
import { MessageSquareText, Reply } from "lucide-react";
import { buildHighlightSegments } from "@/lib/highlight";
import type { BriefItem, ReplyEntry } from "@/lib/types";

export function SourcePane({
  sourceMessage,
  items,
  replies,
  activeItemId,
  onSelectMark,
}: {
  sourceMessage: string;
  items: BriefItem[];
  replies: ReplyEntry[];
  activeItemId: string | null;
  onSelectMark: (itemId: string) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);

  const originalTargets = useMemo(
    () =>
      items
        .filter((i) => i.quote && i.quoteSource !== "reply")
        .map((i) => ({ id: i.id, quote: i.quote as string, status: i.status })),
    [items]
  );

  const replyTargets = useMemo(
    () =>
      items
        .filter((i) => i.quote && i.quoteSource === "reply")
        .map((i) => ({ id: i.id, quote: i.quote as string, status: i.status })),
    [items]
  );

  const segments = useMemo(
    () => buildHighlightSegments(sourceMessage, originalTargets),
    [sourceMessage, originalTargets]
  );

  useEffect(() => {
    if (!activeItemId || !containerRef.current) return;
    const el = containerRef.current.querySelector<HTMLElement>(
      `[data-quote-id="${CSS.escape(activeItemId)}"]`
    );
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [activeItemId]);

  const markBg = (status?: BriefItem["status"]) =>
    status === "confirmed"
      ? "var(--mark-confirmed)"
      : status === "needs_review"
      ? "var(--mark-review)"
      : "var(--mark-unclear)";

  return (
    <section
      ref={containerRef}
      aria-label="Original source message"
      className="surface-card rounded-[20px] p-5 sm:p-6 flex flex-col gap-5 lg:sticky lg:top-[84px] lg:max-h-[calc(100vh-180px)] lg:overflow-y-auto"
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

      <div className="text-[16px] leading-[1.68] text-[var(--label)] whitespace-pre-wrap break-words font-normal">
        {sourceMessage.trim().length === 0 ? (
          <p className="text-[var(--label-3)] italic">Workspace is empty.</p>
        ) : (
          segments.map((seg, idx) =>
            seg.isHighlight && seg.itemId ? (
              <mark
                key={`${seg.itemId}-${idx}`}
                data-quote-id={seg.itemId}
                onClick={() => onSelectMark(seg.itemId!)}
                className={`rounded-[5px] px-0.5 py-0.5 text-[var(--label)] cursor-pointer transition-hig ${
                  activeItemId === seg.itemId ? "quote-active" : ""
                }`}
                style={{ backgroundColor: markBg(seg.status) }}
                title="Click to jump to brief field"
              >
                {seg.text}
              </mark>
            ) : (
              <React.Fragment key={idx}>{seg.text}</React.Fragment>
            )
          )
        )}
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-3 pt-3 border-t border-[var(--separator)] text-[12px] text-[var(--label-2)]">
        <span className="inline-flex items-center gap-1.5">
          <span
            className="w-3 h-3 rounded-[4px]"
            style={{ backgroundColor: "var(--mark-confirmed)" }}
          />
          Confirmed quote
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span
            className="w-3 h-3 rounded-[4px]"
            style={{ backgroundColor: "var(--mark-unclear)" }}
          />
          Unclear quote
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span
            className="w-3 h-3 rounded-[4px]"
            style={{ backgroundColor: "var(--mark-review)" }}
          />
          Needs review
        </span>
      </div>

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
                  {replySegs.map((seg, i) =>
                    seg.isHighlight && seg.itemId ? (
                      <mark
                        key={`${seg.itemId}-r-${i}`}
                        data-quote-id={seg.itemId}
                        onClick={() => onSelectMark(seg.itemId!)}
                        className={`rounded-[5px] px-0.5 py-0.5 text-[var(--label)] cursor-pointer transition-hig ${
                          activeItemId === seg.itemId ? "quote-active" : ""
                        }`}
                        style={{ backgroundColor: markBg(seg.status) }}
                      >
                        {seg.text}
                      </mark>
                    ) : (
                      <React.Fragment key={i}>{seg.text}</React.Fragment>
                    )
                  )}
                </p>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
