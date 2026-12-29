"use client";

import React, { useState } from "react";
import {
  Ban,
  Check,
  CornerDownRight,
  Pencil,
  RotateCcw,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import type { BriefItem, ItemStatus } from "@/lib/types";

const CUSTOM_OPTION_PATTERN = /^(something else|other|custom)\.?$/i;

/**
 * Clean, flat hairline row inside a grouped BriefPane section (zero box-in-box nesting).
 */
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
  const isDirty =
    item.edited ||
    item.outOfScope ||
    item.value !== item.original.value ||
    item.status !== item.original.status;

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
    if (CUSTOM_OPTION_PATTERN.test(suggestion.trim())) {
      startEdit(true);
      return;
    }
    onApplySuggestion(item.id, suggestion);
  };

  return (
    <div
      id={`brief-item-${item.id}`}
      className={`group px-5 py-3.5 transition-hig ${
        highlighted
          ? "bg-[var(--accent-soft)]"
          : "hover:bg-[var(--surface-2)]"
      }`}
    >
      {editing ? (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[13px] font-semibold text-[var(--label)]">
              {item.dimension}
            </span>
          </div>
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
              className="h-[36px] px-3 rounded-[9px] bg-[var(--surface)] border border-[var(--separator-strong)] text-[13px] text-[var(--label)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] cursor-pointer"
              style={{ appearance: "auto", WebkitAppearance: "menulist" }}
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
        <div className="flex flex-col sm:flex-row sm:items-start gap-1.5 sm:gap-5">
          {/* Left: Dimension label */}
          <div className="sm:w-[144px] shrink-0 pt-0.5">
            <p className="text-[13px] font-medium text-[var(--label-2)] leading-snug">
              {item.dimension}
            </p>
            {(item.quoteSource === "reply" && item.quote) && (
              <p className="text-[11px] font-medium text-[var(--accent)] mt-0.5">
                From reply
              </p>
            )}
            {item.valueSource === "human_selected" && (
              <p className="text-[11px] text-[var(--label-3)] mt-0.5">
                Selected option
              </p>
            )}
            {item.edited && item.valueSource !== "human_selected" && (
              <p className="text-[11px] text-[var(--label-3)] mt-0.5">
                Edited
              </p>
            )}
          </div>

          {/* Center: Value + quiet quote + inline note/suggestions */}
          <div className="flex-1 min-w-0 space-y-1.5">
            <p
              className={`text-[15px] leading-snug ${
                item.outOfScope
                  ? "text-[var(--label-3)] line-through"
                  : item.status === "missing"
                  ? "text-[var(--label-3)]"
                  : "text-[var(--label)]"
              }`}
            >
              {item.value}
            </p>

            {item.quote && (
              <button
                type="button"
                onClick={() => onFocusQuote(item.id)}
                title="Highlight in client message"
                className="text-left inline-flex items-start gap-1 max-w-full text-[13px] text-[var(--label-2)] hover:text-[var(--accent)] transition-hig cursor-pointer rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
              >
                <CornerDownRight
                  className="w-3.5 h-3.5 shrink-0 mt-0.5 opacity-60"
                  aria-hidden="true"
                />
                <span className="break-words italic">“{item.quote}”</span>
              </button>
            )}

            {!item.quote && item.originalQuote && (
              <button
                type="button"
                onClick={() => onFocusQuote(item.id)}
                className="text-left inline-flex items-start gap-1 text-[12.5px] text-[var(--label-3)] hover:text-[var(--accent)] transition-hig cursor-pointer"
              >
                <CornerDownRight className="w-3 h-3 shrink-0 mt-0.5" aria-hidden="true" />
                <span>From “{item.originalQuote}”</span>
              </button>
            )}

            {item.reviewReason && !item.outOfScope && (
              <p className="text-[12.5px] leading-snug text-[var(--status-review-fg)]">
                {item.reviewReason}
              </p>
            )}

            {item.suggestions && item.suggestions.length > 0 && !item.outOfScope && (
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <span className="text-[11.5px] text-[var(--label-3)] mr-0.5">
                  Options:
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
                    className="min-h-[30px] text-[12px] px-2.5 py-0.5 rounded-full bg-[var(--surface-inset)] text-[var(--label-2)] hover:text-[var(--label)] hover:bg-[var(--accent-soft)] transition-hig cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Right: Quiet contextual row actions */}
          <div className="flex items-center gap-0.5 shrink-0 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100 transition-hig pt-0.5">
            <button
              type="button"
              onClick={() => startEdit(false)}
              title="Edit field"
              aria-label={`Edit ${item.dimension}`}
              className="min-w-[36px] min-h-[36px] sm:min-w-[32px] sm:min-h-[32px] rounded-full inline-flex items-center justify-center text-[var(--label-3)] hover:text-[var(--label)] hover:bg-[var(--separator)] transition-hig cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            >
              <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            {!item.outOfScope && (
              <button
                type="button"
                onClick={() => onMarkOutOfScope(item.id)}
                title="Mark out of scope"
                aria-label={`Mark ${item.dimension} out of scope`}
                className="min-w-[36px] min-h-[36px] sm:min-w-[32px] sm:min-h-[32px] rounded-full inline-flex items-center justify-center text-[var(--label-3)] hover:text-[var(--status-review-fg)] hover:bg-[var(--status-review-bg)] transition-hig cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
              >
                <Ban className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
            {isDirty && (
              <button
                type="button"
                onClick={() => onReset(item.id)}
                title="Reset to original"
                aria-label={`Reset ${item.dimension} to original`}
                className="min-w-[36px] min-h-[36px] sm:min-w-[32px] sm:min-h-[32px] rounded-full inline-flex items-center justify-center text-[var(--label-3)] hover:text-[var(--label)] hover:bg-[var(--separator)] transition-hig cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
            {canJump && (
              <span className="sr-only">Click quote to highlight</span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
