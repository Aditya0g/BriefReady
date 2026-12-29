"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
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

const PRIMARY_DIMS = ["Goal", "Timeline", "Budget"];

function RequestComposerInner() {
  const router = useRouter();
  const { showToast } = useApp();

  const [category, setCategory] = useState<Category>("Website");
  const [title, setTitle] = useState("");
  const [summary, setSummary] = useState("");
  const [fields, setFields] = useState<Record<string, string>>({});
  const [showMoreDims, setShowMoreDims] = useState(false);
  const [shareBrief, setShareBrief] = useState<Brief | null>(null);
  const [error, setError] = useState<string | null>(null);

  const dims = CORE_DIMENSIONS[category];
  const topDims = dims.filter((d) => PRIMARY_DIMS.includes(d));
  const extraDims = dims.filter((d) => !PRIMARY_DIMS.includes(d));

  const gapPreview = useMemo(() => {
    const combinedParts: string[] = [];
    if (summary.trim()) combinedParts.push(summary.trim());
    for (const d of dims) {
      const val = fields[d]?.trim();
      if (val) combinedParts.push(`${d}: ${val}`);
    }
    const sourceMessage = combinedParts.join("\n");
    const mock = analyzeWithMock(sourceMessage || " ", category);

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

    return {
      sourceMessage,
      items,
      conflicts: mock.conflicts,
      openCount: countBlockingOpen(items),
    };
  }, [category, summary, fields, dims]);

  const handleCreateAndShare = (e: React.FormEvent) => {
    e.preventDefault();
    const hasContent =
      summary.trim().length >= 3 ||
      Object.values(fields).some((v) => v.trim().length > 0);
    if (!hasContent) {
      setError("Describe what you need or fill in at least one field.");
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
    showToast("Request saved", "success");
  };

  return (
    <div className="max-w-[960px] mx-auto w-full px-4 sm:px-6 py-8 sm:py-10 space-y-6">
      <div>
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-1 text-[13px] font-medium text-[var(--label-2)] hover:text-[var(--accent)] transition-hig rounded"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          My Requests
        </Link>
        <h1 className="text-[30px] font-semibold tracking-[-0.025em] text-[var(--label)] mt-1.5">
          Write a Request
        </h1>
        <p className="mt-1 text-[14.5px] text-[var(--label-2)]">
          Share what you know. Anything blank stays honestly marked “To be confirmed”.
        </p>
      </div>

      <form
        onSubmit={handleCreateAndShare}
        className="grid lg:grid-cols-12 gap-6 items-start"
      >
        <div className="lg:col-span-8 surface-card rounded-[18px] p-6 space-y-5">
          <div className="grid sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label
                htmlFor="req-title"
                className="block text-[13px] font-medium text-[var(--label)] mb-1.5"
              >
                Title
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
                className="block text-[13px] font-medium text-[var(--label)] mb-1.5"
              >
                Type
              </label>
              <select
                id="req-category"
                value={category}
                onChange={(e) => {
                  setCategory(e.target.value as Category);
                  setFields({});
                }}
                className="w-full h-[44px] px-3.5 rounded-[12px] bg-[var(--surface)] border border-[var(--separator-strong)] text-[15px] text-[var(--label)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                style={{ appearance: "auto", WebkitAppearance: "menulist" }}
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="req-summary"
              className="block text-[13px] font-medium text-[var(--label)] mb-1.5"
            >
              What do you need?
            </label>
            <Textarea
              id="req-summary"
              rows={4}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="Describe the project in your own words (English or Hinglish)…"
            />
          </div>

          <div className="pt-2 border-t border-[var(--separator)] space-y-4">
            <div className="grid sm:grid-cols-3 gap-3.5">
              {topDims.map((dim) => (
                <div key={dim}>
                  <label
                    htmlFor={`req-dim-${dim}`}
                    className="block text-[13px] font-medium text-[var(--label-2)] mb-1"
                  >
                    {dim}
                  </label>
                  <Input
                    id={`req-dim-${dim}`}
                    placeholder="Optional"
                    value={fields[dim] ?? ""}
                    onChange={(e) =>
                      setFields((prev) => ({ ...prev, [dim]: e.target.value }))
                    }
                  />
                </div>
              ))}
            </div>

            {extraDims.length > 0 && (
              <div>
                <button
                  type="button"
                  aria-expanded={showMoreDims}
                  onClick={() => setShowMoreDims((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[var(--accent)] hover:underline cursor-pointer"
                >
                  {showMoreDims ? (
                    <ChevronUp className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="w-4 h-4" aria-hidden="true" />
                  )}
                  {showMoreDims
                    ? "Hide extra details"
                    : `Add more details (${extraDims.join(", ")})`}
                </button>

                {showMoreDims && (
                  <div className="mt-3 grid sm:grid-cols-2 gap-3.5">
                    {extraDims.map((dim) => (
                      <div key={dim}>
                        <label
                          htmlFor={`req-dim-${dim}`}
                          className="block text-[13px] font-medium text-[var(--label-2)] mb-1"
                        >
                          {dim}
                        </label>
                        <Input
                          id={`req-dim-${dim}`}
                          placeholder="To be confirmed"
                          value={fields[dim] ?? ""}
                          onChange={(e) =>
                            setFields((prev) => ({
                              ...prev,
                              [dim]: e.target.value,
                            }))
                          }
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {error && (
            <p role="alert" className="text-[13.5px] text-[var(--status-review-fg)]">
              {error}
            </p>
          )}
        </div>

        {/* Calm Pre-Send Check sidebar */}
        <aside className="lg:col-span-4 surface-card rounded-[18px] p-5 space-y-4 lg:sticky lg:top-[76px]">
          <div className="space-y-1">
            <p className="text-[12px] font-semibold uppercase tracking-[0.06em] text-[var(--label-3)]">
              Pre-Send Check
            </p>
            <p
              className="inline-flex items-center gap-1.5 text-[14px] font-semibold"
              style={{
                color:
                  gapPreview.openCount === 0
                    ? "var(--status-confirmed-fg)"
                    : "var(--status-unclear-fg)",
              }}
            >
              {gapPreview.openCount === 0 ? (
                <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
              ) : (
                <AlertTriangle className="w-4 h-4" aria-hidden="true" />
              )}
              {formatBlockingLabel(gapPreview.openCount)}
            </p>
          </div>

          {gapPreview.conflicts.length > 0 && (
            <div className="space-y-2">
              {gapPreview.conflicts.map((c) => (
                <p
                  key={c.id}
                  className="text-[12.5px] text-[var(--status-review-fg)] flex items-start gap-1.5 leading-snug"
                >
                  <ShieldAlert className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{c.message}</span>
                </p>
              ))}
            </div>
          )}

          <p className="text-[13px] text-[var(--label-2)] leading-relaxed">
            You can send now even with open items — the other person can reply with structured questions in one click.
          </p>

          <Button type="submit" variant="primary" className="w-full">
            <Send className="w-4 h-4" aria-hidden="true" />
            Create &amp; Share Link
          </Button>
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
          onLinkCopied={() => showToast("Request link copied", "success")}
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
