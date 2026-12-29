"use client";

import React, { useState } from "react";
import {
  Ban,
  Check,
  ChevronDown,
  LocateFixed,
  Pencil,
  RotateCcw,
  X,
} from "lucide-react";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import type { BriefItem, ItemStatus } from "@/lib/types";

const CUSTOM_OPTION_PATTERN = /^(something else|other|custom)\.?$/i;

export function BriefItemRow({
  item,
  highlighted,
  onFocusQuote,
  onSaveEdit,
  onApplySuggestion,
  onMarkOutOfScope,
  onReset,
}: {
  item: BriefItem;
  highlighted: boolean;
  onFocusQuote: (itemId: string) => void;
  onSaveEdit: (itemId: string, nextValue: string, nextStatus: ItemStatus) => void;
  onApplySuggestion: (itemId: string, suggestion: string) => void;
  onMarkOutOfScope: (itemId: string) => void;
  onReset: (itemId: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draftValue, setDraftValue] = useState(item.value);
  const [draftStatus, setDraftStatus] = useState<ItemStatus>(item.status);

  const canJump = Boolean(item.quote || item.originalQuote);

  const startEdit = (empty = false) => {
    setDraftValue(empty || item.status === "missing" ? "" : item.value);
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

  const handleSuggestionClick = (suggestion: string) => {
    // Never confirm a literal "Something else" option — open custom editor instead
    if (CUSTOM_OPTION_PATTERN.test(suggestion.trim())) {
      startEdit(true);
      return;
    }
    onApplySuggestion(item.id, suggestion);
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
            {item.outOfScope ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[12px] font-semibold border border-[var(--separator-strong)] bg-[var(--surface-inset)] text-[var(--label-2)]">
                <Ban className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Out of Scope</span>
              </span>
            ) : (
              <StatusBadge status={item.status} />
            )}
            {item.quoteSource === "reply" && item.quote && (
              <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-[var(--accent-soft)] text-[var(--accent)]">
                From reply
              </span>
            )}
            {item.valueSource === "human_selected" && (
              <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-[var(--surface-inset)] text-[var(--label-2)] border border-[var(--separator)]">
                Selected option
              </span>
            )}
            {item.edited && item.valueSource !== "human_selected" && (
              <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-[var(--surface-inset)] text-[var(--label-2)] border border-[var(--separator)]">
                Edited
              </span>
            )}
          </div>
        </div>

        {/* Actions */}
        {!editing && (
          <div className="flex items-center gap-0.5 shrink-0">
            {canJump && (
              <button
                type="button"
                onClick={() => onFocusQuote(item.id)}
                title="Highlight quote in source message"
                aria-label={`Highlight ${item.dimension} quote in source`}
                className="min-w-[40px] min-h-[40px] sm:min-w-[36px] sm:min-h-[36px] rounded-full inline-flex items-center justify-center text-[var(--label-2)] hover:text-[var(--accent)] hover:bg-[var(--accent-soft)] transition-hig cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
              >
                <LocateFixed className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
            <button
              type="button"
              onClick={() => startEdit(false)}
              title="Edit field"
              aria-label={`Edit ${item.dimension}`}
              className="min-w-[40px] min-h-[40px] sm:min-w-[36px] sm:min-h-[36px] rounded-full inline-flex items-center justify-center text-[var(--label-2)] hover:text-[var(--label)] hover:bg-[var(--separator)] transition-hig cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            >
              <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            {!item.outOfScope && (
              <button
                type="button"
                onClick={() => onMarkOutOfScope(item.id)}
                title="Mark out of scope (excluded)"
                aria-label={`Mark ${item.dimension} out of scope`}
                className="min-w-[40px] min-h-[40px] sm:min-w-[36px] sm:min-h-[36px] rounded-full inline-flex items-center justify-center text-[var(--label-2)] hover:text-[var(--status-review-fg)] hover:bg-[var(--status-review-bg)] transition-hig cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
              >
                <Ban className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
            {(item.edited ||
              item.outOfScope ||
              item.value !== item.original.value ||
              item.status !== item.original.status) && (
              <button
                type="button"
                onClick={() => onReset(item.id)}
                title="Reset to original extracted value"
                aria-label={`Reset ${item.dimension} to original`}
                className="min-w-[40px] min-h-[40px] sm:min-w-[36px] sm:min-h-[36px] rounded-full inline-flex items-center justify-center text-[var(--label-2)] hover:text-[var(--label)] hover:bg-[var(--separator)] transition-hig cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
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
            <div className="relative inline-flex items-center">
              <select
                aria-label="Field status"
                value={draftStatus}
                onChange={(e) => setDraftStatus(e.target.value as ItemStatus)}
                className="h-[40px] pl-3 pr-8 rounded-[10px] bg-[var(--surface-2)] border border-[var(--separator-strong)] text-[13px] text-[var(--label)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] cursor-pointer"
              >
                <option value="confirmed">Confirmed</option>
                <option value="unclear">Unclear</option>
                <option value="needs_review">Needs Review</option>
                <option value="missing">Missing (To be confirmed)</option>
              </select>
              <ChevronDown
                className="w-3.5 h-3.5 text-[var(--label-2)] absolute right-2.5 pointer-events-none"
                aria-hidden="true"
              />
            </div>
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
              item.outOfScope
                ? "text-[var(--label-3)] line-through"
                : item.status === "missing"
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

          {!item.quote && item.originalQuote && (
            <p className="text-[12px] text-[var(--label-2)]">
              Clarified from original wording:{" "}
              <span className="font-mono">“{item.originalQuote}”</span>
            </p>
          )}

          {item.reviewReason && !item.outOfScope && (
            <p className="text-[13px] text-[var(--status-review-fg)] bg-[var(--status-review-bg)] border border-[var(--status-review-border)] rounded-[10px] px-3 py-2">
              {item.reviewReason}
            </p>
          )}

          {item.suggestions && item.suggestions.length > 0 && !item.outOfScope && (
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <span className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[var(--label-3)] mr-0.5">
                Suggestion:
              </span>
              {item.suggestions.map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  onClick={() => handleSuggestionClick(suggestion)}
                  title={
                    CUSTOM_OPTION_PATTERN.test(suggestion.trim())
                      ? "Enter a custom answer"
                      : "Apply this option"
                  }
                  className="min-h-[34px] text-[12px] px-3 py-1 rounded-full bg-[var(--surface-2)] border border-[var(--separator-strong)] text-[var(--label-2)] hover:text-[var(--label)] hover:border-[var(--accent)] transition-hig cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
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
