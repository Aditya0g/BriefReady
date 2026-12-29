"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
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
  countBlockingOpen,
  formatBlockingLabel,
  type Brief,
  type Category,
} from "@/lib/types";

type FilterCategory = "All" | Category;

function DashboardContent() {
  const router = useRouter();
  const { role, settings, showToast } = useApp();

  const [briefs, setBriefs] = useState<Brief[]>([]);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<FilterCategory>("All");

  const [sheetOpen, setSheetOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<Category | "auto">(
    "auto"
  );
  const [analyzing, setAnalyzing] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [importOpen, setImportOpen] = useState(false);
  const [importLink, setImportLink] = useState("");
  const [importError, setImportError] = useState<string | null>(null);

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
        showToast("Brief created", "success");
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
      setImportError("Paste the full share link containing #data=...");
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
    <div className="max-w-[920px] mx-auto w-full px-4 sm:px-6 py-8 sm:py-12 space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[32px] font-semibold tracking-[-0.025em] text-[var(--label)]">
            {isGiver ? "My Requests" : "Incoming Briefs"}
          </h1>
          <p className="mt-1 text-[14.5px] text-[var(--label-2)]">
            {formatBlockingLabel(totalOpenQuestions)} across {briefs.length}{" "}
            {briefs.length === 1
              ? isGiver
                ? "request"
                : "brief"
              : isGiver
              ? "requests"
              : "briefs"}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={() => setImportOpen(true)}>
            <Link2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Import Link</span>
          </Button>
          {isGiver ? (
            <Link
              href="/request/new"
              className="inline-flex items-center justify-center gap-1.5 font-medium rounded-full transition-hig min-h-[40px] sm:min-h-[36px] px-4 text-[13.5px] bg-[var(--accent)] text-white hover:bg-[var(--accent-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            >
              <ClipboardEdit className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Write Request</span>
            </Link>
          ) : (
            <Button variant="primary" size="sm" onClick={() => setSheetOpen(true)}>
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>New Brief</span>
            </Button>
          )}
        </div>
      </div>

      {/* Filter toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-[320px]">
          <Search
            className="w-4 h-4 text-[var(--label-3)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <Input
            type="search"
            aria-label="Search briefs"
            placeholder="Search…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9 min-h-[40px] sm:min-h-[36px] text-[14px]"
          />
        </div>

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

        <div className="sm:hidden">
          <select
            aria-label="Filter by category"
            value={categoryFilter}
            onChange={(e) =>
              setCategoryFilter(e.target.value as FilterCategory)
            }
            className="w-full h-[42px] px-3.5 rounded-[10px] bg-[var(--surface)] border border-[var(--separator-strong)] text-[14px] font-medium text-[var(--label)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            style={{ appearance: "auto", WebkitAppearance: "menulist" }}
          >
            <option value="All">All categories</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Unified calm inset list (Apple Notes / Linear style) */}
      {filtered.length === 0 ? (
        <div className="surface-card rounded-[18px] p-12 text-center">
          <p className="text-[16px] font-semibold text-[var(--label)]">
            {briefs.length === 0
              ? isGiver
                ? "No requests yet"
                : "No briefs yet"
              : "Nothing matches your filter"}
          </p>
          <p className="mt-1 text-[14px] text-[var(--label-2)]">
            {briefs.length === 0
              ? isGiver
                ? "Write a guided request to spot missing details before sending."
                : "Paste a client message or load the 3 sample briefs."
              : "Try clearing your search or switching categories."}
          </p>
          {briefs.length === 0 && (
            <div className="mt-5 flex justify-center gap-2">
              <Button variant="secondary" size="sm" onClick={handleRestoreSamples}>
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                Load Samples
              </Button>
            </div>
          )}
        </div>
      ) : (
        <ul className="surface-card rounded-[18px] divide-y divide-[var(--separator)] overflow-hidden">
          {filtered.map((brief) => {
            const openCount = countBlockingOpen(brief.items);
            const hasConflicts = brief.conflicts.length > 0;

            return (
              <li
                key={brief.id}
                className="group flex items-center gap-2 pr-3 hover:bg-[var(--surface-2)] transition-hig"
              >
                <Link
                  href={`/workspace/${brief.id}`}
                  className="flex-1 min-w-0 px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-6 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--accent)]"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <h2 className="text-[15.5px] font-semibold text-[var(--label)] truncate">
                        {brief.title}
                      </h2>
                      <span className="text-[12px] text-[var(--label-3)] shrink-0">
                        {brief.category}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[13.5px] text-[var(--label-2)] truncate">
                      {brief.sourceMessage || "Empty workspace — click to add message"}
                    </p>
                  </div>

                  <div className="flex items-center gap-3 shrink-0 text-[12.5px]">
                    {hasConflicts && (
                      <span
                        className="inline-flex items-center gap-1 font-medium text-[var(--status-review-fg)]"
                        title={`${brief.conflicts.length} scope conflict(s)`}
                      >
                        <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{brief.conflicts.length}</span>
                      </span>
                    )}
                    <span
                      className="inline-flex items-center gap-1 font-medium tabular-nums"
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
                      {openCount === 0 ? "Aligned" : `${openCount} open`}
                    </span>
                    <ChevronRight
                      className="w-4 h-4 text-[var(--label-3)] hidden sm:block"
                      aria-hidden="true"
                    />
                  </div>
                </Link>

                <button
                  type="button"
                  onClick={() => setPendingDelete(brief)}
                  aria-label={`Delete ${brief.title}`}
                  title="Delete"
                  className="min-w-[36px] min-h-[36px] rounded-full inline-flex items-center justify-center text-[var(--label-3)] hover:text-[var(--status-review-fg)] hover:bg-[var(--status-review-bg)] sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100 transition-hig cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                >
                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {/* New Brief Sheet */}
      <Sheet
        open={sheetOpen}
        onClose={() => {
          if (!analyzing) setSheetOpen(false);
        }}
        title="New Brief"
        description="Paste a client message (English or Hinglish). Missing details stay To be confirmed."
      >
        <form onSubmit={handleAnalyzeNew} className="space-y-4">
          <div>
            <label
              htmlFor="new-brief-category"
              className="block text-[13px] font-medium text-[var(--label)] mb-1.5"
            >
              Category
            </label>
            <select
              id="new-brief-category"
              value={selectedCategory}
              onChange={(e) =>
                setSelectedCategory(e.target.value as Category | "auto")
              }
              className="w-full h-[44px] px-3.5 rounded-[12px] bg-[var(--surface)] border border-[var(--separator-strong)] text-[15px] text-[var(--label)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
              style={{ appearance: "auto", WebkitAppearance: "menulist" }}
            >
              <option value="auto">Auto-detect</option>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="new-brief-message"
              className="block text-[13px] font-medium text-[var(--label)] mb-1.5"
            >
              Client Message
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

          <p className="text-[12px] text-[var(--label-3)] leading-relaxed">
            Remove passwords and personal details first. With a Gemini key set, text is sent to Google Gemini.{" "}
            <a
              href="https://ai.google.dev/gemini-api/terms"
              target="_blank"
              rel="noopener noreferrer"
              className="text-[var(--label-2)] underline underline-offset-2"
            >
              Data policy
            </a>
          </p>

          <div className="flex items-center justify-end gap-2 pt-1">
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
                  Analyzing…
                </>
              ) : (
                "Analyze Message"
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
        description="Paste a BriefReady link to open a shared request, questions, or answers."
      >
        <form onSubmit={handleImportLinkSubmit} className="space-y-4">
          <Input
            id="import-link-input"
            aria-label="BriefReady share link"
            placeholder="https://…/shared#data=…"
            value={importLink}
            onChange={(e) => setImportLink(e.target.value)}
            className="font-mono text-[13px]"
          />
          {importError && (
            <p className="text-[13px] text-[var(--status-review-fg)]">
              {importError}
            </p>
          )}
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
        description="Removes this brief from your device. You can tap Undo right after."
      >
        <div className="flex items-center justify-end gap-2 pt-1">
          <Button variant="secondary" onClick={() => setPendingDelete(null)}>
            Cancel
          </Button>
          <Button variant="destructive" onClick={handleConfirmDelete}>
            <Trash2 className="w-4 h-4" aria-hidden="true" />
            Delete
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
