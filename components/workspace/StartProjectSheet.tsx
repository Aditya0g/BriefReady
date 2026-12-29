"use client";

import React, { useMemo, useState } from "react";
import { Briefcase, Send } from "lucide-react";
import { Sheet } from "@/components/ui/Sheet";
import { Button } from "@/components/ui/Button";
import { Input, Textarea } from "@/components/ui/Input";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import {
  buildMilestonesFromBrief,
  countBlockingOpen,
  type Brief,
} from "@/lib/types";

function parseBudgetDefault(brief: Brief): string {
  const budgetItem = brief.items.find(
    (i) => i.dimension.toLowerCase() === "budget" && i.status !== "missing"
  );
  const raw = budgetItem?.value ?? "";
  const usdMatch = raw.match(/\$\s*([\d,]+)/);
  if (usdMatch) {
    const n = Number(usdMatch[1].replace(/,/g, ""));
    if (Number.isFinite(n) && n >= 50) return String(Math.round(n));
  }
  const inrMatch = raw.match(/₹\s*([\d,]+)\s*(k)?/i);
  if (inrMatch) {
    const base = Number(inrMatch[1].replace(/,/g, ""));
    const amount = inrMatch[2] ? base * 1000 : base;
    if (Number.isFinite(amount) && amount > 0) {
      return String(Math.max(150, Math.round(amount / 85)));
    }
  }
  return brief.category === "App" ? "1200" : brief.category === "Website" ? "650" : "480";
}

function parseDaysDefault(brief: Brief): string {
  const timelineItem = brief.items.find(
    (i) => i.dimension.toLowerCase() === "timeline" && i.status !== "missing"
  );
  const raw = `${timelineItem?.value ?? ""} ${timelineItem?.quote ?? ""}`;
  const weeks = raw.match(/(\d+)\s*(?:-\s*\d+\s*)?week/i);
  if (weeks) return String(Math.max(1, Number(weeks[1]) * 7));
  const days = raw.match(/(\d+)\s*day/i);
  if (days) return String(Math.max(1, Number(days[1])));
  return "5";
}

export function StartProjectSheet({
  open,
  onClose,
  brief,
  defaultDoerName,
  onConfirm,
  onSendQuestions,
}: {
  open: boolean;
  onClose: () => void;
  brief: Brief;
  defaultDoerName?: string;
  onConfirm: (input: {
    mode: "start_now" | "send_proposal";
    title: string;
    price: number;
    deliveryDays: number;
    proposalNote?: string;
    sellerName?: string;
    milestones: ReturnType<typeof buildMilestonesFromBrief>;
  }) => Promise<void>;
  onSendQuestions?: () => Promise<void>;
}) {
  const [mode, setMode] = useState<"start_now" | "send_proposal">(() =>
    brief.roleOrigin === "giver" || Boolean(brief.clientName)
      ? "send_proposal"
      : "start_now"
  );
  const [title, setTitle] = useState(brief.title);
  const [sellerName, setSellerName] = useState(
    () => defaultDoerName || brief.doerName || ""
  );
  const [price, setPrice] = useState(() => parseBudgetDefault(brief));
  const [days, setDays] = useState(() => parseDaysDefault(brief));
  const [proposalNote, setProposalNote] = useState("");
  const [busy, setBusy] = useState(false);

  const milestones = useMemo(() => buildMilestonesFromBrief(brief), [brief]);
  const confirmedCount = brief.items.filter((i) => i.status === "confirmed").length;
  const openCount = countBlockingOpen(brief.items);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericPrice = Number(price);
    const numericDays = Number(days);
    if (!title.trim() || !Number.isFinite(numericPrice) || numericPrice <= 0) return;

    setBusy(true);
    try {
      await onConfirm({
        mode,
        title: title.trim(),
        price: Math.round(numericPrice),
        deliveryDays: Number.isFinite(numericDays) && numericDays > 0 ? Math.round(numericDays) : 5,
        proposalNote: proposalNote.trim() || undefined,
        sellerName: sellerName.trim() || undefined,
        milestones,
      });
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet open={open} onClose={onClose} title="Start Project">
      <form onSubmit={handleSubmit} className="space-y-4">
        <SegmentedControl<"start_now" | "send_proposal">
          ariaLabel="Project start mode"
          fullWidth
          value={mode}
          onChange={setMode}
          options={[
            { value: "send_proposal", label: "Send Proposal" },
            { value: "start_now", label: "Start Working Now" },
          ]}
        />

        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-[12px] bg-[var(--surface-2)] border border-[var(--separator)] text-[12.5px]">
          <span className="text-[var(--label-2)] tabular-nums">
            <strong className="text-[var(--label)]">{confirmedCount}</strong> confirmed ·{" "}
            <strong
              className={
                openCount > 0
                  ? "text-[var(--status-unclear-fg)]"
                  : "text-[var(--status-confirmed-fg)]"
              }
            >
              {openCount}
            </strong>{" "}
            open
          </span>
          {openCount > 0 && onSendQuestions && (
            <button
              type="button"
              onClick={async () => {
                await onSendQuestions();
                onClose();
              }}
              className="text-[var(--accent)] font-medium hover:underline cursor-pointer"
            >
              Send Questions in Chat
            </button>
          )}
        </div>

        <div className="grid sm:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label
              htmlFor="start-project-title"
              className="block text-[13px] font-medium text-[var(--label)]"
            >
              Project Title
            </label>
            <Input
              id="start-project-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="start-project-doer"
              className="block text-[13px] font-medium text-[var(--label)]"
            >
              Your Name
            </label>
            <Input
              id="start-project-doer"
              placeholder="Shown to client"
              value={sellerName}
              onChange={(e) => setSellerName(e.target.value)}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label
              htmlFor="start-project-price"
              className="block text-[13px] font-medium text-[var(--label)]"
            >
              Price ($)
            </label>
            <Input
              id="start-project-price"
              type="number"
              min={1}
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              required
            />
          </div>
          <div className="space-y-1.5">
            <label
              htmlFor="start-project-days"
              className="block text-[13px] font-medium text-[var(--label)]"
            >
              Timeline (days)
            </label>
            <Input
              id="start-project-days"
              type="number"
              min={1}
              value={days}
              onChange={(e) => setDays(e.target.value)}
              required
            />
          </div>
        </div>

        {mode === "send_proposal" && (
          <div className="space-y-1.5">
            <label
              htmlFor="start-project-note"
              className="block text-[13px] font-medium text-[var(--label)]"
            >
              Proposal Note
            </label>
            <Textarea
              id="start-project-note"
              rows={2}
              placeholder="Scope notes, milestones, or payment terms…"
              value={proposalNote}
              onChange={(e) => setProposalNote(e.target.value)}
            />
          </div>
        )}

        <div className="space-y-2">
          <p className="text-[12px] font-semibold uppercase tracking-[0.06em] text-[var(--label-3)]">
            Deliverables ({milestones.length})
          </p>
          <ul className="rounded-[12px] border border-[var(--separator)] bg-[var(--surface)] divide-y divide-[var(--separator)] max-h-[168px] overflow-y-auto">
            {milestones.map((ms) => (
              <li
                key={ms.id}
                className="px-3.5 py-2 text-[13px] text-[var(--label)] truncate"
              >
                {ms.title}
              </li>
            ))}
          </ul>
        </div>

        <div className="flex items-center justify-end gap-2 pt-1">
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={busy}>
            {mode === "start_now" ? (
              <>
                <Briefcase className="w-3.5 h-3.5" aria-hidden="true" />
                Start Working
              </>
            ) : (
              <>
                <Send className="w-3.5 h-3.5" aria-hidden="true" />
                Send Proposal
              </>
            )}
          </Button>
        </div>
      </form>
    </Sheet>
  );
}
