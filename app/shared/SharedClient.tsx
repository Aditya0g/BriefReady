"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardEdit,
  Handshake,
  Loader2,
  MessageSquare,
  ShieldAlert,
  Wrench,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useApp } from "@/components/AppProvider";
import { decodeShareHash } from "@/lib/shareLink";
import { loadBriefById } from "@/lib/storage";
import { reconcileConflicts } from "@/lib/meaningCheck";
import {
  countBlockingOpen,
  formatBlockingLabel,
  type Brief,
  type SharePayload,
} from "@/lib/types";

export default function SharedClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const {
    session,
    setRole,
    continueAsGuest,
    showToast,
    briefs,
    syncBrief,
    openBriefChat,
    acceptBriefProposal,
  } = useApp();

  const code = searchParams.get("code");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [payload, setPayload] = useState<SharePayload | null>(null);
  const [existingBrief, setExistingBrief] = useState<Brief | null>(null);
  const [customTitle, setCustomTitle] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;

    const applyLoadedPayload = (loaded: SharePayload) => {
      if (cancelled) return;
      setPayload(loaded);
      const b = loaded.brief;
      setCustomTitle(
        b.clientName && !b.title.toLowerCase().includes(b.clientName.toLowerCase())
          ? `${b.clientName} — ${b.title}`
          : b.title
      );
      const existing =
        briefs.find((item) => item.id === b.id) ?? loadBriefById(b.id);
      setExistingBrief(existing);
    };

    const load = async () => {
      const hash = window.location.hash;
      const tryHashFallback = async (): Promise<boolean> => {
        if (!hash || !hash.includes("data=")) return false;
        const decoded = await decodeShareHash(hash);
        if (decoded.ok) {
          applyLoadedPayload(decoded.payload);
          return true;
        }
        return false;
      };

      if (code) {
        try {
          const res = await fetch(`/api/share/${encodeURIComponent(code)}`);
          if (res.ok) {
            const data = (await res.json()) as { payload?: SharePayload };
            if (data.payload) {
              applyLoadedPayload(data.payload);
              return;
            }
          }
          if (await tryHashFallback()) return;
          if (!cancelled) {
            setError(res.ok ? "Invalid share link." : "Share link not found.");
          }
        } catch {
          if (await tryHashFallback()) return;
          if (!cancelled) setError("Could not load share link.");
        } finally {
          if (!cancelled) setLoading(false);
        }
        return;
      }

      const res = await decodeShareHash(hash);
      if (cancelled) return;
      if (!res.ok) {
        setError(res.error);
      } else {
        applyLoadedPayload(res.payload);
      }
      setLoading(false);
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [code, briefs]);

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center p-12 text-[var(--label-2)]">
        <Loader2 className="w-4 h-4 animate-spin mr-2" aria-hidden="true" />
        <span>Loading…</span>
      </div>
    );
  }

  if (error || !payload) {
    return (
      <div className="max-w-[500px] mx-auto px-4 py-20 text-center space-y-4">
        <ShieldAlert
          className="w-9 h-9 mx-auto text-[var(--status-review-fg)]"
          aria-hidden="true"
        />
        <h1 className="text-[24px] font-semibold text-[var(--label)]">
          Invalid share link
        </h1>
        <p className="text-[14px] text-[var(--label-2)]">
          {error ?? "Link could not be opened."}
        </p>
        <div className="pt-2">
          <Link href="/">
            <Button variant="primary">Home</Button>
          </Link>
        </div>
      </div>
    );
  }

  const { kind, brief } = payload;
  const openCount = countBlockingOpen(brief.items);
  const isProposal = kind === "proposal" && Boolean(brief.proposal);
  const proposal = brief.proposal;
  const recommendedRole =
    kind === "questions" || kind === "proposal" ? "giver" : "doer";
  const signInNextHref = `/signin?next=${encodeURIComponent(
    code ? `/shared?code=${code}` : "/shared"
  )}`;
  const isProposalWrongUser = Boolean(
    isProposal &&
      session &&
      brief.giverId &&
      session.id !== brief.giverId
  );

  const ensureRoleSession = async (): Promise<boolean> => {
    if (!session) {
      const guest = await continueAsGuest(recommendedRole);
      return Boolean(guest);
    }
    if (session.isGuest && session.role !== recommendedRole) {
      setRole(recommendedRole);
    }
    return true;
  };

  const handleAcceptProposal = async () => {
    if (!proposal || isProposalWrongUser) return;
    setBusy(true);
    try {
      if (!(await ensureRoleSession())) return;
      const toSave: Brief = {
        ...brief,
        title: customTitle.trim() || brief.title,
        updatedAt: new Date().toISOString(),
      };
      const res = await acceptBriefProposal(toSave);
      if (res) {
        showToast("Proposal accepted", "success");
        router.push(`/workspace/${res.brief.id}?tab=work`);
      } else {
        showToast("Could not accept proposal", "error");
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSaveProposalAndChat = async () => {
    if (!proposal) return;
    setBusy(true);
    try {
      if (!(await ensureRoleSession())) return;
      const toSave: Brief = {
        ...brief,
        title: customTitle.trim() || brief.title,
        doerName: proposal.doerName,
        updatedAt: new Date().toISOString(),
      };
      const thread = await openBriefChat(toSave, undefined, proposal.doerName);
      if (thread) {
        showToast(`Opened chat with ${proposal.doerName}`, "success");
        router.push(`/messages?thread=${encodeURIComponent(thread.id)}`);
      } else {
        router.push(`/workspace/${toSave.id}`);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleImport = async () => {
    setBusy(true);
    try {
      if (!(await ensureRoleSession())) return;
      const chosenTitle = customTitle.trim() || brief.title;

      // Keep ownership intact — never overwrite ownerId / giverId when opening someone else's brief
      const isMyOwn =
        !brief.ownerId || (session && brief.ownerId === session.id);

      if (kind === "answers" && existingBrief && isMyOwn) {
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
        const merged: Brief = {
          ...existingBrief,
          title: customTitle.trim() || existingBrief.title,
          clientName: existingBrief.clientName || brief.clientName,
          doerName: existingBrief.doerName || brief.doerName,
          items: mergedItems,
          conflicts,
          handoffStage:
            countBlockingOpen(mergedItems) === 0 ? "aligned" : "answers_sent",
          updatedAt: new Date().toISOString(),
        };
        await syncBrief(merged);
        await openBriefChat(merged);
        showToast("Merged", "success");
        router.push(`/workspace/${existingBrief.id}`);
        return;
      }

      if (isMyOwn && !brief.ownerId) {
        const toSave: Brief = {
          ...brief,
          title: chosenTitle,
          ownerId: session?.id,
          ownerRole: session?.role ?? recommendedRole,
          handoffStage:
            kind === "request"
              ? "awaiting_questions"
              : kind === "questions"
                ? "questions_sent"
                : "answers_sent",
          updatedAt: new Date().toISOString(),
        };
        await syncBrief(toSave);
      }

      if (session) {
        await openBriefChat(brief);
      }
      showToast("Opened brief", "success");
      router.push(`/workspace/${brief.id}`);
    } finally {
      setBusy(false);
    }
  };

  const heading = isProposal
    ? `Proposal from ${proposal!.doerName}`
    : kind === "request"
      ? "Project Request"
      : kind === "questions"
        ? "Open Questions"
        : "Answers Returned";

  const actionLabel =
    kind === "request"
      ? "Import Request"
      : kind === "questions"
        ? "Answer Questions"
        : existingBrief
          ? "Merge Answers"
          : "Import Brief";

  return (
    <div className="max-w-[780px] mx-auto w-full px-4 sm:px-6 py-10 sm:py-14">
      <div className="surface-card rounded-[24px] p-6 sm:p-8 space-y-5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[12px] font-semibold bg-[var(--accent-soft)] text-[var(--accent)]">
            {isProposal ? (
              <Handshake className="w-3.5 h-3.5" aria-hidden="true" />
            ) : recommendedRole === "giver" ? (
              <ClipboardEdit className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <Wrench className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            {heading}
          </span>
          <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[12px] font-medium bg-[var(--surface-inset)] text-[var(--label-2)]">
            {brief.category}
          </span>
          {brief.clientName && !isProposal && (
            <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[12px] font-medium bg-[var(--surface-2)] border border-[var(--separator)] text-[var(--label-2)]">
              From {brief.clientName}
            </span>
          )}
        </div>

        <div className="space-y-1.5">
          <h1 className="text-[28px] sm:text-[32px] font-semibold tracking-[-0.025em] text-[var(--label)]">
            {brief.title}
          </h1>
          <p className="text-[13.5px] text-[var(--label-2)] inline-flex items-center gap-1.5">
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

        {isProposal && proposal && (
          <div className="rounded-[18px] p-5 bg-[var(--accent-soft)]/50 border border-[var(--accent)]/25 space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div className="space-y-0.5">
                <p className="text-[12px] font-semibold uppercase tracking-[0.06em] text-[var(--accent)]">
                  Offer Details
                </p>
                <p className="text-[17px] font-semibold text-[var(--label)]">
                  {proposal.title}
                </p>
              </div>
              <div className="text-right">
                <p className="text-[24px] font-semibold text-[var(--label)] tabular-nums leading-tight">
                  ${proposal.price}
                </p>
                <p className="text-[12.5px] text-[var(--label-2)]">
                  {proposal.deliveryDays} days delivery
                </p>
              </div>
            </div>
            {proposal.note && (
              <p className="text-[14px] text-[var(--label)] whitespace-pre-wrap leading-relaxed bg-[var(--surface)] rounded-[12px] px-3.5 py-2.5 border border-[var(--separator)]">
                {proposal.note}
              </p>
            )}
            {proposal.milestones.length > 0 && (
              <ul className="space-y-1 text-[13.5px] text-[var(--label)]">
                {proposal.milestones.map((ms) => (
                  <li key={ms.id} className="flex items-center gap-2">
                    <CheckCircle2
                      className="w-3.5 h-3.5 text-[var(--accent)] shrink-0"
                      aria-hidden="true"
                    />
                    <span>{ms.title}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        <div className="space-y-1.5">
          <label
            htmlFor="shared-custom-title"
            className="block text-[13px] font-medium text-[var(--label)]"
          >
            Title in your workspace
          </label>
          <Input
            id="shared-custom-title"
            value={customTitle}
            onChange={(e) => setCustomTitle(e.target.value)}
            placeholder="Label this brief…"
          />
        </div>

        <div className="rounded-[16px] p-4 bg-[var(--surface-2)] border border-[var(--separator)]">
          <p className="text-[12px] font-semibold uppercase tracking-[0.05em] text-[var(--label-3)] mb-2">
            Source Message
          </p>
          <p className="text-[15px] leading-relaxed text-[var(--label)] whitespace-pre-wrap break-words">
            {brief.sourceMessage}
          </p>
        </div>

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

        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[var(--separator)]">
          <Link
            href="/"
            className="text-[14px] font-medium text-[var(--label-2)] hover:text-[var(--label)]"
          >
            Cancel
          </Link>
          {!session ? (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="secondary"
                size="lg"
                disabled={busy}
                onClick={() => void handleImport()}
              >
                Continue as Guest
              </Button>
              <Link
                href={signInNextHref}
                className="inline-flex items-center justify-center gap-2 min-h-[48px] px-6 rounded-full text-[15.5px] font-medium bg-[var(--accent)] text-[var(--on-accent)] hover:bg-[var(--accent-hover)] transition-hig"
              >
                <span>Sign In to Continue</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
            </div>
          ) : isProposal && proposal ? (
            isProposalWrongUser ? (
              <p className="text-[13.5px] font-medium text-[var(--status-unclear-fg)]">
                Only {brief.clientName || "the project owner"} can accept this proposal.
              </p>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="secondary"
                  size="lg"
                  disabled={busy}
                  onClick={() => void handleSaveProposalAndChat()}
                >
                  <MessageSquare className="w-4 h-4" aria-hidden="true" />
                  <span>Save &amp; Message {proposal.doerName}</span>
                </Button>
                <Button
                  variant="primary"
                  size="lg"
                  disabled={busy}
                  onClick={() => void handleAcceptProposal()}
                >
                  <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                  <span>Accept Proposal &amp; Start (${proposal.price})</span>
                </Button>
              </div>
            )
          ) : (
            <Button
              variant="primary"
              size="lg"
              disabled={busy}
              onClick={() => void handleImport()}
            >
              <span>{actionLabel}</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
