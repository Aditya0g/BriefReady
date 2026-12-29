"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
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
  const { session, settings, showToast } = useApp();

  const [briefs, setBriefs] = useState<Brief[]>([]);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<FilterCategory>("All");

  // New Brief Sheet state
  const [sheetOpen, setSheetOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<Category | "auto">(
    "auto"
  );
  const [analyzing, setAnalyzing] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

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

  const handleDelete = (id: string, title: string) => {
    deleteBrief(id);
    setBriefs(loadBriefs());
    showToast(`Deleted "${title}"`, "info");
  };

  const handleRestoreSamples = () => {
    restoreSampleBriefs();
    setBriefs(loadBriefs());
    showToast("Sample briefs restored", "success");
  };

  return (
    <div className="max-w-[1200px] mx-auto w-full px-4 sm:px-6 py-8 sm:py-10 space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[13px] font-medium text-[var(--label-2)]">
            Welcome, {session?.isGuest ? "Guest" : session?.name}
          </p>
          <h1 className="text-[32px] font-semibold tracking-[-0.025em] text-[var(--label)] mt-0.5">
            Briefs Workspace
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
              {briefs.length === 1 ? "brief" : "briefs"}
            </span>
          </p>
        </div>

        <Button variant="primary" onClick={() => setSheetOpen(true)}>
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>New Brief</span>
        </Button>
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
            placeholder="Search briefs or client quotes…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-10"
          />
        </div>

        <SegmentedControl<FilterCategory>
          ariaLabel="Filter briefs by category"
          value={categoryFilter}
          onChange={setCategoryFilter}
          options={[
            { value: "All", label: "All" },
            ...CATEGORIES.map((c) => ({ value: c, label: c })),
          ]}
        />
      </div>

      {/* Grid */}
      {filtered.length === 0 ? (
        <div className="surface-card rounded-[20px] p-12 text-center">
          <p className="text-[17px] font-semibold text-[var(--label)]">
            {briefs.length === 0
              ? "No saved briefs yet"
              : "No briefs match your filter"}
          </p>
          <p className="mt-1.5 text-[14px] text-[var(--label-2)]">
            {briefs.length === 0
              ? "Paste a client message to create your first grounded brief, or load the 3 sample briefs."
              : "Try clearing your search query or switching categories."}
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            <Button variant="primary" onClick={() => setSheetOpen(true)}>
              <Plus className="w-4 h-4" aria-hidden="true" />
              New Brief
            </Button>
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
            return (
              <article
                key={brief.id}
                className="surface-card rounded-[20px] p-5 flex flex-col justify-between gap-4 hover:border-[var(--separator-strong)] transition-hig"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[12px] font-medium bg-[var(--surface-inset)] text-[var(--label-2)] border border-[var(--separator)]">
                      {brief.category}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleDelete(brief.id, brief.title)}
                      aria-label={`Delete ${brief.title}`}
                      className="p-1.5 rounded-full text-[var(--label-3)] hover:text-[var(--status-review-fg)] hover:bg-[var(--status-review-bg)] transition-hig cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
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
                      {brief.analyzedBy === "gemini" ? "Gemini" : "Demo"}
                    </span>
                    <Link
                      href={`/workspace/${brief.id}`}
                      className="inline-flex items-center gap-1 text-[13px] font-semibold text-[var(--accent)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] rounded"
                    >
                      Open
                      <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </Link>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* New Brief Liquid Glass Sheet */}
      <Sheet
        open={sheetOpen}
        onClose={() => !analyzing && setSheetOpen(false)}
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
            <select
              id="new-brief-category"
              value={selectedCategory}
              onChange={(e) =>
                setSelectedCategory(e.target.value as Category | "auto")
              }
              className="w-full min-h-[44px] px-3.5 rounded-[12px] bg-[var(--surface)] border border-[var(--separator-strong)] text-[15px] text-[var(--label)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            >
              <option value="auto">Auto-detect from message</option>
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
              className="block text-[13px] font-semibold text-[var(--label)] mb-1.5"
            >
              Raw Client Message
            </label>
            <Textarea
              id="new-brief-message"
              rows={6}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder='Paste WhatsApp, email, or DM text exactly as received…'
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
            Remove passwords and sensitive personal details before analyzing. When a Gemini API key is configured, text is sent to Google Gemini.{" "}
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
