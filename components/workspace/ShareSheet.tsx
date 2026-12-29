"use client";

import React, { useEffect, useState } from "react";
import { AlertTriangle, Check, Copy, Link2, Loader2 } from "lucide-react";
import { Sheet } from "@/components/ui/Sheet";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { encodeSharePayload } from "@/lib/shareLink";
import type { Brief, ShareKind } from "@/lib/types";

const KIND_COPY: Record<
  ShareKind,
  { title: string; description: string; cta: string }
> = {
  request: {
    title: "Share Project Request Link",
    description:
      "Send this link to the person doing the task so they can import your request and spot any open questions.",
    cta: "Copy Request Link",
  },
  questions: {
    title: "Send Open Questions Link",
    description:
      "Send this link to the task giver so they can review confirmed items and answer every open question in one guided form.",
    cta: "Copy Questions Link",
  },
  answers: {
    title: "Share Your Answers Link",
    description:
      "Send this link back to the person doing the task so they can merge your answers with verbatim tracking.",
    cta: "Copy Answers Link",
  },
};

export function ShareSheet({
  open,
  onClose,
  brief,
  kind,
  onLinkCopied,
}: {
  open: boolean;
  onClose: () => void;
  brief: Brief;
  kind: ShareKind;
  onLinkCopied?: () => void;
}) {
  const [url, setUrl] = useState("");
  const [tooLarge, setTooLarge] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const frame = window.requestAnimationFrame(() => {
      setGenerating(true);
      setCopied(false);
      setError(null);
    });

    encodeSharePayload(kind, brief)
      .then((res) => {
        if (cancelled) return;
        setUrl(res.url);
        setTooLarge(res.tooLarge);
      })
      .catch(() => {
        if (cancelled) return;
        setError("Could not generate a share link for this brief.");
      })
      .finally(() => {
        if (!cancelled) setGenerating(false);
      });

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(frame);
    };
  }, [open, kind, brief]);

  const copy = KIND_COPY[kind];

  const handleCopy = async () => {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      onLinkCopied?.();
    } catch {
      setError("Clipboard blocked. Select and copy the link manually.");
    }
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={copy.title}
      description={copy.description}
    >
      <div className="space-y-4">
        {generating ? (
          <div className="py-6 flex items-center justify-center gap-2 text-[14px] text-[var(--label-2)]">
            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            <span>Creating share link…</span>
          </div>
        ) : error ? (
          <p className="text-[14px] text-[var(--status-review-fg)]">{error}</p>
        ) : (
          <>
            <div className="space-y-1.5">
              <label
                htmlFor="share-link-input"
                className="block text-[13px] font-semibold text-[var(--label)]"
              >
                Shareable Link
              </label>
              <Input
                id="share-link-input"
                readOnly
                value={url}
                onFocus={(e) => e.currentTarget.select()}
                className="font-mono text-[13px]"
              />
            </div>

            {tooLarge && (
              <div className="rounded-[12px] px-3.5 py-2.5 bg-[var(--status-unclear-bg)] border border-[var(--status-unclear-border)] text-[13px] text-[var(--status-unclear-fg)] flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  This link is fairly long ({Math.round(url.length / 1000)} KB). Some chat apps may truncate very long links — consider using Markdown export as a backup.
                </span>
              </div>
            )}

            <p className="text-[12px] text-[var(--label-2)] leading-relaxed flex items-start gap-2 rounded-[12px] px-3.5 py-2.5 bg-[var(--surface)] border border-[var(--separator)]">
              <Link2 className="w-4 h-4 shrink-0 mt-0.5 text-[var(--accent)]" aria-hidden="true" />
              <span>
                The brief travels inside the link itself after <code className="font-mono">#data=</code>, so nothing is stored on our servers and API keys are never included.
              </span>
            </p>

            <div className="flex items-center justify-end gap-2 pt-1">
              <Button variant="secondary" onClick={onClose}>
                Done
              </Button>
              <Button variant="primary" onClick={handleCopy}>
                {copied ? (
                  <>
                    <Check className="w-4 h-4" aria-hidden="true" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4" aria-hidden="true" />
                    {copy.cta}
                  </>
                )}
              </Button>
            </div>
          </>
        )}
      </div>
    </Sheet>
  );
}
