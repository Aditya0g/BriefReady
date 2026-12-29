"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  ArrowLeftRight,
  Briefcase,
  Check,
  CheckCircle2,
  ChevronDown,
  Compass,
  Eye,
  FileText,
  HelpCircle,
  Loader2,
  Mail,
  MessageCircle,
  MessageSquare,
  Pencil,
  Reply,
  Send,
  Trash2,
} from "lucide-react";
import { AuthGuard } from "@/components/nav/AuthGuard";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Select";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Sheet } from "@/components/ui/Sheet";
import { ConflictBanner } from "@/components/workspace/ConflictBanner";
import { ProgressIndicator } from "@/components/workspace/ProgressIndicator";
import { SourcePane } from "@/components/workspace/SourcePane";
import { BriefPane } from "@/components/workspace/BriefPane";
import { GiverWorkspaceView } from "@/components/workspace/GiverWorkspaceView";
import { ReplyDrawer } from "@/components/workspace/ReplyDrawer";
import type { ExportFormat } from "@/components/workspace/ExportBar";
import { ExportPreviewSheet } from "@/components/workspace/ExportPreviewSheet";
import { ShareSheet } from "@/components/workspace/ShareSheet";
import { MatchTalentDrawer } from "@/components/workspace/MatchTalentDrawer";
import { StartProjectSheet } from "@/components/workspace/StartProjectSheet";
import { SubmitDeliverySheet } from "@/components/workspace/SubmitDeliverySheet";
import { WorkExecutionPane } from "@/components/workspace/WorkExecutionPane";
import { useApp } from "@/components/AppProvider";
import { loadBriefById } from "@/lib/storage";
import { reconcileConflicts } from "@/lib/meaningCheck";
import {
  CATEGORIES,
  countBlockingOpen,
  type Brief,
  type Category,
  type ItemStatus,
  type ShareKind,
} from "@/lib/types";

type MobileTab = "brief" | "source";
type WorkspaceTab = "brief" | "work";

function WorkspaceInner() {
  const params = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const router = useRouter();
  const {
    session,
    role,
    setRole,
    settings,
    showToast,
    briefs,
    orders,
    threads,
    syncBrief,
    startProjectFromBrief,
    acceptBriefProposal,
    updateOrderStatus,
    openBriefChat,
    sendThreadMessage,
  } = useApp();

  const roleOverride = searchParams.get("role");
  const effectiveRole =
    roleOverride === "giver" || roleOverride === "doer" ? roleOverride : role;
  const queryTab = searchParams.get("tab");

  const [brief, setBrief] = useState<Brief | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [activeItemId, setActiveItemId] = useState<string | null>(null);
  const [mobileTab, setMobileTab] = useState<MobileTab>("brief");
  const [workspaceTab, setWorkspaceTab] = useState<WorkspaceTab>(
    queryTab === "work" ? "work" : "brief"
  );

  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const [replyOpen, setReplyOpen] = useState(false);
  const [replySubmitting, setReplySubmitting] = useState(false);
  const [reanalyzing, setReanalyzing] = useState(false);

  const [previewFormat, setPreviewFormat] = useState<ExportFormat | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [shareKindOverride, setShareKindOverride] = useState<ShareKind | null>(null);
  const [matchOpen, setMatchOpen] = useState(false);
  const [startOpen, setStartOpen] = useState(false);
  const [submitOpen, setSubmitOpen] = useState(false);
  const [clearOpen, setClearOpen] = useState(false);

  const editingTitleRef = useRef(false);
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState("");
  useEffect(() => {
    editingTitleRef.current = editingTitle;
  }, [editingTitle]);

  useEffect(() => {
    const id = params?.id;
    if (!id) return;
    let cancelled = false;
    const fromState = briefs.find((b) => b.id === id) ?? loadBriefById(id);

    if (fromState) {
      const frame = window.requestAnimationFrame(() => {
        if (cancelled) return;
        setBrief((prev) => {
          if (prev && prev.id === fromState.id && prev.updatedAt === fromState.updatedAt) {
            return prev;
          }
          return fromState;
        });
        if (!editingTitleRef.current) {
          setTitleDraft((prev) => (prev === fromState.title ? prev : fromState.title));
        }
        setLoaded(true);
      });
      return () => {
        cancelled = true;
        window.cancelAnimationFrame(frame);
      };
    }

    const tokenHeader: Record<string, string> = {};
    if (session?.token) {
      tokenHeader.Authorization = `Bearer ${session.token}`;
    }

    fetch(`/api/briefs/${encodeURIComponent(id)}`, {
      cache: "no-store",
      headers: tokenHeader,
    })
      .then(async (r) => {
        if (!r.ok) return null;
        const data = (await r.json()) as { brief?: Brief };
        return data.brief ?? null;
      })
      .then((remote) => {
        if (cancelled) return;
        setBrief(remote);
        if (!editingTitleRef.current) {
          setTitleDraft(remote?.title ?? "");
        }
        setLoaded(true);
      })
      .catch(() => {
        if (!cancelled) setLoaded(true);
      });

    return () => {
      cancelled = true;
    };
  }, [params?.id, briefs, session]);

  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  const linkedOrder = useMemo(() => {
    if (!brief) return undefined;
    const matching = orders.filter((o) => o.briefId === brief.id);
    return (
      matching.find((o) => o.status === "active" || o.status === "review" || o.status === "completed") ??
      (brief.linkedOrderId
        ? orders.find((o) => o.id === brief.linkedOrderId)
        : undefined) ??
      matching[0]
    );
  }, [brief, orders]);

  const incomingProposals = useMemo(() => {
    if (!brief) return [];
    return orders.filter(
      (o) => o.briefId === brief.id && o.status === "proposed"
    );
  }, [brief, orders]);

  const linkedThread = useMemo(() => {
    if (!brief) return undefined;
    return (
      (linkedOrder
        ? threads.find((t) => t.orderId === linkedOrder.id)
        : undefined) ??
      threads.find((t) => t.briefId === brief.id)
    );
  }, [brief, threads, linkedOrder]);

  const persist = (next: Brief) => {
    const updated: Brief = { ...next, updatedAt: new Date().toISOString() };
    setBrief(updated);
    syncBrief(updated);
  };

  if (!loaded) {
    return (
      <div className="flex-1 flex items-center justify-center p-12 text-[var(--label-2)]">
        <Loader2 className="w-4 h-4 animate-spin mr-2" aria-hidden="true" />
        <span>Loading…</span>
      </div>
    );
  }

  if (!brief) {
    return (
      <div className="max-w-[520px] mx-auto px-4 py-24 text-center">
        <h1 className="text-[24px] font-semibold text-[var(--label)]">
          Brief not found
        </h1>
        <div className="mt-6">
          <Link href="/dashboard">
            <Button variant="primary">
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              Back
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  const openCount = countBlockingOpen(brief.items);
  const isGiver = session?.isGuest ? effectiveRole === "giver" : role === "giver";
  const isOwnerGiver = Boolean(
    isGiver &&
      session &&
      (brief.isDemo ||
        brief.giverId === session.id ||
        brief.ownerId === session.id)
  );
  const isAssignedDoer = Boolean(
    !isGiver &&
      session &&
      (brief.isDemo ||
        brief.assignedDoerId === session.id ||
        (brief.ownerRole === "doer" && brief.ownerId === session.id))
  );
  const isOtherGiver = Boolean(isGiver && !isOwnerGiver);
  const isOtherDoerOnAssigned = Boolean(
    !isGiver &&
      brief.assignedDoerId &&
      session &&
      brief.assignedDoerId !== session.id
  );
  const isOpenDoer = !isGiver && !isAssignedDoer && !isOtherDoerOnAssigned;
  const canEditBrief = isOwnerGiver || isAssignedDoer;
  const canManageTitle =
    Boolean(session && (brief.ownerId === session.id || brief.giverId === session.id || brief.isDemo));
  const doneMilestones = linkedOrder?.milestones?.filter((m) => m.done).length ?? 0;
  const totalMilestones = linkedOrder?.milestones?.length ?? 0;

  const handleOpenChat = async () => {
    if (linkedThread) {
      router.push(`/messages?thread=${encodeURIComponent(linkedThread.id)}`);
      return;
    }
    const created = await openBriefChat(brief);
    if (created) {
      setBrief((prev) => (prev ? { ...prev, linkedThreadId: created.id } : prev));
      router.push(`/messages?thread=${encodeURIComponent(created.id)}`);
    } else {
      router.push("/messages");
    }
  };

  const handleSendQuestionsToChat = async () => {
    const openDims = brief.items
      .filter((i) => i.blocking && i.status !== "confirmed" && !i.outOfScope)
      .map((i) => i.dimension);
    if (openDims.length === 0) {
      showToast("No open questions left", "info");
      return;
    }
    const thread = linkedThread ?? (await openBriefChat(brief));
    if (!thread) {
      showToast("Could not open chat", "error");
      return;
    }
    await sendThreadMessage(thread.id, {
      text: `Please clarify ${openDims.length} open ${openDims.length === 1 ? "question" : "questions"} on "${brief.title}".`,
      senderRole: "doer",
      questionsCard: {
        briefId: brief.id,
        briefTitle: brief.title,
        openCount: openDims.length,
        questions: openDims,
      },
    });
    showToast("Questions sent to chat", "success");
    router.push(`/messages?thread=${encodeURIComponent(thread.id)}`);
  };

  const handleSaveTitle = () => {
    const cleaned = titleDraft.trim();
    if (cleaned && cleaned !== brief.title) {
      persist({ ...brief, title: cleaned });
    } else {
      setTitleDraft(brief.title);
    }
    setEditingTitle(false);
  };

  const handleCategoryChange = (nextCategory: Category) => {
    persist({ ...brief, category: nextCategory });
    showToast(`Category: ${nextCategory}`, "info");
  };

  const handleFocusQuote = (itemId: string) => {
    setActiveItemId(itemId);
    setMobileTab("source");
  };

  const handleSelectConflictQuote = (quote: string) => {
    const match =
      brief.items.find((i) => i.quote && i.quote.includes(quote)) ??
      brief.items.find((i) => quote.includes(i.quote ?? "___NO___"));
    if (match) {
      setActiveItemId(match.id);
      setMobileTab("source");
    } else {
      showToast(`Find “${quote}”`, "info");
      setMobileTab("source");
    }
  };

  const handleSelectSourceMark = (itemId: string) => {
    setActiveItemId(itemId);
    setMobileTab("brief");
    window.setTimeout(() => {
      const el = document.getElementById(`brief-item-${itemId}`);
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 60);
  };

  const handleSaveItemEdit = (
    itemId: string,
    nextValue: string,
    nextStatus: ItemStatus
  ) => {
    const nextItems = brief.items.map((item) => {
      if (item.id !== itemId) return item;
      return {
        ...item,
        value: nextStatus === "missing" ? "To be confirmed" : nextValue,
        quote: nextStatus === "missing" ? null : item.quote,
        quoteSource: nextStatus === "missing" ? undefined : item.quoteSource,
        valueSource: "human_edited" as const,
        outOfScope: false,
        status: nextStatus,
        blocking: nextStatus !== "confirmed",
        edited: true,
      };
    });
    const nextConflicts = reconcileConflicts(
      nextItems,
      brief.sourceMessage,
      brief.replies.map((r) => r.text).join("\n"),
      brief.conflicts
    );
    persist({ ...brief, items: nextItems, conflicts: nextConflicts });
    showToast("Updated", "success");
  };

  const handleApplySuggestion = (itemId: string, suggestion: string) => {
    const nextItems = brief.items.map((item) => {
      if (item.id !== itemId) return item;
      return {
        ...item,
        value: suggestion,
        originalQuote: item.quote ?? item.originalQuote,
        quote: null,
        quoteSource: undefined,
        valueSource: "human_selected" as const,
        outOfScope: false,
        status: "confirmed" as const,
        blocking: false,
        edited: true,
      };
    });
    const nextConflicts = reconcileConflicts(
      nextItems,
      brief.sourceMessage,
      brief.replies.map((r) => r.text).join("\n"),
      brief.conflicts
    );
    persist({ ...brief, items: nextItems, conflicts: nextConflicts });
    showToast(`Confirmed: ${suggestion}`, "success");
  };

  const handleMarkOutOfScope = (itemId: string) => {
    const nextItems = brief.items.map((item) => {
      if (item.id !== itemId) return item;
      return { ...item, outOfScope: true, blocking: false, edited: true };
    });
    persist({ ...brief, items: nextItems });
    showToast("Marked out of scope", "info");
  };

  const handleResetItem = (itemId: string) => {
    const nextItems = brief.items.map((item) => {
      if (item.id !== itemId) return item;
      return {
        ...item.original,
        edited: false,
        outOfScope: false,
        original: { ...item.original },
      };
    });
    persist({ ...brief, items: nextItems });
    showToast("Reset", "info");
  };

  const handleGiverSaveAnswers = (
    answers: Record<string, { value: string; notSure?: boolean }>
  ) => {
    const answeredCount = Object.keys(answers).length;
    const nextItems = brief.items.map((item) => {
      const ans = answers[item.id];
      if (!ans) return item;
      if (ans.notSure) {
        return {
          ...item,
          value: "To be confirmed",
          quote: null,
          quoteSource: undefined,
          status: "missing" as const,
          blocking: true,
          edited: true,
        };
      }
      return {
        ...item,
        value: ans.value,
        originalQuote: item.quote ?? item.originalQuote,
        quote: null,
        quoteSource: undefined,
        valueSource: "human_edited" as const,
        status: "confirmed" as const,
        blocking: false,
        edited: true,
      };
    });

    const nextConflicts = reconcileConflicts(
      nextItems,
      brief.sourceMessage,
      brief.replies.map((r) => r.text).join("\n"),
      brief.conflicts
    );
    const nextOpen = countBlockingOpen(nextItems);
    const resolvedClient =
      brief.clientName ||
      (session && !session.isGuest ? session.name : undefined);
    persist({
      ...brief,
      items: nextItems,
      conflicts: nextConflicts,
      clientName: resolvedClient,
      isPublished: true,
      handoffStage: nextOpen === 0 ? "aligned" : "answers_sent",
    });

    if (linkedThread && answeredCount > 0) {
      void sendThreadMessage(linkedThread.id, {
        text: `Updated ${answeredCount} ${answeredCount === 1 ? "answer" : "answers"} on "${brief.title}" (${nextOpen} open remaining).`,
        senderRole: "giver",
        linkedBrief: {
          id: brief.id,
          title: brief.title,
          openCount: nextOpen,
        },
      });
    }
    showToast("Saved", "success");
  };

  const handleCopy = async (label: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      showToast(`${label} copied`, "success");
    } catch {
      showToast("Clipboard blocked", "error");
    }
  };

  const handleReplySubmit = async (replyText: string): Promise<boolean> => {
    setReplySubmitting(true);
    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (settings.geminiApiKey) {
        headers["x-gemini-key"] = settings.geminiApiKey;
      }

      const resp = await fetch("/api/update-reply", {
        method: "POST",
        headers,
        body: JSON.stringify({ brief, reply: replyText }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        showToast(data.error ?? "Could not process reply.", "error");
        return false;
      }

      const updatedCount = (data.newlyConfirmedIds ?? []).length;
      persist({
        ...brief,
        items: data.updatedItems,
        conflicts: data.conflicts ?? brief.conflicts,
        supersededQuotes: data.supersededQuotes ?? brief.supersededQuotes,
        replies: [
          ...brief.replies,
          {
            id: `reply-${Date.now().toString(36)}`,
            text: replyText,
            at: new Date().toISOString(),
            updatedCount,
          },
        ],
        handoffStage:
          countBlockingOpen(data.updatedItems) === 0
            ? "aligned"
            : brief.handoffStage,
      });

      showToast(
        updatedCount === 0 ? "Reply saved" : `${updatedCount} updated`,
        updatedCount > 0 ? "success" : "info"
      );
      return true;
    } catch {
      showToast("Network error", "error");
      return false;
    } finally {
      setReplySubmitting(false);
    }
  };

  const handleAnalyzeNewInWorkspace = async (newText: string) => {
    setReanalyzing(true);
    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (settings.geminiApiKey) {
        headers["x-gemini-key"] = settings.geminiApiKey;
      }
      const resp = await fetch("/api/analyze", {
        method: "POST",
        headers,
        body: JSON.stringify({ message: newText, category: brief.category }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        showToast(data.error ?? "Analysis failed", "error");
        return;
      }
      persist({
        ...brief,
        title: data.title,
        sourceMessage: newText,
        items: data.items,
        conflicts: data.conflicts ?? [],
        supersededQuotes: {},
        replies: [],
        analyzedBy: data.analyzedBy,
      });
      setTitleDraft(data.title);
      showToast("Analyzed", "success");
    } catch {
      showToast("Network error", "error");
    } finally {
      setReanalyzing(false);
    }
  };

  const handleClearWorkspace = () => {
    persist({
      ...brief,
      sourceMessage: "",
      items: brief.items.map((item) => ({
        ...item,
        value: "To be confirmed",
        quote: null,
        quoteSource: undefined,
        originalQuote: undefined,
        valueSource: undefined,
        outOfScope: false,
        status: "missing" as const,
        suggestions: undefined,
        reviewReason: undefined,
        blocking: true,
        edited: false,
        original: {
          ...item.original,
          value: "To be confirmed",
          quote: null,
          quoteSource: undefined,
          originalQuote: undefined,
          valueSource: undefined,
          outOfScope: false,
          status: "missing" as const,
          suggestions: undefined,
          reviewReason: undefined,
          blocking: true,
        },
      })),
      conflicts: [],
      replies: [],
      supersededQuotes: {},
    });
    setClearOpen(false);
    setActiveItemId(null);
    showToast("Cleared", "info");
  };

  const handleShareCopied = () => {
    const activeKind = shareKindOverride ?? (isGiver ? "answers" : "questions");
    const nextStage =
      activeKind === "proposal"
        ? brief.handoffStage ?? "aligned"
        : isGiver
          ? "answers_sent"
          : "questions_sent";
    persist({
      ...brief,
      handoffStage:
        activeKind === "proposal"
          ? nextStage
          : openCount === 0
            ? "aligned"
            : nextStage,
      shareHistory: [
        ...(brief.shareHistory ?? []),
        {
          id: `share-${Date.now().toString(36)}`,
          direction: activeKind,
          at: new Date().toISOString(),
        },
      ],
    });
    showToast("Link copied", "success");
  };

  return (
    <div className="max-w-[1280px] mx-auto w-full px-4 sm:px-6 pt-6 pb-16 space-y-5">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-1">
        <div className="min-w-0 flex-1 space-y-1">
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1 text-[13px] font-medium text-[var(--label-2)] hover:text-[var(--accent)] transition-hig rounded"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            {isGiver ? "Requests" : "Briefs"}
          </Link>

          {editingTitle && canManageTitle ? (
            <div className="flex items-center gap-2 pt-0.5">
              <input
                value={titleDraft}
                onChange={(e) => setTitleDraft(e.target.value)}
                autoFocus
                aria-label="Edit brief title"
                onKeyDown={(e) => {
                  if (e.key === "Enter") handleSaveTitle();
                  if (e.key === "Escape") {
                    setTitleDraft(brief.title);
                    setEditingTitle(false);
                  }
                }}
                className="flex-1 max-w-[460px] text-[24px] font-semibold tracking-[-0.025em] bg-[var(--surface)] border border-[var(--accent)] rounded-[10px] px-2.5 py-0.5 text-[var(--label)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
              />
              <Button size="sm" variant="primary" onClick={handleSaveTitle}>
                <Check className="w-3.5 h-3.5" aria-hidden="true" />
                Save
              </Button>
            </div>
          ) : (
            <h1 className="text-[26px] sm:text-[30px] font-semibold tracking-[-0.025em] text-[var(--label)] leading-tight">
              {canManageTitle ? (
                <button
                  type="button"
                  onClick={() => setEditingTitle(true)}
                  title="Rename brief"
                  className="group inline-flex items-center gap-2 text-left hover:text-[var(--accent)] transition-hig cursor-pointer rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                >
                  <span>{brief.title}</span>
                  <Pencil
                    className="w-4 h-4 text-[var(--label-3)] group-hover:text-[var(--accent)] shrink-0 transition-hig"
                    aria-hidden="true"
                  />
                </button>
              ) : (
                <span>{brief.title}</span>
              )}
            </h1>
          )}

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-[var(--label-2)] pt-0.5">
            {canManageTitle ? (
              <Select
                aria-label="Project category"
                compact
                value={brief.category}
                onChange={(e) => handleCategoryChange(e.target.value as Category)}
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </Select>
            ) : (
              <span className="font-medium text-[var(--label)]">{brief.category}</span>
            )}
            <span className="hidden sm:inline text-[var(--label-3)]" aria-hidden="true">·</span>
            <ProgressIndicator openCount={openCount} />
            {brief.clientName && (
              <>
                <span className="hidden sm:inline text-[var(--label-3)]" aria-hidden="true">·</span>
                <span className="text-[var(--label-2)]">
                  Client: <strong className="font-medium text-[var(--label)]">{brief.clientName}</strong>
                </span>
              </>
            )}
            {(isOtherGiver || isOtherDoerOnAssigned) && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11.5px] font-medium bg-[var(--surface-inset)] text-[var(--label-2)]">
                <Eye className="w-3 h-3" aria-hidden="true" />
                {isOtherGiver
                  ? `View only · Posted by ${brief.clientName || "Task Giver"}`
                  : `View only · Assigned to ${brief.doerName || "Task Doer"}`}
              </span>
            )}
            {linkedOrder && (
              <>
                <span className="hidden sm:inline text-[var(--label-3)]" aria-hidden="true">·</span>
                <span className="font-medium text-[var(--accent)]">
                  {linkedOrder.statusLabel}
                </span>
              </>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {!isGiver ? (
            !isOtherDoerOnAssigned && (
              <Button size="sm" variant="secondary" onClick={() => void handleOpenChat()}>
                <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Message Client</span>
              </Button>
            )
          ) : isOwnerGiver ? (
            <>
              {!linkedOrder && (
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => setMatchOpen(true)}
                >
                  <Compass className="w-3.5 h-3.5 text-[var(--accent)]" aria-hidden="true" />
                  <span>Hire Talent</span>
                </Button>
              )}
              {(linkedOrder || linkedThread) && (
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => void handleOpenChat()}
                >
                  <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Message Doer</span>
                </Button>
              )}
            </>
          ) : null}

          <div ref={menuRef} className="relative">
            <Button
              size="sm"
              variant="secondary"
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((prev) => !prev)}
            >
              <span>Export</span>
              <ChevronDown className="w-3.5 h-3.5 text-[var(--label-3)]" aria-hidden="true" />
            </Button>

            {menuOpen && (
              <div
                role="menu"
                aria-label="Export options"
                className="absolute left-0 sm:left-auto sm:right-0 mt-1.5 w-[228px] sheet-surface rounded-[14px] p-1.5 z-40"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    setShareOpen(true);
                  }}
                  className="w-full min-h-[36px] px-3 rounded-[9px] text-[13px] font-medium text-[var(--label)] hover:bg-[var(--separator)] inline-flex items-center gap-2.5 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5 text-[var(--accent)]" aria-hidden="true" />
                  {isGiver ? "Share Answers Link" : "Send Questions Link"}
                </button>
                {!isGiver && openCount > 0 && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      void handleSendQuestionsToChat();
                    }}
                    className="w-full min-h-[36px] px-3 rounded-[9px] text-[13px] font-medium text-[var(--label)] hover:bg-[var(--separator)] inline-flex items-center gap-2.5 cursor-pointer"
                  >
                    <HelpCircle className="w-3.5 h-3.5 text-[var(--accent)]" aria-hidden="true" />
                    Send Questions to Chat
                  </button>
                )}
                {!isGiver && !isOtherDoerOnAssigned && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      setReplyOpen(true);
                    }}
                    className="w-full min-h-[36px] px-3 rounded-[9px] text-[13px] text-[var(--label)] hover:bg-[var(--separator)] inline-flex items-center gap-2.5 cursor-pointer"
                  >
                    <Reply className="w-3.5 h-3.5 text-[var(--label-2)]" aria-hidden="true" />
                    Add Client Reply
                  </button>
                )}

                <div className="my-1 border-t border-[var(--separator)]" />

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    setPreviewFormat("whatsapp");
                  }}
                  className="w-full min-h-[36px] px-3 rounded-[9px] text-[13px] text-[var(--label)] hover:bg-[var(--separator)] inline-flex items-center gap-2.5 cursor-pointer"
                >
                  <MessageCircle className="w-3.5 h-3.5 text-[var(--label-2)]" aria-hidden="true" />
                  WhatsApp
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    setPreviewFormat("email");
                  }}
                  className="w-full min-h-[36px] px-3 rounded-[9px] text-[13px] text-[var(--label)] hover:bg-[var(--separator)] inline-flex items-center gap-2.5 cursor-pointer"
                >
                  <Mail className="w-3.5 h-3.5 text-[var(--label-2)]" aria-hidden="true" />
                  Email
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    setPreviewFormat("markdown");
                  }}
                  className="w-full min-h-[36px] px-3 rounded-[9px] text-[13px] text-[var(--label)] hover:bg-[var(--separator)] inline-flex items-center gap-2.5 cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5 text-[var(--label-2)]" aria-hidden="true" />
                  Markdown (.md)
                </button>

                {(session?.isGuest || canManageTitle) && (
                  <div className="my-1 border-t border-[var(--separator)]" />
                )}

                {session?.isGuest && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      setRole(isGiver ? "doer" : "giver");
                    }}
                    className="w-full min-h-[36px] px-3 rounded-[9px] text-[13px] text-[var(--label)] hover:bg-[var(--separator)] inline-flex items-center gap-2.5 cursor-pointer"
                  >
                    <ArrowLeftRight className="w-3.5 h-3.5 text-[var(--label-2)]" aria-hidden="true" />
                    Switch Guest to {isGiver ? "Doer" : "Giver"}
                  </button>
                )}
                {canManageTitle && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      setClearOpen(true);
                    }}
                    className="w-full min-h-[36px] px-3 rounded-[9px] text-[13px] text-[var(--status-review-fg)] hover:bg-[var(--status-review-bg)] inline-flex items-center gap-2.5 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    Clear Workspace
                  </button>
                )}
              </div>
            )}
          </div>

          {!isGiver ? (
            isOtherDoerOnAssigned ? null : !linkedOrder ? (
              <Button size="sm" variant="primary" onClick={() => setStartOpen(true)}>
                <Briefcase className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Start Project</span>
              </Button>
            ) : linkedOrder.status === "active" ? (
              <Button size="sm" variant="primary" onClick={() => setSubmitOpen(true)}>
                <Send className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Submit Delivery</span>
              </Button>
            ) : linkedOrder.status === "proposed" ? (
              <Button
                size="sm"
                variant="primary"
                onClick={() => {
                  setShareKindOverride("proposal");
                  setShareOpen(true);
                }}
              >
                <Send className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Share Proposal</span>
              </Button>
            ) : linkedOrder.status === "review" ? (
              <Button size="sm" variant="primary" onClick={() => setSubmitOpen(true)}>
                <Send className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Update Delivery</span>
              </Button>
            ) : (
              <Button
                size="sm"
                variant="primary"
                onClick={() => setWorkspaceTab("work")}
              >
                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Completed</span>
              </Button>
            )
          ) : !isOwnerGiver ? null : linkedOrder?.status === "proposed" ? (
            <Button
              size="sm"
              variant="primary"
              onClick={async () => {
                const ok = await updateOrderStatus(linkedOrder.id, "accept_proposal");
                if (ok) {
                  setWorkspaceTab("work");
                  showToast("Proposal accepted", "success");
                }
              }}
            >
              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Accept Proposal (${linkedOrder.price})</span>
            </Button>
          ) : !linkedOrder && brief.proposal?.status === "pending" ? (
            <Button
              size="sm"
              variant="primary"
              onClick={async () => {
                const res = await acceptBriefProposal(brief);
                if (res) {
                  setBrief(res.brief);
                  setWorkspaceTab("work");
                  showToast("Proposal accepted", "success");
                }
              }}
            >
              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Accept Proposal (${brief.proposal.price})</span>
            </Button>
          ) : linkedOrder?.status === "review" ? (
            <Button
              size="sm"
              variant="primary"
              onClick={() => setWorkspaceTab("work")}
            >
              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Review Delivery</span>
            </Button>
          ) : (
            <Button size="sm" variant="primary" onClick={() => setShareOpen(true)}>
              <Send className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Share Answers</span>
            </Button>
          )}
        </div>
      </header>

      {linkedOrder && (
        <div className="flex items-center">
          <SegmentedControl<WorkspaceTab>
            ariaLabel="Workspace view"
            value={workspaceTab}
            onChange={setWorkspaceTab}
            options={[
              { value: "brief", label: "Brief & Quotes" },
              {
                value: "work",
                label: `Work & Deliverables (${doneMilestones}/${totalMilestones})`,
              },
            ]}
          />
        </div>
      )}

      {workspaceTab === "brief" && (
        <ConflictBanner
          conflicts={brief.conflicts}
          onSelectQuote={handleSelectConflictQuote}
        />
      )}

      {workspaceTab === "brief" && isOwnerGiver && incomingProposals.length > 0 && (
        <section className="surface-card rounded-[18px] p-5 space-y-3">
          <p className="text-[12px] font-semibold uppercase tracking-[0.06em] text-[var(--accent)]">
            Incoming Proposals ({incomingProposals.length})
          </p>
          <div className="divide-y divide-[var(--separator)]">
            {incomingProposals.map((prop) => (
              <div
                key={prop.id}
                className="py-3 first:pt-1 last:pb-1 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0 space-y-0.5">
                  <p className="text-[14.5px] font-semibold text-[var(--label)]">
                    {prop.sellerName} · ${prop.price}
                  </p>
                  <p className="text-[13px] text-[var(--label-2)]">
                    {prop.dueLabel}
                    {prop.proposalNote ? ` — ${prop.proposalNote}` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      const t = threads.find(
                        (item) =>
                          item.orderId === prop.id ||
                          (item.briefId === brief.id && item.doerId === prop.doerId)
                      );
                      router.push(
                        t ? `/messages?thread=${encodeURIComponent(t.id)}` : "/messages"
                      );
                    }}
                  >
                    Message {prop.sellerName}
                  </Button>
                  <Button
                    size="sm"
                    variant="primary"
                    onClick={async () => {
                      const ok = await updateOrderStatus(prop.id, "accept_proposal");
                      if (ok) {
                        setWorkspaceTab("work");
                        showToast(`Accepted ${prop.sellerName}'s proposal`, "success");
                      }
                    }}
                  >
                    Accept (${prop.price})
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {workspaceTab === "work" && linkedOrder ? (
        <WorkExecutionPane
          brief={brief}
          order={linkedOrder}
          role={isGiver ? "giver" : "doer"}
          onToggleMilestone={async (milestoneId) => {
            await updateOrderStatus(linkedOrder.id, "toggle_milestone", {
              milestoneId,
            });
          }}
          onAddMilestone={async (milestoneTitle) => {
            await updateOrderStatus(linkedOrder.id, "add_milestone", {
              milestoneTitle,
            });
          }}
          onRemoveMilestone={async (milestoneId) => {
            await updateOrderStatus(linkedOrder.id, "remove_milestone", {
              milestoneId,
            });
          }}
          onSendQuestions={handleSendQuestionsToChat}
          onOpenSubmitDelivery={() => setSubmitOpen(true)}
          onAcceptProposal={async () => {
            const ok = await updateOrderStatus(linkedOrder.id, "accept_proposal");
            if (ok) showToast("Proposal accepted", "success");
          }}
          onShareProposal={() => {
            setShareKindOverride("proposal");
            setShareOpen(true);
          }}
          onApprove={async () => {
            const ok = await updateOrderStatus(linkedOrder.id, "approve");
            if (ok) showToast("Order approved", "success");
          }}
          onRequestRevision={async (note) => {
            const ok = await updateOrderStatus(linkedOrder.id, "request_revision", {
              note,
            });
            if (ok) showToast("Revision requested", "info");
          }}
          onOpenChat={() => void handleOpenChat()}
        />
      ) : isOwnerGiver ? (
        <GiverWorkspaceView
          brief={brief}
          onSaveAnswers={handleGiverSaveAnswers}
          onOpenShareAnswers={() => setShareOpen(true)}
        />
      ) : (
        <>
          <div className="lg:hidden">
            <SegmentedControl<MobileTab>
              ariaLabel="Switch pane"
              fullWidth
              value={mobileTab}
              onChange={setMobileTab}
              options={[
                { value: "brief", label: "Brief" },
                { value: "source", label: "Message" },
              ]}
            />
          </div>

          <div className="grid lg:grid-cols-12 gap-6 items-start">
            <div
              className={`lg:col-span-5 ${
                mobileTab === "source" ? "block" : "hidden lg:block"
              }`}
            >
              <SourcePane
                sourceMessage={brief.sourceMessage}
                items={brief.items}
                replies={brief.replies}
                supersededQuotes={brief.supersededQuotes}
                activeItemId={activeItemId}
                onSelectMark={handleSelectSourceMark}
                onAnalyzeNewMessage={
                  canEditBrief ? handleAnalyzeNewInWorkspace : undefined
                }
                onClearRequest={canManageTitle ? () => setClearOpen(true) : undefined}
                reanalyzing={reanalyzing}
              />
            </div>

            <div
              className={`lg:col-span-7 ${
                mobileTab === "brief" ? "block" : "hidden lg:block"
              }`}
            >
              <BriefPane
                items={brief.items}
                activeItemId={activeItemId}
                readOnly={!canEditBrief || isOpenDoer}
                onFocusQuote={handleFocusQuote}
                onSaveEdit={handleSaveItemEdit}
                onApplySuggestion={handleApplySuggestion}
                onMarkOutOfScope={handleMarkOutOfScope}
                onReset={handleResetItem}
              />
            </div>
          </div>
        </>
      )}

      <ExportPreviewSheet
        brief={brief}
        format={previewFormat}
        onClose={() => setPreviewFormat(null)}
        onCopy={handleCopy}
      />

      <ShareSheet
        open={shareOpen}
        onClose={() => {
          setShareOpen(false);
          setShareKindOverride(null);
        }}
        brief={brief}
        kind={shareKindOverride ?? (isGiver ? "answers" : "questions")}
        onLinkCopied={handleShareCopied}
      />

      <ReplyDrawer
        open={replyOpen}
        onClose={() => setReplyOpen(false)}
        submitting={replySubmitting}
        onSubmit={handleReplySubmit}
      />

      <MatchTalentDrawer
        open={matchOpen}
        onClose={() => setMatchOpen(false)}
        brief={brief}
      />

      <StartProjectSheet
        open={startOpen}
        onClose={() => setStartOpen(false)}
        brief={brief}
        defaultDoerName={session && !session.isGuest ? session.name : ""}
        onSendQuestions={handleSendQuestionsToChat}
        onConfirm={async ({
          mode,
          title,
          price,
          deliveryDays,
          proposalNote,
          sellerName,
          milestones,
        }) => {
          const res = await startProjectFromBrief({
            mode,
            briefId: brief.id,
            title,
            price,
            deliveryDays,
            proposalNote,
            sellerName,
            clientName: brief.clientName,
            milestones,
            briefOverride: brief,
          });
          if (!res) {
            showToast("Could not start project", "error");
            return;
          }
          if (res.brief) setBrief(res.brief);
          if (mode === "start_now") {
            setWorkspaceTab("work");
            showToast(`Started ${res.order.code}`, "success");
          } else {
            showToast("Proposal ready — share link or message client", "success");
            setShareKindOverride("proposal");
            setShareOpen(true);
          }
        }}
      />

      {linkedOrder && (
        <SubmitDeliverySheet
          open={submitOpen}
          onClose={() => setSubmitOpen(false)}
          orderCode={linkedOrder.code}
          onSubmit={async (note, attachments) => {
            const ok = await updateOrderStatus(linkedOrder.id, "submit_delivery", {
              note,
              deliveryAttachments: attachments,
            });
            if (ok) {
              setWorkspaceTab("work");
              showToast("Delivery submitted", "success");
            }
          }}
        />
      )}

      <Sheet
        open={clearOpen}
        onClose={() => setClearOpen(false)}
        title="Clear Workspace?"
      >
        <div className="flex items-center justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={() => setClearOpen(false)}>
            Cancel
          </Button>
          <Button variant="destructive" onClick={handleClearWorkspace}>
            <Trash2 className="w-4 h-4" aria-hidden="true" />
            Clear
          </Button>
        </div>
      </Sheet>
    </div>
  );
}

export default function WorkspaceClient() {
  return (
    <AuthGuard>
      <WorkspaceInner />
    </AuthGuard>
  );
}
