"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardEdit,
  Loader2,
  ShieldAlert,
  Wrench,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useApp } from "@/components/AppProvider";
import { decodeShareHash } from "@/lib/shareLink";
import { loadBriefById, saveBrief } from "@/lib/storage";
import { reconcileConflicts } from "@/lib/meaningCheck";
import { countBlockingOpen, formatBlockingLabel, type Brief, type SharePayload } from "@/lib/types";

export default function SharedClient() {
  const router = useRouter();
  const { session, setRole, continueAsGuest, showToast } = useApp();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [payload, setPayload] = useState<SharePayload | null>(null);
  const [existingBrief, setExistingBrief] = useState<Brief | null>(null);

  useEffect(() => {
    const hash = window.location.hash;
    decodeShareHash(hash)
      .then((res) => {
        if (!res.ok) {
          setError(res.error);
        } else {
          setPayload(res.payload);
          setExistingBrief(loadBriefById(res.payload.brief.id));
        }
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center p-12 text-[var(--label-2)]">
        <Loader2 className="w-4 h-4 animate-spin mr-2" aria-hidden="true" />
        <span>Reading shared brief…</span>
      </div>
    );
  }

  if (error || !payload) {
    return (
      <div className="max-w-[540px] mx-auto px-4 py-20 text-center space-y-4">
        <ShieldAlert
          className="w-10 h-10 mx-auto text-[var(--status-review-fg)]"
          aria-hidden="true"
        />
        <h1 className="text-[24px] font-semibold text-[var(--label)]">
          Couldn’t open share link
        </h1>
        <p className="text-[15px] text-[var(--label-2)]">
          {error ?? "This link appears to be invalid."}
        </p>
        <div className="pt-2">
          <Link href="/">
            <Button variant="primary">Back to BriefReady</Button>
          </Link>
        </div>
      </div>
    );
  }

  const { kind, brief } = payload;
  const openCount = countBlockingOpen(brief.items);

  const recommendedRole =
    kind === "questions" ? "giver" : "doer";

  const handleImport = () => {
    if (!session) {
      continueAsGuest(recommendedRole);
    } else {
      setRole(recommendedRole);
    }

    if (kind === "answers" && existingBrief) {
      // Merge incoming answers without overwriting human-edited items unless they were open
      const incomingByDim = new Map(
        brief.items.map((i) => [i.dimension.toLowerCase(), i])
      );
      const mergedItems = existingBrief.items.map((cur) => {
        const inc = incomingByDim.get(cur.dimension.toLowerCase());
        if (!inc) return cur;
        if (cur.status !== "confirmed" && inc.status === "confirmed") {
          return {
            ...cur,
            value: inc.value,
            originalQuote: cur.quote ?? cur.originalQuote,
            quote: inc.quote,
            quoteSource: inc.quoteSource,
            valueSource: inc.valueSource ?? "human_edited",
            status: "confirmed" as const,
            blocking: false,
            edited: true,
          };
        }
        return cur;
      });
      const conflicts = reconcileConflicts(
        mergedItems,
        existingBrief.sourceMessage,
        existingBrief.replies.map((r) => r.text).join("\n"),
        existingBrief.conflicts
      );
      saveBrief({
        ...existingBrief,
        items: mergedItems,
        conflicts,
        handoffStage: countBlockingOpen(mergedItems) === 0 ? "aligned" : "answers_sent",
      });
      showToast("Merged answers into your brief", "success");
      router.push(`/workspace/${existingBrief.id}`);
      return;
    }

    const toSave: Brief = {
      ...brief,
      handoffStage:
        kind === "request"
          ? "awaiting_questions"
          : kind === "questions"
          ? "questions_sent"
          : "answers_sent",
    };
    saveBrief(toSave);
    showToast(
      kind === "questions"
        ? "Opened questions to answer"
        : kind === "answers"
        ? "Imported brief with answers"
        : "Imported project request",
      "success"
    );
    router.push(`/workspace/${toSave.id}`);
  };

  const heading =
    kind === "request"
      ? "Incoming Project Request"
      : kind === "questions"
      ? "Questions Ready for Your Answers"
      : "Answers Returned for Your Brief";

  const actionLabel =
    kind === "request"
      ? session
        ? "Import to Incoming Briefs"
        : "Continue as Guest & Import"
      : kind === "questions"
      ? session
        ? "Open & Answer Questions"
        : "Continue as Guest & Answer"
      : existingBrief
      ? "Merge Answers into Brief"
      : "Import Updated Brief";

  return (
    <div className="max-w-[780px] mx-auto w-full px-4 sm:px-6 py-10 sm:py-14 space-y-6">
      <div className="surface-card rounded-[24px] p-6 sm:p-8 space-y-5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[12px] font-semibold bg-[var(--accent-soft)] text-[var(--accent)]">
            {recommendedRole === "giver" ? (
              <ClipboardEdit className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <Wrench className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            {heading}
          </span>
          <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[12px] font-medium bg-[var(--surface-inset)] text-[var(--label-2)]">
            {brief.category}
          </span>
        </div>

        <div>
          <h1 className="text-[28px] sm:text-[32px] font-semibold tracking-[-0.025em] text-[var(--label)]">
            {brief.title}
          </h1>
          <p className="mt-2 text-[14px] text-[var(--label-2)] inline-flex items-center gap-2">
            {openCount === 0 ? (
              <CheckCircle2
                className="w-4 h-4 text-[var(--status-confirmed-fg)]"
                aria-hidden="true"
              />
            ) : (
              <AlertTriangle
                className="w-4 h-4 text-[var(--status-unclear-fg)]"
                aria-hidden="true"
              />
            )}
            <span>{formatBlockingLabel(openCount)}</span>
          </p>
        </div>

        <div className="rounded-[16px] p-4 bg-[var(--surface-2)] border border-[var(--separator)]">
          <p className="text-[12px] font-semibold uppercase tracking-[0.05em] text-[var(--label-3)] mb-2">
            Original Message
          </p>
          <p className="text-[15px] leading-relaxed text-[var(--label)] whitespace-pre-wrap break-words">
            {brief.sourceMessage}
          </p>
        </div>

        <div className="space-y-2">
          <p className="text-[12px] font-semibold uppercase tracking-[0.05em] text-[var(--label-3)]">
            Included Fields ({brief.items.length})
          </p>
          <ul className="divide-y divide-[var(--separator)] rounded-[14px] border border-[var(--separator)] bg-[var(--surface)] overflow-hidden">
            {brief.items.slice(0, 8).map((item) => (
              <li
                key={item.id}
                className="px-4 py-3 flex items-center justify-between gap-3 text-[14px]"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-[var(--label)]">
                    {item.dimension}
                  </p>
                  <p className="text-[13px] text-[var(--label-2)] truncate">
                    {item.value}
                  </p>
                </div>
                <StatusBadge status={item.status} />
              </li>
            ))}
          </ul>
          {brief.items.length > 8 && (
            <p className="text-[12px] text-[var(--label-3)]">
              +{brief.items.length - 8} more fields inside workspace
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[var(--separator)]">
          <Link
            href="/"
            className="text-[14px] font-medium text-[var(--label-2)] hover:text-[var(--label)]"
          >
            Cancel
          </Link>
          <Button variant="primary" size="lg" onClick={handleImport}>
            <span>{actionLabel}</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </Button>
        </div>
      </div>
    </div>
  );
}
