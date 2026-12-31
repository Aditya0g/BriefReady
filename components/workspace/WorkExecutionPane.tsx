"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  MessageSquare,
  Paperclip,
  Plus,
  RotateCcw,
  Send,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input, Textarea } from "@/components/ui/Input";
import { Sheet } from "@/components/ui/Sheet";
import {
  countBlockingOpen,
  type Brief,
  type MarketplaceOrder,
  type UserRole,
} from "@/lib/types";

export function WorkExecutionPane({
  brief,
  order,
  role,
  onToggleMilestone,
  onAddMilestone,
  onRemoveMilestone,
  onSendQuestions,
  onOpenSubmitDelivery,
  onAcceptProposal,
  onShareProposal,
  onApprove,
  onRequestRevision,
  onOpenChat,
}: {
  brief: Brief;
  order: MarketplaceOrder;
  role: UserRole;
  onToggleMilestone: (milestoneId: string) => Promise<void>;
  onAddMilestone: (title: string) => Promise<void>;
  onRemoveMilestone: (milestoneId: string) => Promise<void>;
  onSendQuestions: () => Promise<void>;
  onOpenSubmitDelivery: () => void;
  onAcceptProposal: () => Promise<void>;
  onShareProposal?: () => void;
  onApprove: () => Promise<void>;
  onRequestRevision: (note: string) => Promise<void>;
  onOpenChat: () => void;
}) {
  const isDoer = role === "doer";
  const milestones = order.milestones ?? [];
  const doneCount = milestones.filter((m) => m.done).length;
  const confirmed = brief.items.filter((i) => i.status === "confirmed");
  const openItems = brief.items.filter(
    (i) => i.blocking && i.status !== "confirmed" && !i.outOfScope
  );
  const openCount = countBlockingOpen(brief.items);
  const latestDelivery =
    order.deliveries && order.deliveries.length > 0
      ? order.deliveries[order.deliveries.length - 1]
      : undefined;

  const [newMilestone, setNewMilestone] = useState("");
  const [revOpen, setRevOpen] = useState(false);
  const [revNote, setRevNote] = useState("");

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMilestone.trim()) return;
    const text = newMilestone.trim();
    setNewMilestone("");
    await onAddMilestone(text);
  };

  return (
    <div className="grid lg:grid-cols-12 gap-6 items-start">
      {/* Left: Confirmed Scope + Open Questions */}
      <div className="lg:col-span-5 space-y-4">
        <section className="surface-card rounded-[18px] overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[var(--separator)] flex items-center justify-between">
            <h2 className="text-[14px] font-semibold text-[var(--label)]">
              Confirmed Scope
            </h2>
            <span className="text-[12px] text-[var(--label-3)] tabular-nums">
              {confirmed.length}
            </span>
          </div>
          {confirmed.length === 0 ? (
            <p className="px-5 py-6 text-[13.5px] text-[var(--label-3)]">
              No confirmed fields yet
            </p>
          ) : (
            <dl className="divide-y divide-[var(--separator)]">
              {confirmed.map((item) => (
                <div key={item.id} className="px-5 py-3 space-y-0.5">
                  <dt className="text-[12px] font-medium text-[var(--label-3)]">
                    {item.dimension}
                  </dt>
                  <dd className="text-[13.5px] text-[var(--label)]">
                    {item.value}
                  </dd>
                </div>
              ))}
            </dl>
          )}
        </section>

        {openCount > 0 && (
          <section className="surface-card rounded-[18px] p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[14px] font-semibold text-[var(--status-unclear-fg)]">
                <AlertTriangle className="w-4 h-4" aria-hidden="true" />
                Open Questions ({openCount})
              </span>
              <Button size="sm" variant="secondary" onClick={onSendQuestions}>
                <Send className="w-3.5 h-3.5" aria-hidden="true" />
                Send to Chat
              </Button>
            </div>
            <ul className="space-y-1.5 text-[13px] text-[var(--label-2)]">
              {openItems.slice(0, 6).map((item) => (
                <li key={item.id} className="truncate">
                  · {item.dimension}
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      {/* Right: Deliverables Checklist + Delivery Status */}
      <div className="lg:col-span-7 space-y-4">
        <section className="surface-card rounded-[18px] overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[var(--separator)] flex items-center justify-between gap-3">
            <h2 className="text-[15px] font-semibold text-[var(--label)]">
              Deliverables
            </h2>
            <span className="text-[12.5px] font-medium text-[var(--label-2)] tabular-nums">
              {doneCount} of {milestones.length} done
            </span>
          </div>

          <ul className="divide-y divide-[var(--separator)]">
            {milestones.map((ms) => (
              <li
                key={ms.id}
                className="px-5 py-3 flex items-center gap-3 group"
              >
                <button
                  type="button"
                  disabled={!isDoer || order.status === "completed"}
                  onClick={() => void onToggleMilestone(ms.id)}
                  aria-label={ms.done ? `Mark ${ms.title} incomplete` : `Complete ${ms.title}`}
                  className={`w-5 h-5 rounded-[6px] border inline-flex items-center justify-center shrink-0 transition-hig ${
                    ms.done
                      ? "bg-[var(--status-confirmed-fg)] border-[var(--status-confirmed-fg)] text-[var(--on-accent)]"
                      : "border-[var(--separator-strong)] bg-[var(--surface)]"
                  } ${
                    isDoer && order.status !== "completed"
                      ? "cursor-pointer hover:border-[var(--accent)]"
                      : "cursor-default"
                  }`}
                >
                  {ms.done && <Check className="w-3.5 h-3.5" aria-hidden="true" />}
                </button>

                <span
                  className={`flex-1 text-[14px] ${
                    ms.done
                      ? "line-through text-[var(--label-3)]"
                      : "text-[var(--label)]"
                  }`}
                >
                  {ms.title}
                </span>

                {isDoer && order.status !== "completed" && (
                  <button
                    type="button"
                    onClick={() => void onRemoveMilestone(ms.id)}
                    aria-label={`Remove ${ms.title}`}
                    className="p-1.5 rounded-full text-[var(--label-3)] hover:text-[var(--status-review-fg)] opacity-0 group-hover:opacity-100 transition-hig cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                )}
              </li>
            ))}
          </ul>

          {isDoer && order.status !== "completed" && (
            <form
              onSubmit={handleAdd}
              className="px-4 py-3 border-t border-[var(--separator)] flex items-center gap-2 bg-[var(--surface-2)]/50"
            >
              <Input
                placeholder="Add deliverable…"
                value={newMilestone}
                onChange={(e) => setNewMilestone(e.target.value)}
                className="min-h-[36px] text-[13.5px]"
              />
              <Button
                type="submit"
                size="sm"
                variant="secondary"
                disabled={!newMilestone.trim()}
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                Add
              </Button>
            </form>
          )}
        </section>

        {/* Project Status & Delivery Card */}
        <section className="surface-card rounded-[18px] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-[12px] font-mono text-[var(--label-3)]">
                {order.code}
              </span>
              <span
                className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11.5px] font-semibold"
                style={{
                  backgroundColor:
                    order.status === "completed"
                      ? "var(--status-confirmed-bg)"
                      : order.status === "review"
                        ? "var(--status-unclear-bg)"
                        : "var(--accent-soft)",
                  color:
                    order.status === "completed"
                      ? "var(--status-confirmed-fg)"
                      : order.status === "review"
                        ? "var(--status-unclear-fg)"
                        : "var(--accent)",
                }}
              >
                {order.status === "completed" ? (
                  <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                ) : order.status === "review" ? (
                  <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                {order.statusLabel}
              </span>
            </div>
            <span className="text-[14px] font-semibold text-[var(--label)] tabular-nums">
              ${order.price} · {order.dueLabel}
            </span>
          </div>

          {order.revisionNote && order.status === "active" && (
            <div className="rounded-[12px] px-3.5 py-2.5 bg-[var(--status-unclear-bg)] border border-[var(--status-unclear-border)] text-[13px] text-[var(--status-unclear-fg)]">
              Revision note: {order.revisionNote}
            </div>
          )}

          {latestDelivery && (
            <div className="rounded-[14px] p-4 bg-[var(--surface-2)] border border-[var(--separator)] space-y-2.5">
              <p className="text-[12px] font-semibold uppercase tracking-[0.06em] text-[var(--label-3)]">
                Latest Delivery
              </p>
              <p className="text-[14px] text-[var(--label)] whitespace-pre-wrap">
                {latestDelivery.note}
              </p>
              {latestDelivery.attachments.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {latestDelivery.attachments.map((att, idx) =>
                    att.url ? (
                      <a
                        key={`${att.name}-${idx}`}
                        href={att.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        download={att.url.startsWith("data:") ? att.name : undefined}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--surface)] border border-[var(--separator)] text-[12.5px] font-medium text-[var(--accent)] hover:underline"
                      >
                        <Paperclip className="w-3 h-3" aria-hidden="true" />
                        {att.name}
                      </a>
                    ) : (
                      <span
                        key={`${att.name}-${idx}`}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--surface)] border border-[var(--separator)] text-[12.5px] text-[var(--label)]"
                      >
                        <Paperclip className="w-3 h-3 text-[var(--label-3)]" aria-hidden="true" />
                        {att.name}
                      </span>
                    )
                  )}
                </div>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            <Button size="sm" variant="secondary" onClick={onOpenChat}>
              <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
              {isDoer ? "Message Client" : "Message Doer"}
            </Button>

            {order.status === "proposed" && isDoer && onShareProposal && (
              <Button size="sm" variant="primary" onClick={onShareProposal}>
                <Send className="w-3.5 h-3.5" aria-hidden="true" />
                Share Proposal Link
              </Button>
            )}

            {order.status === "proposed" && !isDoer && (
              <Button size="sm" variant="primary" onClick={() => void onAcceptProposal()}>
                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                Accept &amp; Start
              </Button>
            )}

            {order.status === "active" && isDoer && (
              <Button size="sm" variant="primary" onClick={onOpenSubmitDelivery}>
                <Send className="w-3.5 h-3.5" aria-hidden="true" />
                Submit Delivery
              </Button>
            )}

            {order.status === "review" && isDoer && (
              <Button size="sm" variant="primary" onClick={onOpenSubmitDelivery}>
                <Send className="w-3.5 h-3.5" aria-hidden="true" />
                Update Delivery
              </Button>
            )}

            {order.status === "review" && !isDoer && (
              <>
                <Button size="sm" variant="secondary" onClick={() => setRevOpen(true)}>
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  Request Revision
                </Button>
                <Button size="sm" variant="primary" onClick={() => void onApprove()}>
                  <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                  Approve &amp; Complete
                </Button>
              </>
            )}
          </div>
        </section>
      </div>

      <Sheet
        open={revOpen}
        onClose={() => setRevOpen(false)}
        title={`Request Revision · ${order.code}`}
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await onRequestRevision(revNote.trim());
            setRevNote("");
            setRevOpen(false);
          }}
          className="space-y-4"
        >
          <Textarea
            rows={4}
            aria-label="Revision notes"
            placeholder="What needs updating?"
            value={revNote}
            onChange={(e) => setRevNote(e.target.value)}
            required
          />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setRevOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              Send Request
            </Button>
          </div>
        </form>
      </Sheet>
    </div>
  );
}
