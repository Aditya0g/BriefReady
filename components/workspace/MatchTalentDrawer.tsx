"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Loader2, Sparkles, Star } from "lucide-react";
import { Sheet } from "@/components/ui/Sheet";
import { SmartImage } from "@/components/ui/SmartImage";
import { useApp } from "@/components/AppProvider";
import type { Brief, TalentMatch } from "@/lib/types";

export function MatchTalentDrawer({
  open,
  onClose,
  brief,
}: {
  open: boolean;
  onClose: () => void;
  brief: Brief | null;
}) {
  const { settings } = useApp();
  const [matches, setMatches] = useState<TalentMatch[]>([]);
  const [analyzedBy, setAnalyzedBy] = useState<"gemini" | "demo">("demo");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open || !brief) return;
    let cancelled = false;
    const frame = window.requestAnimationFrame(() => {
      setLoading(true);
      setMatches([]);
    });

    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    if (settings.geminiApiKey?.trim()) {
      headers["x-gemini-key"] = settings.geminiApiKey.trim();
    }

    fetch("/api/suggest-talent", {
      method: "POST",
      headers,
      body: JSON.stringify({ brief }),
    })
      .then(async (r) => {
        if (!r.ok) throw new Error("match failed");
        return (await r.json()) as {
          matches: TalentMatch[];
          analyzedBy: "gemini" | "demo";
        };
      })
      .then((data) => {
        if (cancelled) return;
        setMatches(data.matches ?? []);
        setAnalyzedBy(data.analyzedBy ?? "demo");
      })
      .catch(() => {
        if (!cancelled) setMatches([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(frame);
    };
  }, [open, brief, settings.geminiApiKey]);

  return (
    <Sheet open={open} onClose={onClose} variant="drawer" title="Match Talent">
      <div className="space-y-4">
        {brief && (
          <div className="flex items-center justify-between gap-2 text-[12.5px] text-[var(--label-2)]">
            <span className="truncate font-medium text-[var(--label)]">
              {brief.title}
            </span>
            <span className="inline-flex items-center gap-1 shrink-0 px-2 py-0.5 rounded-full bg-[var(--separator)] text-[11px] font-medium">
              <Sparkles className="w-3 h-3 text-[var(--accent)]" aria-hidden="true" />
              {analyzedBy === "gemini" ? "Live AI" : "Matched"}
            </span>
          </div>
        )}

        {loading ? (
          <div className="py-12 flex items-center justify-center gap-2 text-[14px] text-[var(--label-2)]">
            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            <span>Matching specialists…</span>
          </div>
        ) : matches.length === 0 ? (
          <div className="py-10 text-center space-y-3">
            <p className="text-[14px] text-[var(--label-2)]">No matches found</p>
            <Link
              href="/explore"
              onClick={onClose}
              className="inline-flex items-center gap-1.5 text-[13.5px] font-medium text-[var(--accent)] hover:underline"
            >
              Browse all talent
              <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
          </div>
        ) : (
          <div className="space-y-3">
            {matches.map(({ service, reasons }) => (
              <div
                key={service.id}
                className="rounded-[16px] bg-[var(--surface)] border border-[var(--separator)] overflow-hidden"
              >
                <div className="flex gap-3 p-3.5">
                  <SmartImage
                    src={service.image}
                    alt={service.title}
                    className="w-[72px] h-[72px] rounded-[11px] object-cover shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[12px] font-medium text-[var(--label-2)] truncate">
                        {service.sellerName}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[12px] font-semibold text-[var(--label)] shrink-0 tabular-nums">
                        <Star
                          className="w-3 h-3 fill-[var(--status-unclear-fg)] text-[var(--status-unclear-fg)]"
                          aria-hidden="true"
                        />
                        {service.rating.toFixed(1)}
                      </span>
                    </div>
                    <h3 className="mt-0.5 text-[14px] font-semibold text-[var(--label)] leading-snug line-clamp-2">
                      {service.title}
                    </h3>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {reasons.map((r) => (
                        <span
                          key={r}
                          className="px-2 py-0.5 rounded-full bg-[var(--accent)]/10 text-[var(--accent)] text-[11px] font-medium"
                        >
                          {r}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="px-3.5 py-2.5 border-t border-[var(--separator)] flex items-center justify-between gap-2">
                  <span className="text-[13px] font-semibold text-[var(--label)] tabular-nums">
                    From ${service.startingPrice}
                    <span className="font-normal text-[var(--label-3)]">
                      {" "}
                      · {service.deliveryDays}d
                    </span>
                  </span>
                  <div className="flex items-center gap-2">
                    <Link
                      href={`/service/${service.id}`}
                      onClick={onClose}
                      className="text-[12.5px] font-medium text-[var(--label-2)] hover:text-[var(--label)] px-2 py-1"
                    >
                      View
                    </Link>
                    <Link
                      href={`/checkout/${service.id}${
                        brief ? `?briefId=${encodeURIComponent(brief.id)}` : ""
                      }`}
                      onClick={onClose}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[var(--accent)] text-[var(--on-accent)] text-[12.5px] font-medium hover:bg-[var(--accent-hover)] transition-hig"
                    >
                      Hire with Brief
                      <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </Link>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </Sheet>
  );
}
