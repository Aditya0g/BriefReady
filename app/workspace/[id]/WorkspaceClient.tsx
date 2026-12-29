"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  Check,
  Cpu,
  HardDrive,
  Loader2,
  Trash2,
} from "lucide-react";
import { AuthGuard } from "@/components/nav/AuthGuard";
import { Button } from "@/components/ui/Button";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Sheet } from "@/components/ui/Sheet";
import { ConflictBanner } from "@/components/workspace/ConflictBanner";
import { ProgressIndicator } from "@/components/workspace/ProgressIndicator";
import { PrivacyBanner } from "@/components/workspace/PrivacyBanner";
import { SourcePane } from "@/components/workspace/SourcePane";
import { BriefPane } from "@/components/workspace/BriefPane";
import { ReplyDrawer } from "@/components/workspace/ReplyDrawer";
import { ExportBar } from "@/components/workspace/ExportBar";
import { useApp } from "@/components/AppProvider";
import {
  dismissPrivacyBanner,
  isPrivacyBannerDismissed,
  loadBriefById,
  saveBrief,
} from "@/lib/storage";
import {
  exportEmail,
  exportMarkdown,
  exportWhatsApp,
} from "@/lib/exporters";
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
  const router = useRouter();
  const { settings, showToast } = useApp();

  const [brief, setBrief] = useState<Brief | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [activeItemId, setActiveItemId] = useState<string | null>(null);
  const [mobileTab, setMobileTab] = useState<MobileTab>("brief");
  const [showPrivacy, setShowPrivacy] = useState(true);
  const [replyOpen, setReplyOpen] = useState(false);
  const [replySubmitting, setReplySubmitting] = useState(false);
  const [replySummary, setReplySummary] = useState<string | null>(null);
  const [clearOpen, setClearOpen] = useState(false);
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState("");

  useEffect(() => {
    const id = params?.id;
    if (!id) return;
    const found = loadBriefById(id);
    const frame = window.requestAnimationFrame(() => {
      setBrief(found);
      setTitleDraft(found?.title ?? "");
      setShowPrivacy(!isPrivacyBannerDismissed());
      setLoaded(true);
    });
    return () => window.cancelAnimationFrame(frame);
  }, [params?.id]);

  const persist = (next: Brief) => {
    const saved = saveBrief(next);
    setBrief(saved);
  };

  if (!loaded) {
    return (
      <div className="flex-1 flex items-center justify-center p-12 text-[var(--label-2)]">
        <Loader2 className="w-4 h-4 animate-spin mr-2" aria-hidden="true" />
        <span>Loading brief…</span>
      </div>
    );
  }

  if (!brief) {
    return (
      <div className="max-w-[560px] mx-auto px-4 py-20 text-center">
        <h1 className="text-[24px] font-semibold text-[var(--label)]">
          Brief not found
        </h1>
        <p className="mt-2 text-[15px] text-[var(--label-2)]">
          This draft may have been cleared or deleted from local storage.
        </p>
        <div className="mt-6">
          <Link href="/dashboard">
            <Button variant="primary">
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              Back to Dashboard
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  const openCount = countBlockingOpen(brief.items);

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
    showToast(`Category updated to ${nextCategory}`, "info");
  };

  const handleFocusQuote = (itemId: string) => {
    setActiveItemId(itemId);
    setMobileTab("source");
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
        status: nextStatus,
        blocking: nextStatus !== "confirmed",
        edited: true,
      };
    });
    persist({ ...brief, items: nextItems });
    showToast("Field updated", "success");
  };

  const handleRejectItem = (itemId: string) => {
    const nextItems = brief.items.map((item) => {
      if (item.id !== itemId) return item;
      return {
        ...item,
        value: "To be confirmed",
        quote: null,
        status: "missing" as const,
        reviewReason: undefined,
        blocking: true,
        edited: true,
      };
    });
    persist({ ...brief, items: nextItems });
    showToast("Field reset to “To be confirmed”", "info");
  };

  const handleResetItem = (itemId: string) => {
    const nextItems = brief.items.map((item) => {
      if (item.id !== itemId) return item;
      return {
        ...item.original,
        edited: false,
        original: { ...item.original },
      };
    });
    persist({ ...brief, items: nextItems });
    showToast("Restored original extracted value", "info");
  };

  const handleCopy = async (label: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      showToast(`${label} copied to clipboard`, "success");
    } catch {
      showToast("Clipboard permission denied — try copying manually.", "error");
    }
  };

  const handleReplySubmit = async (replyText: string) => {
    setReplySubmitting(true);
    setReplySummary(null);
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
        return;
      }

      const updatedCount = (data.newlyConfirmedIds ?? []).length;
      const nextBrief: Brief = {
        ...brief,
        items: data.updatedItems,
        conflicts: data.conflicts ?? brief.conflicts,
        replies: [
          ...brief.replies,
          {
            id: `reply-${Date.now().toString(36)}`,
            text: replyText,
            at: new Date().toISOString(),
            updatedCount,
          },
        ],
      };

      persist(nextBrief);
      const summary =
        updatedCount === 0
          ? "Reply saved. No open fields matched with verbatim proof."
          : updatedCount === 1
          ? "1 field updated from client reply."
          : `${updatedCount} fields updated from client reply.`;
      setReplySummary(summary);
      showToast(summary, updatedCount > 0 ? "success" : "info");
    } catch {
      showToast("Network error while updating from reply.", "error");
    } finally {
      setReplySubmitting(false);
    }
  };

  const handleClearWorkspace = () => {
    const cleared: Brief = {
      ...brief,
      sourceMessage: "",
      items: brief.items.map((item) => ({
        ...item,
        value: "To be confirmed",
        quote: null,
        status: "missing" as const,
        suggestions: undefined,
        reviewReason: undefined,
        blocking: true,
        edited: false,
        original: {
          ...item.original,
          value: "To be confirmed",
          quote: null,
          status: "missing" as const,
          suggestions: undefined,
          reviewReason: undefined,
          blocking: true,
        },
      })),
      conflicts: [],
      replies: [],
    };
    persist(cleared);
    setClearOpen(false);
    setActiveItemId(null);
    showToast("Workspace cleared", "info");
  };

  return (
    <div className="max-w-[1360px] mx-auto w-full px-4 sm:px-6 pt-5 pb-12 space-y-5">
      {/* Top metadata bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-1.5">
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[var(--label-2)] hover:text-[var(--accent)] transition-hig focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] rounded"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            All Briefs
          </Link>

          <div className="flex flex-wrap items-center gap-2.5">
            {editingTitle ? (
              <div className="flex items-center gap-2">
                <input
                  value={titleDraft}
                  onChange={(e) => setTitleDraft(e.target.value)}
                  autoFocus
                  onKeyDown={(e) => {
                    if (e.key === "Enter") handleSaveTitle();
                    if (e.key === "Escape") {
                      setTitleDraft(brief.title);
                      setEditingTitle(false);
                    }
                  }}
                  className="text-[24px] font-semibold tracking-[-0.02em] bg-[var(--surface)] border border-[var(--accent)] rounded-[10px] px-2.5 py-0.5 text-[var(--label)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                />
                <Button size="sm" variant="primary" onClick={handleSaveTitle}>
                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  Save
                </Button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setEditingTitle(true)}
                title="Click to rename brief"
                className="text-left text-[24px] sm:text-[28px] font-semibold tracking-[-0.025em] text-[var(--label)] hover:text-[var(--accent)] transition-hig cursor-pointer rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
              >
                {brief.title}
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Project category"
            value={brief.category}
            onChange={(e) => handleCategoryChange(e.target.value as Category)}
            className="min-h-[36px] px-3 rounded-full bg-[var(--surface)] border border-[var(--separator-strong)] text-[13px] font-medium text-[var(--label)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
          >
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--surface)] border border-[var(--separator)] text-[12px] font-medium text-[var(--label-2)]">
            {brief.analyzedBy === "gemini" ? (
              <>
                <Cpu className="w-3.5 h-3.5 text-[var(--accent)]" aria-hidden="true" />
                Gemini 2.5 Flash
              </>
            ) : (
              <>
                <HardDrive className="w-3.5 h-3.5 text-[var(--label-2)]" aria-hidden="true" />
                Demo Analyzer
              </>
            )}
          </span>

          <ProgressIndicator openCount={openCount} />
        </div>
      </div>

      {/* Privacy Banner */}
      {showPrivacy && (
        <PrivacyBanner
          onDismiss={() => {
            dismissPrivacyBanner();
            setShowPrivacy(false);
          }}
        />
      )}

      {/* Conflict & Risk Warnings */}
      <ConflictBanner conflicts={brief.conflicts} />

      {/* Mobile pane switch */}
      <div className="lg:hidden">
        <SegmentedControl<MobileTab>
          ariaLabel="Switch workspace pane"
          fullWidth
          value={mobileTab}
          onChange={setMobileTab}
          options={[
            { value: "brief", label: "Editable Brief" },
            { value: "source", label: "Source Message" },
          ]}
        />
      </div>

      {/* Split-screen solid opaque workspace */}
      <div className="grid lg:grid-cols-12 gap-5 items-start">
        <div
          className={`lg:col-span-5 ${
            mobileTab === "source" ? "block" : "hidden lg:block"
          }`}
        >
          <SourcePane
            sourceMessage={brief.sourceMessage}
            items={brief.items}
            replies={brief.replies}
            activeItemId={activeItemId}
            onSelectMark={handleSelectSourceMark}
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
            onReject={handleRejectItem}
            onReset={handleResetItem}
          />
        </div>
      </div>

      {/* Floating Liquid Glass Export Toolbar */}
      <ExportBar
        onCopyWhatsApp={() => handleCopy("WhatsApp message", exportWhatsApp(brief))}
        onCopyEmail={() => handleCopy("Formal email", exportEmail(brief))}
        onCopyMarkdown={() => handleCopy("Markdown brief", exportMarkdown(brief))}
        onOpenReply={() => {
          setReplySummary(null);
          setReplyOpen(true);
        }}
        onClearWorkspace={() => setClearOpen(true)}
      />

      {/* Reply Update Drawer */}
      <ReplyDrawer
        open={replyOpen}
        onClose={() => setReplyOpen(false)}
        submitting={replySubmitting}
        onSubmit={handleReplySubmit}
        lastSummary={replySummary}
      />

      {/* Clear Workspace Confirmation Sheet */}
      <Sheet
        open={clearOpen}
        onClose={() => setClearOpen(false)}
        title="Clear Workspace?"
        description="This wipes the source message, all replies, and resets every brief field back to “To be confirmed”. This cannot be undone."
      >
        <div className="flex items-center justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={() => setClearOpen(false)}>
            Cancel
          </Button>
          <Button variant="destructive" onClick={handleClearWorkspace}>
            <Trash2 className="w-4 h-4" aria-hidden="true" />
            Clear Workspace
          </Button>
        </div>
        <div className="mt-4 pt-3 border-t border-[var(--separator)] flex justify-start">
          <button
            type="button"
            onClick={() => router.push("/dashboard")}
            className="text-[13px] text-[var(--label-2)] hover:text-[var(--label)] cursor-pointer"
          >
            Return to dashboard instead
          </button>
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
