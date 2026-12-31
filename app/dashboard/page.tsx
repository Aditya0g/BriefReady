"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  ClipboardEdit,
  Compass,
  Eye,
  Link2,
  Loader2,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import { AuthGuard } from "@/components/nav/AuthGuard";
import { Button } from "@/components/ui/Button";
import { Input, Textarea } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Sheet } from "@/components/ui/Sheet";
import { MatchTalentDrawer } from "@/components/workspace/MatchTalentDrawer";
import { useApp } from "@/components/AppProvider";
import {
  CATEGORIES,
  countBlockingOpen,
  formatBlockingLabel,
  type Brief,
  type Category,
} from "@/lib/types";

type FilterCategory = "All" | Category;
type ScopeFilter = "all" | "mine" | "others";

function DashboardContent() {
  const router = useRouter();
  const {
    session,
    role,
    settings,
    showToast,
    briefs,
    orders,
    syncBrief,
    removeBrief,
    restoreBrief,
    resetEverything,
  } = useApp();

  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<FilterCategory>("All");
  const [scopeFilter, setScopeFilter] = useState<ScopeFilter>("all");

  const [sheetOpen, setSheetOpen] = useState(false);
  const [customTitle, setCustomTitle] = useState("");
  const [clientNameInput, setClientNameInput] = useState("");
  const [message, setMessage] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<Category | "auto">(
    "auto"
  );
  const [analyzing, setAnalyzing] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [renameTarget, setRenameTarget] = useState<Brief | null>(null);
  const [renameValue, setRenameValue] = useState("");

  const [importOpen, setImportOpen] = useState(false);
  const [importLink, setImportLink] = useState("");
  const [importError, setImportError] = useState<string | null>(null);

  const [pendingDelete, setPendingDelete] = useState<{
    brief: Brief;
    index: number;
  } | null>(null);
  const [matchBrief, setMatchBrief] = useState<Brief | null>(null);

  const isOwnBrief = (b: Brief) =>
    Boolean(
      session &&
        (b.ownerId === session.id ||
          (b.giverId === session.id && role === "giver") ||
          (b.assignedDoerId === session.id && role === "doer"))
    );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return briefs.filter((b) => {
      const catOk = categoryFilter === "All" || b.category === categoryFilter;
      if (!catOk) return false;

      if (scopeFilter === "mine") {
        const mine =
          Boolean(session) &&
          (b.ownerId === session?.id ||
            (role === "giver" && b.giverId === session?.id) ||
            (role === "doer" && b.assignedDoerId === session?.id));
        if (!mine) return false;
      } else if (scopeFilter === "others") {
        const isMine =
          Boolean(session) &&
          (b.ownerId === session?.id ||
            (role === "giver" && b.giverId === session?.id) ||
            (role === "doer" && b.assignedDoerId === session?.id));
        if (isMine) return false;
      }

      if (!q) return true;
      return (
        b.title.toLowerCase().includes(q) ||
        b.sourceMessage.toLowerCase().includes(q) ||
        b.category.toLowerCase().includes(q) ||
        (b.clientName ?? "").toLowerCase().includes(q) ||
        (b.doerName ?? "").toLowerCase().includes(q)
      );
    });
  }, [briefs, search, categoryFilter, scopeFilter, session, role]);

  const totalOpenQuestions = useMemo(
    () => briefs.reduce((sum, b) => sum + countBlockingOpen(b.items), 0),
    [briefs]
  );

  const handleAnalyzeNew = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = message.trim();
    if (cleaned.length < 3) {
      setFormError("Paste a message first.");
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
      const resolvedClient =
        clientNameInput.trim() ||
        (role === "giver" && session && !session.isGuest
          ? session.name
          : undefined);
      const brief: Brief = {
        id: `brief-${Date.now().toString(36)}-${Math.random()
          .toString(36)
          .slice(2, 6)}`,
        title: customTitle.trim() || data.title,
        category: data.category,
        sourceMessage: cleaned,
        items: data.items,
        conflicts: data.conflicts ?? [],
        replies: [],
        analyzedBy: data.analyzedBy,
        roleOrigin: role,
        ownerId: session?.id,
        ownerRole: role,
        giverId: role === "giver" ? session?.id : undefined,
        visibility: role === "giver" ? "shared" : "private",
        clientName: resolvedClient,
        isPublished: role === "giver",
        handoffStage:
          countBlockingOpen(data.items) === 0 ? "aligned" : "draft_request",
        createdAt: now,
        updatedAt: now,
      };

      syncBrief(brief);
      setSheetOpen(false);
      setCustomTitle("");
      setClientNameInput("");
      setMessage("");
      setSelectedCategory("auto");
      if (data.fallbackReason) {
        showToast(data.fallbackReason, "warning");
      } else {
        showToast("Brief created", "success");
      }
      router.push(`/workspace/${brief.id}`);
    } catch {
      setFormError("Network error. Try again.");
    } finally {
      setAnalyzing(false);
    }
  };

  const handleConfirmDelete = () => {
    if (!pendingDelete) return;
    const { brief, index } = pendingDelete;
    removeBrief(brief.id);
    setPendingDelete(null);
    showToast(`Deleted "${brief.title}"`, "info", {
      label: "Undo",
      onClick: () => {
        restoreBrief(brief, index);
        showToast("Restored", "success");
      },
    });
  };

  const handleImportLinkSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = importLink.trim();
    const hashIdx = cleaned.indexOf("#data=");
    const codeMatch = cleaned.match(/[?&]code=([a-zA-Z0-9_-]+)/);
    if (hashIdx >= 0) {
      setImportError(null);
      setImportOpen(false);
      setImportLink("");
      router.push(`/shared${cleaned.slice(hashIdx)}`);
      return;
    }
    if (codeMatch) {
      setImportError(null);
      setImportOpen(false);
      setImportLink("");
      router.push(`/shared?code=${encodeURIComponent(codeMatch[1])}`);
      return;
    }
    setImportError("Paste a valid BriefReady share link.");
  };

  const isGiver = role === "giver";

  return (
    <div className="max-w-[960px] mx-auto w-full px-4 sm:px-6 py-8 sm:py-10 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-[30px] sm:text-[32px] font-semibold tracking-[-0.025em] text-[var(--label)]">
            {isGiver ? "Requests" : "Briefs"}
          </h1>
          <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[12px] font-medium bg-[var(--surface)] border border-[var(--separator)] text-[var(--label-2)] tabular-nums">
            {formatBlockingLabel(totalOpenQuestions)}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={() => setImportOpen(true)}>
            <Link2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Import Link</span>
          </Button>
          {isGiver ? (
            <Link
              href="/request/new"
              className="inline-flex items-center justify-center gap-1.5 font-medium rounded-full transition-hig min-h-[40px] sm:min-h-[36px] px-4 text-[13.5px] bg-[var(--accent)] text-[var(--on-accent)] hover:bg-[var(--accent-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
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

      {/* Scope + Filter toolbar */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <SegmentedControl<ScopeFilter>
            ariaLabel="Filter by ownership"
            value={scopeFilter}
            onChange={setScopeFilter}
            options={
              isGiver
                ? [
                    { value: "all", label: "All Projects" },
                    { value: "mine", label: "My Requests" },
                    { value: "others", label: "Community" },
                  ]
                : [
                    { value: "all", label: "All Briefs" },
                    { value: "others", label: "Open Briefs" },
                    { value: "mine", label: "My Work" },
                  ]
            }
          />
          <div className="relative flex-1 min-w-[200px] max-w-[300px]">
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
          <Select
            aria-label="Filter by category"
            wrapperClassName="w-full"
            value={categoryFilter}
            onChange={(e) =>
              setCategoryFilter(e.target.value as FilterCategory)
            }
            className="!h-[42px] !rounded-[10px] !text-[14px] font-medium"
          >
            <option value="All">All categories</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </Select>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="surface-card rounded-[18px] p-12 text-center space-y-3">
          <p className="text-[16px] font-semibold text-[var(--label)]">
            {briefs.length === 0 ? "No briefs" : "No matches"}
          </p>
          {briefs.length === 0 && (
            <div className="flex justify-center">
              <Button
                variant="secondary"
                size="sm"
                onClick={async () => {
                  await resetEverything();
                  showToast("Samples restored", "success");
                }}
              >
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
            const originalIndex = briefs.findIndex((b) => b.id === brief.id);
            const linkedOrder =
              (brief.linkedOrderId
                ? orders.find((o) => o.id === brief.linkedOrderId)
                : undefined) ?? orders.find((o) => o.briefId === brief.id);

            const canManage = isOwnBrief(brief) && !brief.isDemo;
            const isOtherGiverPost =
              isGiver &&
              Boolean(brief.giverId) &&
              brief.giverId !== session?.id;
            const isAssignedElsewhere =
              !isGiver &&
              Boolean(brief.assignedDoerId) &&
              brief.assignedDoerId !== session?.id;
            const showViewOnly = isOtherGiverPost || isAssignedElsewhere;

            return (
              <li
                key={brief.id}
                className="group flex items-center gap-1 pr-3 hover:bg-[var(--surface-2)] transition-hig"
              >
                <Link
                  href={`/workspace/${brief.id}`}
                  className="flex-1 min-w-0 px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-6 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--accent)]"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-[15.5px] font-semibold text-[var(--label)] truncate">
                        {brief.title}
                      </h2>
                      <span className="text-[12px] text-[var(--label-3)] shrink-0">
                        {brief.category}
                      </span>
                      {brief.clientName && (
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-[var(--surface-2)] border border-[var(--separator)] text-[var(--label-2)] shrink-0">
                          From {brief.clientName}
                        </span>
                      )}
                      {showViewOnly && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-[var(--surface-inset)] text-[var(--label-2)] shrink-0">
                          <Eye className="w-3 h-3" aria-hidden="true" />
                          View only
                        </span>
                      )}
                      {linkedOrder ? (
                        <span
                          className="px-2 py-0.5 rounded-full text-[11px] font-semibold shrink-0"
                          style={{
                            backgroundColor:
                              linkedOrder.status === "completed"
                                ? "var(--status-confirmed-bg)"
                                : linkedOrder.status === "review"
                                  ? "var(--status-unclear-bg)"
                                  : "var(--accent-soft)",
                            color:
                              linkedOrder.status === "completed"
                                ? "var(--status-confirmed-fg)"
                                : linkedOrder.status === "review"
                                  ? "var(--status-unclear-fg)"
                                  : "var(--accent)",
                          }}
                        >
                          {linkedOrder.statusLabel}
                        </span>
                      ) : brief.proposal?.status === "pending" ? (
                        <span
                          className="px-2 py-0.5 rounded-full text-[11px] font-semibold shrink-0"
                          style={{
                            backgroundColor: "var(--accent-soft)",
                            color: "var(--accent)",
                          }}
                        >
                          Proposal ${brief.proposal.price}
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-0.5 text-[13.5px] text-[var(--label-2)] truncate">
                      {brief.sourceMessage || "Empty"}
                    </p>
                  </div>

                  <div className="flex items-center gap-3 shrink-0 text-[12.5px]">
                    {hasConflicts && (
                      <span className="inline-flex items-center gap-1 font-medium text-[var(--status-review-fg)]">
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

                {isGiver && canManage && (
                  <button
                    type="button"
                    onClick={() => setMatchBrief(brief)}
                    aria-label={`Match talent for ${brief.title}`}
                    title="Match Talent"
                    className="hidden sm:inline-flex min-w-[34px] min-h-[34px] rounded-full items-center justify-center text-[var(--label-3)] hover:text-[var(--accent)] hover:bg-[var(--accent)]/10 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-hig cursor-pointer"
                  >
                    <Compass className="w-4 h-4" aria-hidden="true" />
                  </button>
                )}

                {canManage && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setRenameTarget(brief);
                        setRenameValue(brief.title);
                      }}
                      aria-label={`Rename ${brief.title}`}
                      title="Rename"
                      className="min-w-[34px] min-h-[34px] rounded-full inline-flex items-center justify-center text-[var(--label-3)] hover:text-[var(--accent)] hover:bg-[var(--accent)]/10 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100 transition-hig cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                    >
                      <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setPendingDelete({ brief, index: originalIndex })
                      }
                      aria-label={`Delete ${brief.title}`}
                      title="Delete"
                      className="min-w-[34px] min-h-[34px] rounded-full inline-flex items-center justify-center text-[var(--label-3)] hover:text-[var(--status-review-fg)] hover:bg-[var(--status-review-bg)] sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100 transition-hig cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </>
                )}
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
      >
        <form onSubmit={handleAnalyzeNew} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="new-brief-title"
                className="block text-[13px] font-medium text-[var(--label)] mb-1.5"
              >
                Brief Title
              </label>
              <Input
                id="new-brief-title"
                placeholder="e.g. Rahul — SaaS Landing Page"
                value={customTitle}
                onChange={(e) => setCustomTitle(e.target.value)}
                disabled={analyzing}
              />
            </div>

            <div>
              <label
                htmlFor="new-brief-client"
                className="block text-[13px] font-medium text-[var(--label)] mb-1.5"
              >
                {role === "giver" ? "Your Name" : "Client Name"}
              </label>
              <Input
                id="new-brief-client"
                placeholder="e.g. Rahul"
                value={clientNameInput}
                onChange={(e) => setClientNameInput(e.target.value)}
                disabled={analyzing}
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="new-brief-category"
              className="block text-[13px] font-medium text-[var(--label)] mb-1.5"
            >
              Category
            </label>
            <Select
              id="new-brief-category"
              wrapperClassName="w-full"
              value={selectedCategory}
              onChange={(e) =>
                setSelectedCategory(e.target.value as Category | "auto")
              }
            >
              <option value="auto">Auto-detect</option>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Select>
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
              placeholder="Paste message…"
              disabled={analyzing}
            />
            {formError && (
              <p className="mt-1.5 text-[13px] text-[var(--status-review-fg)]">
                {formError}
              </p>
            )}
          </div>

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
                "Analyze"
              )}
            </Button>
          </div>
        </form>
      </Sheet>

      {/* Import Share Link Sheet */}
      <Sheet
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title="Import Link"
      >
        <form onSubmit={handleImportLinkSubmit} className="space-y-4">
          <Input
            id="import-link-input"
            aria-label="Share link"
            placeholder="https://…/shared?code=… or #data=…"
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
              Open
            </Button>
          </div>
        </form>
      </Sheet>

      {/* Rename Brief Sheet */}
      <Sheet
        open={Boolean(renameTarget)}
        onClose={() => setRenameTarget(null)}
        title="Rename Brief"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!renameTarget) return;
            const cleaned = renameValue.trim();
            if (!cleaned) return;
            syncBrief({
              ...renameTarget,
              title: cleaned,
              updatedAt: new Date().toISOString(),
            });
            setRenameTarget(null);
            showToast("Renamed", "success");
          }}
          className="space-y-4"
        >
          <Input
            id="rename-brief-input"
            aria-label="Brief title"
            placeholder="Enter a clear title…"
            value={renameValue}
            onChange={(e) => setRenameValue(e.target.value)}
            autoFocus
            required
          />
          <div className="flex items-center justify-end gap-2">
            <Button variant="secondary" onClick={() => setRenameTarget(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={!renameValue.trim()}>
              Save
            </Button>
          </div>
        </form>
      </Sheet>

      {/* Delete Confirmation Sheet */}
      <Sheet
        open={Boolean(pendingDelete)}
        onClose={() => setPendingDelete(null)}
        title={`Delete "${pendingDelete?.brief.title ?? ""}"?`}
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

      {/* Match Talent Drawer */}
      <MatchTalentDrawer
        open={Boolean(matchBrief)}
        onClose={() => setMatchBrief(null)}
        brief={matchBrief}
      />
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
