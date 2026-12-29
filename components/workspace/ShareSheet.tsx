"use client";

import React, { useEffect, useState } from "react";
import { AlertTriangle, Check, Copy, Link2, Loader2 } from "lucide-react";
import { Sheet } from "@/components/ui/Sheet";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { encodeSharePayload } from "@/lib/shareLink";
import type { Brief, ShareKind } from "@/lib/types";

const KIND_COPY: Record<ShareKind, { title: string; cta: string }> = {
  request: { title: "Share Request", cta: "Copy Link" },
  questions: { title: "Share Questions", cta: "Copy Link" },
  answers: { title: "Share Answers", cta: "Copy Link" },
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
  const [mode, setMode] = useState<"short" | "hash">("short");
  const [shortUrl, setShortUrl] = useState("");
  const [hashUrl, setHashUrl] = useState("");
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
      setShortUrl("");
      setHashUrl("");
    });

    const run = async () => {
      try {
        const [hashRes, serverRes] = await Promise.allSettled([
          encodeSharePayload(kind, brief),
          fetch("/api/share", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ kind, brief }),
          }).then(async (r) => {
            if (!r.ok) throw new Error("server share failed");
            return (await r.json()) as { code: string; shortUrl: string };
          }),
        ]);

        if (cancelled) return;

        if (hashRes.status === "fulfilled") {
          setHashUrl(hashRes.value.url);
          setTooLarge(hashRes.value.tooLarge);
        }

        if (serverRes.status === "fulfilled") {
          const origin =
            typeof window !== "undefined" ? window.location.origin : "";
          setShortUrl(`${origin}${serverRes.value.shortUrl}`);
          setMode("short");
        } else {
          setMode("hash");
        }

        if (hashRes.status === "rejected" && serverRes.status === "rejected") {
          setError("Could not generate a share link.");
        }
      } finally {
        if (!cancelled) setGenerating(false);
      }
    };

    void run();

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(frame);
    };
  }, [open, kind, brief]);

  const activeUrl = mode === "short" ? shortUrl || hashUrl : hashUrl || shortUrl;
  const copy = KIND_COPY[kind];

  const handleCopy = async () => {
    if (!activeUrl) return;
    try {
      await navigator.clipboard.writeText(activeUrl);
      setCopied(true);
      onLinkCopied?.();
    } catch {
      setError("Clipboard blocked. Copy the link manually.");
    }
  };

  return (
    <Sheet open={open} onClose={onClose} title={copy.title}>
      <div className="space-y-4">
        {generating ? (
          <div className="py-6 flex items-center justify-center gap-2 text-[14px] text-[var(--label-2)]">
            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            <span>Creating link…</span>
          </div>
        ) : error ? (
          <p className="text-[14px] text-[var(--status-review-fg)]">{error}</p>
        ) : (
          <>
            {shortUrl && hashUrl && (
              <SegmentedControl
                ariaLabel="Link type"
                value={mode}
                onChange={(v) => {
                  setMode(v);
                  setCopied(false);
                }}
                options={[
                  { value: "short", label: "Short Link" },
                  { value: "hash", label: "Zero-Server Link" },
                ]}
              />
            )}

            <div className="space-y-1.5">
              <label
                htmlFor="share-link-input"
                className="block text-[13px] font-semibold text-[var(--label)]"
              >
                Link
              </label>
              <Input
                id="share-link-input"
                readOnly
                value={activeUrl}
                onFocus={(e) => e.currentTarget.select()}
                className="font-mono text-[13px]"
              />
            </div>

            {mode === "hash" && tooLarge && (
              <div className="rounded-[12px] px-3.5 py-2.5 bg-[var(--status-unclear-bg)] border border-[var(--status-unclear-border)] text-[13px] text-[var(--status-unclear-fg)] flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{Math.round(activeUrl.length / 1000)} KB link. Use Short Link instead.</span>
              </div>
            )}

            <div className="text-[12px] text-[var(--label-2)] flex items-center gap-2">
              <Link2 className="w-3.5 h-3.5 shrink-0 text-[var(--accent)]" aria-hidden="true" />
              <span>
                {mode === "short"
                  ? "Stored on local BriefReady server."
                  : "Encoded in #data= hash. API keys excluded."}
              </span>
            </div>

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
