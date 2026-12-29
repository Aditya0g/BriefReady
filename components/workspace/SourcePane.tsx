"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { ExternalLink, Loader2, Reply, ShieldAlert, Sparkles } from "lucide-react";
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
  onClearRequest,
  reanalyzing = false,
}: {
  sourceMessage: string;
  items: BriefItem[];
  replies: ReplyEntry[];
  supersededQuotes?: Record<string, SupersededQuote>;
  activeItemId: string | null;
  onSelectMark: (itemId: string) => void;
  onAnalyzeNewMessage?: (text: string) => Promise<void>;
  onClearRequest?: () => void;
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

  const markStyle = (
    status?: BriefItem["status"],
    superseded?: boolean
  ): React.CSSProperties => {
    if (superseded) {
      return { backgroundColor: "var(--mark-superseded)" };
    }
    if (status === "confirmed") {
      return {
        backgroundColor: "var(--mark-confirmed)",
        borderBottom: "1.5px solid var(--mark-confirmed-line)",
      };
    }
    if (status === "needs_review") {
      return {
        backgroundColor: "var(--mark-review)",
        borderBottom: "1.5px solid var(--mark-review-line)",
      };
    }
    return {
      backgroundColor: "var(--mark-unclear)",
      borderBottom: "1.5px solid var(--mark-unclear-line)",
    };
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
      className="surface-card rounded-[18px] p-5 sm:p-6 flex flex-col gap-5 lg:sticky lg:top-[76px] lg:max-h-[calc(100vh-108px)] lg:overflow-y-auto"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[12px] font-semibold uppercase tracking-[0.06em] text-[var(--label-3)]">
          Client Message
        </h2>
        <span className="text-[11.5px] text-[var(--label-3)]">
          Verbatim
        </span>
      </div>

      {sourceMessage.trim().length === 0 ? (
        <form onSubmit={handleFreshSubmit} className="space-y-3">
          <p className="text-[14px] text-[var(--label-2)] leading-relaxed">
            Paste a client message below to extract a grounded brief right here.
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
          <div className="text-[16px] leading-[1.78] text-[var(--label)] whitespace-pre-wrap break-words font-normal">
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
                  className={`rounded-[4px] px-0.5 py-px text-[var(--label)] cursor-pointer transition-hig focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
                    isActive ? "quote-active" : ""
                  } ${
                    seg.superseded
                      ? "underline decoration-dashed decoration-[var(--label-3)] underline-offset-4"
                      : ""
                  }`}
                  style={markStyle(seg.status, seg.superseded)}
                >
                  {seg.text}
                </mark>
              );
            })}
          </div>

          <p className="text-[11.5px] text-[var(--label-3)] flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="inline-flex items-center gap-1.5">
              <span
                className="w-2.5 h-2.5 rounded-[3px]"
                style={{ backgroundColor: "var(--mark-confirmed)" }}
              />
              Confirmed
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className="w-2.5 h-2.5 rounded-[3px]"
                style={{ backgroundColor: "var(--mark-unclear)" }}
              />
              Unclear
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className="w-2.5 h-2.5 rounded-[3px]"
                style={{ backgroundColor: "var(--mark-review)" }}
              />
              Needs review
            </span>
            {Object.keys(supersededQuotes ?? {}).length > 0 && (
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="w-2.5 h-2.5 rounded-[3px] border border-dashed border-[var(--label-3)]"
                  style={{ backgroundColor: "var(--mark-superseded)" }}
                />
                Updated
              </span>
            )}
          </p>
        </>
      )}

      {/* Replies history */}
      {replies.length > 0 && (
        <div className="pt-4 border-t border-[var(--separator)] space-y-3">
          <p className="flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-[0.05em] text-[var(--label-3)]">
            <Reply className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Replies ({replies.length})</span>
          </p>
          {replies.map((reply, idx) => {
            const replySegs = buildHighlightSegments(reply.text, replyTargets);
            return (
              <div key={reply.id} className="space-y-1">
                <p className="text-[11.5px] text-[var(--label-3)]">
                  Reply #{idx + 1} · {new Date(reply.at).toLocaleDateString()}
                </p>
                <p className="text-[14.5px] leading-[1.65] text-[var(--label)] whitespace-pre-wrap break-words">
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
                        className={`rounded-[4px] px-0.5 py-px text-[var(--label)] cursor-pointer transition-hig focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
                          isActive ? "quote-active" : ""
                        }`}
                        style={markStyle(seg.status, false)}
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

      {/* Quiet inline privacy notice + clear action */}
      <div className="pt-4 border-t border-[var(--separator)] text-[11.5px] leading-relaxed text-[var(--label-3)] space-y-2">
        <p className="flex items-start gap-1.5">
          <ShieldAlert className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
          <span>
            Live AI sends pasted text to Google Gemini. Strip passwords and personal details first.{" "}
            <a
              href="https://ai.google.dev/gemini-api/terms"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-0.5 text-[var(--label-2)] hover:text-[var(--accent)] underline underline-offset-2"
            >
              Data policy
              <ExternalLink className="w-2.5 h-2.5" aria-hidden="true" />
            </a>
          </span>
        </p>
        {onClearRequest && sourceMessage.trim().length > 0 && (
          <button
            type="button"
            onClick={onClearRequest}
            className="text-[11.5px] font-medium text-[var(--label-3)] hover:text-[var(--status-review-fg)] transition-hig cursor-pointer"
          >
            Clear workspace…
          </button>
        )}
      </div>
    </section>
  );
}
