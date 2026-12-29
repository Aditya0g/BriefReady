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
}: {
  open: boolean;
  onClose: () => void;
  submitting: boolean;
  onSubmit: (replyText: string) => Promise<boolean>;
}) {
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = text.trim();
    if (cleaned.length < 3) {
      setError("Paste a reply message first.");
      return;
    }
    setError(null);
    const ok = await onSubmit(cleaned);
    if (ok) {
      setText("");
      onClose();
    }
  };

  return (
    <Sheet open={open} onClose={onClose} variant="drawer" title="Client Reply">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label
            htmlFor="client-reply-textarea"
            className="block text-[13px] font-semibold text-[var(--label)] mb-1.5"
          >
            Reply Message
          </label>
          <Textarea
            id="client-reply-textarea"
            rows={7}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder='"We need it in 3 weeks and budget is ₹50k."'
            disabled={submitting}
          />
          {error && (
            <p className="mt-1.5 text-[13px] text-[var(--status-review-fg)]">
              {error}
            </p>
          )}
        </div>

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
                Update Brief
              </>
            )}
          </Button>
        </div>
      </form>
    </Sheet>
  );
}
