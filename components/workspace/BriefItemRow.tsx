"use client";

import React, { useState } from "react";
import {
  Check,
  LocateFixed,
  Pencil,
  RotateCcw,
  Trash2,
  X,
} from "lucide-react";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import type { BriefItem, ItemStatus } from "@/lib/types";

export function BriefItemRow({
  item,
  highlighted,
  onFocusQuote,
  onSaveEdit,
  onReject,
  onReset,
}: {
  item: BriefItem;
  highlighted: boolean;
  onFocusQuote: (itemId: string) => void;
  onSaveEdit: (itemId: string, nextValue: string, nextStatus: ItemStatus) => void;
  onReject: (itemId: string) => void;
  onReset: (itemId: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draftValue, setDraftValue] = useState(item.value);
  const [draftStatus, setDraftStatus] = useState<ItemStatus>(item.status);

  const canJump = Boolean(item.quote);

  const startEdit = () => {
    setDraftValue(item.status === "missing" ? "" : item.value);
    setDraftStatus(item.status === "missing" ? "confirmed" : item.status);
    setEditing(true);
  };

  const commitEdit = () => {
    const cleaned = draftValue.trim();
    if (!cleaned) {
      onSaveEdit(item.id, "To be confirmed", "missing");
    } else {
      onSaveEdit(item.id, cleaned, draftStatus);
    }
    setEditing(false);
  };

  return (
    <div
      id={`brief-item-${item.id}`}
      className={`rounded-[14px] p-4 border transition-hig bg-[var(--surface)] ${
        highlighted
          ? "border-[var(--accent)] ring-2 ring-[var(--accent-soft)]"
          : "border-[var(--separator)] hover:border-[var(--separator-strong)]"
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h4 className="text-[14px] font-semibold text-[var(--label)]">
              {item.dimension}
            </h4>
            <StatusBadge status={item.status} />
            {item.quoteSource === "reply" && (
              <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-[var(--accent-soft)] text-[var(--accent)]">
                From reply
              </span>
            )}
            {item.edited && (
              <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-[var(--surface-inset)] text-[var(--label-2)] border border-[var(--separator)]">
                Edited
              </span>
            )}
          </div>
        </div>

        {/* Actions */}
        {!editing && (
          <div className="flex items-center gap-1 shrink-0">
            {canJump && (
              <button
                type="button"
                onClick={() => onFocusQuote(item.id)}
                title="Highlight quote in source message"
                aria-label={`Highlight ${item.dimension} quote in source`}
                className="min-w-[34px] min-h-[34px] rounded-full inline-flex items-center justify-center text-[var(--label-2)] hover:text-[var(--accent)] hover:bg-[var(--accent-soft)] transition-hig cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
              >
                <LocateFixed className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
            <button
              type="button"
              onClick={startEdit}
              title="Edit field"
              aria-label={`Edit ${item.dimension}`}
              className="min-w-[34px] min-h-[34px] rounded-full inline-flex items-center justify-center text-[var(--label-2)] hover:text-[var(--label)] hover:bg-[var(--separator)] transition-hig cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            >
              <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            {item.status !== "missing" && (
              <button
                type="button"
                onClick={() => onReject(item.id)}
                title="Reject and reset to To be confirmed"
                aria-label={`Reject ${item.dimension}`}
                className="min-w-[34px] min-h-[34px] rounded-full inline-flex items-center justify-center text-[var(--label-2)] hover:text-[var(--status-review-fg)] hover:bg-[var(--status-review-bg)] transition-hig cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
            {(item.edited ||
              item.value !== item.original.value ||
              item.status !== item.original.status) && (
              <button
                type="button"
                onClick={() => onReset(item.id)}
                title="Reset to original analysis"
                aria-label={`Reset ${item.dimension} to original`}
                className="min-w-[34px] min-h-[34px] rounded-full inline-flex items-center justify-center text-[var(--label-2)] hover:text-[var(--label)] hover:bg-[var(--separator)] transition-hig cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        )}
      </div>

      {editing ? (
        <div className="mt-3 space-y-2.5">
          <Input
            value={draftValue}
            onChange={(e) => setDraftValue(e.target.value)}
            placeholder="Enter confirmed detail or leave empty for To be confirmed"
            autoFocus
            onKeyDown={(e) => {
              if (e.key === "Enter") commitEdit();
              if (e.key === "Escape") setEditing(false);
            }}
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <select
              aria-label="Field status"
              value={draftStatus}
              onChange={(e) => setDraftStatus(e.target.value as ItemStatus)}
              className="min-h-[36px] px-3 rounded-[10px] bg-[var(--surface-2)] border border-[var(--separator-strong)] text-[13px] text-[var(--label)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            >
              <option value="confirmed">Confirmed</option>
              <option value="unclear">Unclear</option>
              <option value="needs_review">Needs Review</option>
              <option value="missing">Missing (To be confirmed)</option>
            </select>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="secondary"
                onClick={() => setEditing(false)}
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
                Cancel
              </Button>
              <Button size="sm" variant="primary" onClick={commitEdit}>
                <Check className="w-3.5 h-3.5" aria-hidden="true" />
                Save
              </Button>
            </div>
          </div>
        </div>
      ) : (
        <div className="mt-2 space-y-2">
          <p
            className={`text-[15px] leading-snug ${
              item.status === "missing"
                ? "text-[var(--label-3)] italic"
                : "text-[var(--label)]"
            }`}
          >
            {item.value}
          </p>

          {item.quote && (
            <button
              type="button"
              onClick={() => onFocusQuote(item.id)}
              className="text-left inline-flex items-start gap-2 max-w-full rounded-[10px] px-2.5 py-1.5 bg-[var(--surface-2)] border border-[var(--separator)] hover:border-[var(--accent)] transition-hig cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            >
              <span className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[var(--label-3)] shrink-0 mt-0.5">
                Quote
              </span>
              <span className="text-[13px] font-mono text-[var(--label-2)] break-words">
                “{item.quote}”
              </span>
            </button>
          )}

          {item.reviewReason && (
            <p className="text-[13px] text-[var(--status-review-fg)] bg-[var(--status-review-bg)] border border-[var(--status-review-border)] rounded-[10px] px-3 py-2">
              {item.reviewReason}
            </p>
          )}

          {item.suggestions && item.suggestions.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <span className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[var(--label-3)] mr-0.5">
                Suggestion:
              </span>
              {item.suggestions.map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  onClick={() =>
                    onSaveEdit(item.id, suggestion, "confirmed")
                  }
                  title="Click to apply this option (marks as edited)"
                  className="text-[12px] px-2.5 py-1 rounded-full bg-[var(--surface-2)] border border-[var(--separator-strong)] text-[var(--label-2)] hover:text-[var(--label)] hover:border-[var(--accent)] transition-hig cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                >
                  {suggestion}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
