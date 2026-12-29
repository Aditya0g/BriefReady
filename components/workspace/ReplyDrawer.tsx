"use client";

import React, { useState } from "react";
import { Loader2, Reply } from "lucide-react";
import { Sheet } from "@/components/ui/Sheet";
import { Textarea } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";

export function ReplyDrawer({
  open,
  onClose,
  submitting,
  onSubmit,
  lastSummary,
}: {
  open: boolean;
  onClose: () => void;
  submitting: boolean;
  onSubmit: (replyText: string) => Promise<void>;
  lastSummary: string | null;
}) {
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = text.trim();
    if (cleaned.length < 3) {
      setError("Please paste the client's reply message.");
      return;
    }
    setError(null);
    await onSubmit(cleaned);
    setText("");
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      variant="drawer"
      title="Update from Client Reply"
      description="Paste a client follow-up message to fill open “To be confirmed” fields with new verbatim quote proof."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label
            htmlFor="client-reply-textarea"
            className="block text-[13px] font-semibold text-[var(--label)] mb-1.5"
          >
            Client Reply Message
          </label>
          <Textarea
            id="client-reply-textarea"
            rows={7}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder='Example: "We need it in 3 weeks and budget is ₹50k. Local customers will use it."'
            disabled={submitting}
          />
          {error && (
            <p className="mt-1.5 text-[13px] text-[var(--status-review-fg)]">
              {error}
            </p>
          )}
        </div>

        <p className="text-[12px] text-[var(--label-2)] leading-relaxed">
          Human-edited fields are never overwritten automatically — any conflicting reply text is added as a suggestion instead.
        </p>

        {lastSummary && (
          <div className="rounded-[12px] px-3.5 py-2.5 bg-[var(--status-confirmed-bg)] border border-[var(--status-confirmed-border)] text-[13px] font-medium text-[var(--status-confirmed-fg)]">
            {lastSummary}
          </div>
        )}

        <div className="flex items-center justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={submitting}>
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                Updating…
              </>
            ) : (
              <>
                <Reply className="w-4 h-4" aria-hidden="true" />
                Match &amp; Update Brief
              </>
            )}
          </Button>
        </div>
      </form>
    </Sheet>
  );
}
