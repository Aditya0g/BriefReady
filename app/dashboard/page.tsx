"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ClipboardEdit,
  Link2,
  Loader2,
  Plus,
  RotateCcw,
  Search,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import { AuthGuard } from "@/components/nav/AuthGuard";
import { Button } from "@/components/ui/Button";
import { Input, Textarea } from "@/components/ui/Input";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Sheet } from "@/components/ui/Sheet";
import { useApp } from "@/components/AppProvider";
import {
  deleteBrief,
  loadBriefs,
  restoreDeletedBrief,
  restoreSampleBriefs,
  saveBrief,
} from "@/lib/storage";
import {
  CATEGORIES,
  HANDOFF_STAGE_META,
  countBlockingOpen,
  formatBlockingLabel,
  type Brief,
  type Category,
} from "@/lib/types";

type FilterCategory = "All" | Category;

function DashboardContent() {
  const router = useRouter();
  const { session, role, settings, showToast } = useApp();

  const [briefs, setBriefs] = useState<Brief[]>([]);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<FilterCategory>("All");

  // New Brief Sheet (Task Doer)
  const [sheetOpen, setSheetOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<Category | "auto">(
    "auto"
  );
  const [analyzing, setAnalyzing] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Import Share Link Sheet
  const [importOpen, setImportOpen] = useState(false);
  const [importLink, setImportLink] = useState("");
  const [importError, setImportError] = useState<string | null>(null);

  // Delete confirmation Sheet
  const [pendingDelete, setPendingDelete] = useState<Brief | null>(null);

  useEffect(() => {
    const id = window.requestAnimationFrame(() => {
      setBriefs(loadBriefs());
    });
    return () => window.cancelAnimationFrame(id);
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return briefs.filter((b) => {
      const catOk = categoryFilter === "All" || b.category === categoryFilter;
      if (!catOk) return false;
      if (!q) return true;
      return (
        b.title.toLowerCase().includes(q) ||
        b.sourceMessage.toLowerCase().includes(q) ||
        b.category.toLowerCase().includes(q)
      );
    });
  }, [briefs, search, categoryFilter]);

  const totalOpenQuestions = useMemo(
    () => briefs.reduce((sum, b) => sum + countBlockingOpen(b.items), 0),
    [briefs]
  );

  const handleAnalyzeNew = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = message.trim();
    if (cleaned.length < 3) {
      setFormError("Paste a client message (at least a few words) to analyze.");
      return;
    }

    setFormError(null);
    setAnalyzing(true);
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
        body: JSON.stringify({
          message: cleaned,
          category: selectedCategory === "auto" ? undefined : selectedCategory,
        }),
      });

      const data = await resp.json();
      if (!resp.ok) {
        setFormError(data.error ?? "Failed to analyze message.");
        return;
      }

      const now = new Date().toISOString();
      const brief: Brief = {
        id: `brief-${Date.now().toString(36)}-${Math.random()
          .toString(36)
          .slice(2, 6)}`,
        title: data.title,
        category: data.category,
        sourceMessage: cleaned,
        items: data.items,
        conflicts: data.conflicts ?? [],
        replies: [],
        analyzedBy: data.analyzedBy,
        roleOrigin: "doer",
        handoffStage:
          countBlockingOpen(data.items) === 0 ? "aligned" : "draft_request",
        createdAt: now,
        updatedAt: now,
      };

      saveBrief(brief);
      setSheetOpen(false);
      setMessage("");
      setSelectedCategory("auto");
      if (data.fallbackReason) {
        showToast(data.fallbackReason, "warning");
      } else {
        showToast("Brief created with Gemini 2.5 Flash", "success");
      }
      router.push(`/workspace/${brief.id}`);
    } catch {
      setFormError("Network error while analyzing. Please try again.");
    } finally {
      setAnalyzing(false);
    }
  };

  const handleConfirmDelete = () => {
    if (!pendingDelete) return;
    const deleted = pendingDelete;
    deleteBrief(deleted.id);
    setBriefs(loadBriefs());
    setPendingDelete(null);
    showToast(`Deleted "${deleted.title}"`, "info", {
      label: "Undo",
      onClick: () => {
        restoreDeletedBrief(deleted);
        setBriefs(loadBriefs());
        showToast("Brief restored", "success");
      },
    });
  };

  const handleImportLinkSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = importLink.trim();
    const hashIdx = cleaned.indexOf("#data=");
    if (hashIdx === -1) {
      setImportError(
        "Paste the full BriefReady share link containing #data=..."
      );
      return;
    }
    setImportError(null);
    setImportOpen(false);
    setImportLink("");
    router.push(`/shared${cleaned.slice(hashIdx)}`);
  };

  const handleRestoreSamples = () => {
    restoreSampleBriefs();
    setBriefs(loadBriefs());
    showToast("Sample briefs restored", "success");
  };

  const isGiver = role === "giver";

  return (
    <div className="max-w-[1200px] mx-auto w-full px-4 sm:px-6 py-8 sm:py-10 space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[13px] font-medium text-[var(--label-2)] flex items-center gap-2">
            <span>Welcome, {session?.isGuest ? "Guest" : session?.name}</span>
            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--accent-soft)] text-[var(--accent)]">
              {isGiver ? "Task Giver" : "Task Doer"}
            </span>
          </p>
          <h1 className="text-[32px] font-semibold tracking-[-0.025em] text-[var(--label)] mt-1">
            {isGiver ? "My Requests" : "Incoming Briefs"}
          </h1>
          <p className="mt-1.5 text-[15px] text-[var(--label-2)] inline-flex items-center gap-2">
            {totalOpenQuestions === 0 ? (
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
            <span>
              {formatBlockingLabel(totalOpenQuestions)} across {briefs.length}{" "}
              {briefs.length === 1 ? (isGiver ? "request" : "brief") : isGiver ? "requests" : "briefs"}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" onClick={() => setImportOpen(true)}>
            <Link2 className="w-4 h-4" aria-hidden="true" />
            <span>Import Link</span>
          </Button>
          {isGiver ? (
            <Link
              href="/request/new"
              className="inline-flex items-center justify-center gap-2 font-medium rounded-full transition-hig min-h-[44px] px-5 text-[15px] tracking-[-0.014em] bg-[var(--accent)] text-white hover:bg-[var(--accent-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg)]"
            >
              <ClipboardEdit className="w-4 h-4" aria-hidden="true" />
              <span>Write a Request</span>
            </Link>
          ) : (
            <Button variant="primary" onClick={() => setSheetOpen(true)}>
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>New Brief</span>
            </Button>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-[360px]">
          <Search
            className="w-4 h-4 text-[var(--label-3)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <Input
            type="search"
            aria-label="Search briefs"
            placeholder={
              isGiver ? "Search requests…" : "Search briefs or client quotes…"
            }
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-10"
          />
        </div>

        {/* Desktop segmented tabs */}
        <div className="hidden sm:block">
          <SegmentedControl<FilterCategory>
            ariaLabel="Filter by category"
            value={categoryFilter}
            onChange={setCategoryFilter}
            options={[
              { value: "All", label: "All" },
              ...CATEGORIES.map((c) => ({ value: c, label: c })),
            ]}
          />
        </div>

        {/* Mobile select dropdown (zero mid-word clipping at 390px) */}
        <div className="relative sm:hidden">
          <select
            aria-label="Filter by category"
            value={categoryFilter}
            onChange={(e) =>
              setCategoryFilter(e.target.value as FilterCategory)
            }
            className="appearance-none w-full min-h-[44px] pl-4 pr-10 rounded-[12px] bg-[var(--surface)] border border-[var(--separator-strong)] text-[15px] font-medium text-[var(--label)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
          >
            <option value="All">All categories</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <ChevronDown
            className="w-4 h-4 text-[var(--label-2)] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
        </div>
      </div>

      {/* Grid */}
      {filtered.length === 0 ? (
        <div className="surface-card rounded-[20px] p-12 text-center">
          <p className="text-[17px] font-semibold text-[var(--label)]">
            {briefs.length === 0
              ? isGiver
                ? "No saved requests yet"
                : "No saved briefs yet"
              : "Nothing matches your filter"}
          </p>
          <p className="mt-1.5 text-[14px] text-[var(--label-2)]">
            {briefs.length === 0
              ? isGiver
                ? "Write a guided request to spot missing details before sending."
                : "Paste a client message to create your first grounded brief, or load the 3 sample briefs."
              : "Try clearing your search query or switching categories."}
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            {isGiver ? (
              <Link
                href="/request/new"
                className="inline-flex items-center justify-center gap-2 font-medium rounded-full transition-hig min-h-[44px] px-5 text-[15px] tracking-[-0.014em] bg-[var(--accent)] text-white hover:bg-[var(--accent-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
              >
                <ClipboardEdit className="w-4 h-4" aria-hidden="true" />
                Write a Request
              </Link>
            ) : (
              <Button variant="primary" onClick={() => setSheetOpen(true)}>
                <Plus className="w-4 h-4" aria-hidden="true" />
                New Brief
              </Button>
            )}
            {briefs.length === 0 && (
              <Button variant="secondary" onClick={handleRestoreSamples}>
                <RotateCcw className="w-4 h-4" aria-hidden="true" />
                Load Sample Briefs
              </Button>
            )}
          </div>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((brief) => {
            const openCount = countBlockingOpen(brief.items);
            const hasConflicts = brief.conflicts.length > 0;
            const stage =
              brief.handoffStage ?? (openCount === 0 ? "aligned" : "draft_request");
            const stageMeta = HANDOFF_STAGE_META[stage];

            return (
              <article
                key={brief.id}
                className="surface-card rounded-[20px] p-5 flex flex-col justify-between gap-4 hover:border-[var(--separator-strong)] transition-hig"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[12px] font-medium bg-[var(--surface-inset)] text-[var(--label-2)] border border-[var(--separator)]">
                        {brief.category}
                      </span>
                      <span
                        className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border"
                        style={{
                          color:
                            stageMeta.tone === "done"
                              ? "var(--status-confirmed-fg)"
                              : stageMeta.tone === "pending"
                              ? "var(--status-unclear-fg)"
                              : stageMeta.tone === "active"
                              ? "var(--accent)"
                              : "var(--label-2)",
                          backgroundColor:
                            stageMeta.tone === "done"
                              ? "var(--status-confirmed-bg)"
                              : stageMeta.tone === "pending"
                              ? "var(--status-unclear-bg)"
                              : stageMeta.tone === "active"
                              ? "var(--accent-soft)"
                              : "var(--surface-2)",
                          borderColor:
                            stageMeta.tone === "done"
                              ? "var(--status-confirmed-border)"
                              : stageMeta.tone === "pending"
                              ? "var(--status-unclear-border)"
                              : "var(--separator)",
                        }}
                      >
                        {stageMeta.label}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => setPendingDelete(brief)}
                      aria-label={`Delete ${brief.title}`}
                      className="min-w-[40px] min-h-[40px] -mt-1.5 -mr-1.5 rounded-full inline-flex items-center justify-center text-[var(--label-3)] hover:text-[var(--status-review-fg)] hover:bg-[var(--status-review-bg)] transition-hig cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>

                  <div>
                    <h2 className="text-[17px] font-semibold tracking-[-0.015em] text-[var(--label)] line-clamp-2">
                      {brief.title}
                    </h2>
                    <p className="mt-1.5 text-[13px] text-[var(--label-2)] line-clamp-3 leading-relaxed">
                      “{brief.sourceMessage}”
                    </p>
                  </div>
                </div>

                <div className="space-y-3 pt-3 border-t border-[var(--separator)]">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className="inline-flex items-center gap-1.5 text-[12px] font-semibold"
                      style={{
                        color:
                          openCount === 0
                            ? "var(--status-confirmed-fg)"
                            : "var(--status-unclear-fg)",
                      }}
                    >
                      {openCount === 0 ? (
                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                      ) : (
                        <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                      {formatBlockingLabel(openCount)}
                    </span>

                    {hasConflicts && (
                      <span className="inline-flex items-center gap-1 text-[12px] font-semibold text-[var(--status-review-fg)]">
                        <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />
                        {brief.conflicts.length}{" "}
                        {brief.conflicts.length === 1 ? "conflict" : "conflicts"}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[12px] text-[var(--label-3)]">
                      {new Date(brief.updatedAt).toLocaleDateString()} ·{" "}
                      {brief.analyzedBy === "gemini" ? "Gemini" : "Offline demo"}
                    </span>
                    <Link
                      href={`/workspace/${brief.id}`}
                      className="inline-flex items-center gap-1 min-h-[36px] px-2 text-[13px] font-semibold text-[var(--accent)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] rounded"
                    >
                      {isGiver && openCount > 0 ? "Answer" : "Open"}
                      <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </Link>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* New Brief Sheet (Task Doer) */}
      <Sheet
        open={sheetOpen}
        onClose={() => {
          if (!analyzing) setSheetOpen(false);
        }}
        title="New Project Brief"
        description="Paste a raw client message (English or Hinglish). Quotes are verified verbatim and missing details stay To be confirmed."
      >
        <form onSubmit={handleAnalyzeNew} className="space-y-4">
          <div>
            <label
              htmlFor="new-brief-category"
              className="block text-[13px] font-semibold text-[var(--label)] mb-1.5"
            >
              Project Category
            </label>
            <div className="relative">
              <select
                id="new-brief-category"
                value={selectedCategory}
                onChange={(e) =>
                  setSelectedCategory(e.target.value as Category | "auto")
                }
                className="appearance-none w-full min-h-[44px] pl-3.5 pr-10 rounded-[12px] bg-[var(--surface)] border border-[var(--separator-strong)] text-[15px] text-[var(--label)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
              >
                <option value="auto">Auto-detect from message</option>
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <ChevronDown
                className="w-4 h-4 text-[var(--label-2)] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="new-brief-message"
              className="block text-[13px] font-semibold text-[var(--label)] mb-1.5"
            >
              Raw Client Message
            </label>
            <Textarea
              id="new-brief-message"
              rows={6}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Paste WhatsApp, email, or DM text exactly as received…"
              disabled={analyzing}
            />
            {formError && (
              <p className="mt-1.5 text-[13px] text-[var(--status-review-fg)]">
                {formError}
              </p>
            )}
          </div>

          <p className="text-[12px] text-[var(--label-2)] leading-relaxed rounded-[12px] px-3.5 py-2.5 bg-[var(--surface)] border border-[var(--separator)]">
            <strong className="text-[var(--label)]">Privacy reminder:</strong>{" "}
            Remove passwords and personal details before analyzing. When an AI key is configured, text is sent to Google Gemini.{" "}
            <a
              href="https://ai.google.dev/gemini-api/terms"
              target="_blank"
              rel="noopener noreferrer"
              className="text-[var(--accent)] hover:underline"
            >
              Data policy
            </a>
          </p>

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button
              variant="secondary"
              onClick={() => setSheetOpen(false)}
              disabled={analyzing}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={analyzing}>
              {analyzing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>Analyzing…</span>
                </>
              ) : (
                <span>Analyze &amp; Open Workspace</span>
              )}
            </Button>
          </div>
        </form>
      </Sheet>

      {/* Import Share Link Sheet */}
      <Sheet
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title="Import Share Link"
        description="Paste a link sent by a client or partner to open their request, questions, or answers."
      >
        <form onSubmit={handleImportLinkSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="import-link-input"
              className="block text-[13px] font-semibold text-[var(--label)] mb-1.5"
            >
              BriefReady Share Link
            </label>
            <Input
              id="import-link-input"
              placeholder="https://…/shared#data=…"
              value={importLink}
              onChange={(e) => setImportLink(e.target.value)}
              className="font-mono text-[13px]"
            />
            {importError && (
              <p className="mt-1.5 text-[13px] text-[var(--status-review-fg)]">
                {importError}
              </p>
            )}
          </div>
          <div className="flex items-center justify-end gap-2">
            <Button variant="secondary" onClick={() => setImportOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              Open Link
            </Button>
          </div>
        </form>
      </Sheet>

      {/* Delete Brief Confirmation Sheet */}
      <Sheet
        open={Boolean(pendingDelete)}
        onClose={() => setPendingDelete(null)}
        title={`Delete "${pendingDelete?.title ?? ""}"?`}
        description="This removes the brief from this browser. You can still tap Undo right after deleting."
      >
        <div className="flex items-center justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={() => setPendingDelete(null)}>
            Cancel
          </Button>
          <Button variant="destructive" onClick={handleConfirmDelete}>
            <Trash2 className="w-4 h-4" aria-hidden="true" />
            Delete Brief
          </Button>
        </div>
      </Sheet>
    </div>
  );
}

export default function DashboardPage() {
  return (
    <AuthGuard>
      <DashboardContent />
    </AuthGuard>
  );
}
