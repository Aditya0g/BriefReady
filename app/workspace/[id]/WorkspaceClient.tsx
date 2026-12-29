"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  ArrowLeftRight,
  Check,
  ChevronDown,
  Compass,
  FileText,
  Loader2,
  Mail,
  MessageCircle,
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
import { useApp } from "@/components/AppProvider";
import { loadBriefById } from "@/lib/storage";
import { reconcileConflicts } from "@/lib/meaningCheck";
import {
  CATEGORIES,
  countBlockingOpen,
  type Brief,
  type Category,
  type ItemStatus,
} from "@/lib/types";

type MobileTab = "brief" | "source";

function WorkspaceInner() {
  const params = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const { role, setRole, settings, showToast, briefs, syncBrief } = useApp();

  const roleOverride = searchParams.get("role");
  const effectiveRole =
    roleOverride === "giver" || roleOverride === "doer" ? roleOverride : role;

  const [brief, setBrief] = useState<Brief | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [activeItemId, setActiveItemId] = useState<string | null>(null);
  const [mobileTab, setMobileTab] = useState<MobileTab>("brief");

  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const [replyOpen, setReplyOpen] = useState(false);
  const [replySubmitting, setReplySubmitting] = useState(false);
  const [reanalyzing, setReanalyzing] = useState(false);

  const [previewFormat, setPreviewFormat] = useState<ExportFormat | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [matchOpen, setMatchOpen] = useState(false);
  const [clearOpen, setClearOpen] = useState(false);

  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState("");

  useEffect(() => {
    const id = params?.id;
    if (!id) return;
    let cancelled = false;
    const fromState = briefs.find((b) => b.id === id) ?? loadBriefById(id);

    if (fromState) {
      const frame = window.requestAnimationFrame(() => {
        if (cancelled) return;
        setBrief(fromState);
        setTitleDraft(fromState.title);
        setLoaded(true);
      });
      return () => {
        cancelled = true;
        window.cancelAnimationFrame(frame);
      };
    }

    fetch(`/api/briefs/${encodeURIComponent(id)}`)
      .then(async (r) => {
        if (!r.ok) return null;
        const data = (await r.json()) as { brief?: Brief };
        return data.brief ?? null;
      })
      .then((remote) => {
        if (cancelled) return;
        setBrief(remote);
        setTitleDraft(remote?.title ?? "");
        setLoaded(true);
      })
      .catch(() => {
        if (!cancelled) setLoaded(true);
      });

    return () => {
      cancelled = true;
    };
  }, [params?.id, briefs]);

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
  const isGiver = effectiveRole === "giver";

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
    persist({
      ...brief,
      items: nextItems,
      conflicts: nextConflicts,
      handoffStage:
        countBlockingOpen(nextItems) === 0 ? "aligned" : "answers_sent",
    });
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
        updatedCount === 0
          ? "Reply saved"
          : `${updatedCount} updated`,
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
    const nextStage = isGiver ? "answers_sent" : "questions_sent";
    persist({
      ...brief,
      handoffStage: openCount === 0 ? "aligned" : nextStage,
      shareHistory: [
        ...(brief.shareHistory ?? []),
        {
          id: `share-${Date.now().toString(36)}`,
          direction: isGiver ? "answers" : "questions",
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

          {editingTitle ? (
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
              <button
                type="button"
                onClick={() => setEditingTitle(true)}
                className="text-left hover:text-[var(--accent)] transition-hig cursor-pointer rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
              >
                {brief.title}
              </button>
            </h1>
          )}

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-[var(--label-2)] pt-0.5">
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
            <span className="hidden sm:inline text-[var(--label-3)]" aria-hidden="true">·</span>
            <ProgressIndicator openCount={openCount} />
            <span className="hidden sm:inline text-[var(--label-3)]" aria-hidden="true">·</span>
            <span className="text-[var(--label-3)]">
              {brief.analyzedBy === "gemini" ? "Gemini 2.5 Flash" : "Offline demo"}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button
            size="sm"
            variant="secondary"
            onClick={() => setMatchOpen(true)}
          >
            <Compass className="w-3.5 h-3.5 text-[var(--accent)]" aria-hidden="true" />
            <span>Match Talent</span>
          </Button>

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

                <div className="my-1 border-t border-[var(--separator)]" />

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
                  Switch to {isGiver ? "Doer" : "Giver"}
                </button>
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
              </div>
            )}
          </div>

          {isGiver ? (
            <Button size="sm" variant="primary" onClick={() => setShareOpen(true)}>
              <Send className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Share Answers</span>
            </Button>
          ) : (
            <Button size="sm" variant="primary" onClick={() => setReplyOpen(true)}>
              <Reply className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Add Reply</span>
            </Button>
          )}
        </div>
      </header>

      <ConflictBanner
        conflicts={brief.conflicts}
        onSelectQuote={handleSelectConflictQuote}
      />

      {isGiver ? (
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
                onAnalyzeNewMessage={handleAnalyzeNewInWorkspace}
                onClearRequest={() => setClearOpen(true)}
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
        onClose={() => setShareOpen(false)}
        brief={brief}
        kind={isGiver ? "answers" : "questions"}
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
