"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  Send,
  ShieldAlert,
} from "lucide-react";
import { AuthGuard } from "@/components/nav/AuthGuard";
import { Button } from "@/components/ui/Button";
import { Input, Textarea } from "@/components/ui/Input";
import { ShareSheet } from "@/components/workspace/ShareSheet";
import { useApp } from "@/components/AppProvider";
import { analyzeWithMock } from "@/lib/mockAnalyzer";
import { saveBrief } from "@/lib/storage";
import {
  CATEGORIES,
  CORE_DIMENSIONS,
  countBlockingOpen,
  createBriefItem,
  formatBlockingLabel,
  type Brief,
  type Category,
} from "@/lib/types";

function RequestComposerInner() {
  const router = useRouter();
  const { showToast } = useApp();

  const [category, setCategory] = useState<Category>("Website");
  const [title, setTitle] = useState("");
  const [summary, setSummary] = useState("");
  const [fields, setFields] = useState<Record<string, string>>({});
  const [shareBrief, setShareBrief] = useState<Brief | null>(null);
  const [error, setError] = useState<string | null>(null);

  const dims = CORE_DIMENSIONS[category];

  // Live pre-send gap check powered by deterministic analyzer
  const gapPreview = useMemo(() => {
    const combinedParts: string[] = [];
    if (summary.trim()) combinedParts.push(summary.trim());
    for (const d of dims) {
      const val = fields[d]?.trim();
      if (val) combinedParts.push(`${d}: ${val}`);
    }
    const sourceMessage = combinedParts.join("\n");
    const mock = analyzeWithMock(sourceMessage || " ", category);

    // Override items where the task giver explicitly typed a value in the guided form
    const items = dims.map((dim) => {
      const explicitVal = fields[dim]?.trim();
      if (explicitVal) {
        return createBriefItem({
          dimension: dim,
          value: explicitVal,
          quote: `${dim}: ${explicitVal}`,
          quoteSource: "original",
          valueSource: "extracted",
          status: "confirmed",
          blocking: false,
        });
      }
      const fromMock = mock.items.find((i) => i.dimension === dim);
      return (
        fromMock ??
        createBriefItem({
          dimension: dim,
          value: "To be confirmed",
          quote: null,
          status: "missing",
          blocking: true,
        })
      );
    });

    const openCount = countBlockingOpen(items);
    return { sourceMessage, items, conflicts: mock.conflicts, openCount };
  }, [category, summary, fields, dims]);

  const handleCreateAndShare = (e: React.FormEvent) => {
    e.preventDefault();
    const hasContent =
      summary.trim().length >= 3 ||
      Object.values(fields).some((v) => v.trim().length > 0);
    if (!hasContent) {
      setError("Describe what you need or fill in at least one detail first.");
      return;
    }
    setError(null);
    const now = new Date().toISOString();
    const brief: Brief = {
      id: `req-${Date.now().toString(36)}-${Math.random()
        .toString(36)
        .slice(2, 6)}`,
      title:
        title.trim() ||
        analyzeWithMock(gapPreview.sourceMessage, category).title,
      category,
      sourceMessage: gapPreview.sourceMessage,
      items: gapPreview.items,
      conflicts: gapPreview.conflicts,
      replies: [],
      analyzedBy: "demo",
      roleOrigin: "giver",
      handoffStage: "awaiting_questions",
      createdAt: now,
      updatedAt: now,
    };
    saveBrief(brief);
    setShareBrief(brief);
    showToast("Request saved — ready to share", "success");
  };

  return (
    <div className="max-w-[1200px] mx-auto w-full px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      <div>
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[var(--label-2)] hover:text-[var(--accent)] transition-hig rounded"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          My Requests
        </Link>
        <h1 className="text-[28px] sm:text-[32px] font-semibold tracking-[-0.025em] text-[var(--label)] mt-2">
          Write a Clear Request
        </h1>
        <p className="mt-1 text-[15px] text-[var(--label-2)] max-w-[680px]">
          Fill in what you already know and leave the rest blank — our live check flags missing details and contradictions before you share it.
        </p>
      </div>

      <form
        onSubmit={handleCreateAndShare}
        className="grid lg:grid-cols-12 gap-5 items-start"
      >
        {/* Left: Guided Composer */}
        <div className="lg:col-span-7 space-y-5">
          <div className="surface-card rounded-[20px] p-5 sm:p-6 space-y-4">
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="req-title"
                  className="block text-[13px] font-semibold text-[var(--label)] mb-1.5"
                >
                  Request Title
                </label>
                <Input
                  id="req-title"
                  placeholder="e.g. Bakery Website Redesign"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </div>

              <div>
                <label
                  htmlFor="req-category"
                  className="block text-[13px] font-semibold text-[var(--label)] mb-1.5"
                >
                  Project Type
                </label>
                <div className="relative">
                  <select
                    id="req-category"
                    value={category}
                    onChange={(e) => {
                      setCategory(e.target.value as Category);
                      setFields({});
                    }}
                    className="appearance-none w-full min-h-[44px] pl-3.5 pr-10 rounded-[12px] bg-[var(--surface)] border border-[var(--separator-strong)] text-[15px] text-[var(--label)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                  >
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
            </div>

            <div>
              <label
                htmlFor="req-summary"
                className="block text-[13px] font-semibold text-[var(--label)] mb-1.5"
              >
                Overview in your own words
              </label>
              <Textarea
                id="req-summary"
                rows={4}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="Describe what you're trying to achieve (English or Hinglish)…"
              />
            </div>
          </div>

          <div className="surface-card rounded-[20px] p-5 sm:p-6 space-y-4">
            <div>
              <h2 className="text-[16px] font-semibold text-[var(--label)]">
                Key {category} Details
              </h2>
              <p className="text-[13px] text-[var(--label-2)] mt-0.5">
                Leave anything undecided blank — it will be marked “To be confirmed”.
              </p>
            </div>
            <div className="grid sm:grid-cols-2 gap-3.5">
              {dims.map((dim) => (
                <div key={dim}>
                  <label
                    htmlFor={`req-dim-${dim}`}
                    className="block text-[13px] font-medium text-[var(--label)] mb-1"
                  >
                    {dim}
                  </label>
                  <Input
                    id={`req-dim-${dim}`}
                    placeholder="To be confirmed"
                    value={fields[dim] ?? ""}
                    onChange={(e) =>
                      setFields((prev) => ({ ...prev, [dim]: e.target.value }))
                    }
                  />
                </div>
              ))}
            </div>
          </div>

          {error && (
            <p
              role="alert"
              className="text-[14px] text-[var(--status-review-fg)] bg-[var(--status-review-bg)] border border-[var(--status-review-border)] rounded-[12px] px-4 py-3"
            >
              {error}
            </p>
          )}
        </div>

        {/* Right: Live Pre-Send Gap Check */}
        <aside className="lg:col-span-5 surface-card rounded-[20px] p-5 sm:p-6 space-y-4 lg:sticky lg:top-[86px]">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-[var(--separator)]">
            <h2 className="text-[16px] font-semibold text-[var(--label)]">
              Pre-Send Check
            </h2>
            <span
              className="inline-flex items-center gap-1.5 text-[12px] font-semibold px-2.5 py-1 rounded-full border"
              style={{
                color:
                  gapPreview.openCount === 0
                    ? "var(--status-confirmed-fg)"
                    : "var(--status-unclear-fg)",
                backgroundColor:
                  gapPreview.openCount === 0
                    ? "var(--status-confirmed-bg)"
                    : "var(--status-unclear-bg)",
                borderColor:
                  gapPreview.openCount === 0
                    ? "var(--status-confirmed-border)"
                    : "var(--status-unclear-border)",
              }}
            >
              {gapPreview.openCount === 0 ? (
                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              {formatBlockingLabel(gapPreview.openCount)}
            </span>
          </div>

          {gapPreview.conflicts.length > 0 && (
            <div className="space-y-2">
              {gapPreview.conflicts.map((c) => (
                <div
                  key={c.id}
                  className="rounded-[12px] p-3 bg-[var(--status-review-bg)] border border-[var(--status-review-border)] text-[13px] text-[var(--status-review-fg)] flex items-start gap-2"
                >
                  <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{c.message}</span>
                </div>
              ))}
            </div>
          )}

          <div className="space-y-2">
            <p className="text-[12px] font-semibold uppercase tracking-[0.05em] text-[var(--label-3)]">
              Checklist
            </p>
            <ul className="space-y-1.5 max-h-[300px] overflow-y-auto pr-1">
              {gapPreview.items.map((item) => (
                <li
                  key={item.id}
                  className="flex items-center justify-between gap-2 text-[13px] py-1"
                >
                  <span className="font-medium text-[var(--label)]">
                    {item.dimension}
                  </span>
                  <span
                    className={
                      item.status === "confirmed"
                        ? "text-[var(--status-confirmed-fg)] font-semibold"
                        : "text-[var(--label-3)] italic"
                    }
                  >
                    {item.status === "confirmed" ? "Ready" : "To be confirmed"}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <div className="pt-3 border-t border-[var(--separator)] space-y-2.5">
            <Button type="submit" variant="primary" className="w-full">
              <Send className="w-4 h-4" aria-hidden="true" />
              Create &amp; Share Request Link
            </Button>
            <p className="text-[12px] text-center text-[var(--label-3)]">
              It’s okay to leave details open — the other person can send back follow-up questions in one click.
            </p>
          </div>
        </aside>
      </form>

      {shareBrief && (
        <ShareSheet
          open={Boolean(shareBrief)}
          onClose={() => {
            const id = shareBrief.id;
            setShareBrief(null);
            router.push(`/workspace/${id}`);
          }}
          brief={shareBrief}
          kind="request"
          onLinkCopied={() => showToast("Request share link copied", "success")}
        />
      )}
    </div>
  );
}

export default function NewRequestPage() {
  return (
    <AuthGuard>
      <RequestComposerInner />
    </AuthGuard>
  );
}
