"use client";

import React from "react";
import { ExternalLink, ShieldAlert, X } from "lucide-react";

export function PrivacyBanner({ onDismiss }: { onDismiss: () => void }) {
  return (
    <div
      role="note"
      className="surface-card rounded-[16px] px-4 py-3 flex items-start gap-3 text-[13px] text-[var(--label-2)]"
    >
      <ShieldAlert
        className="w-4 h-4 shrink-0 mt-0.5 text-[var(--accent)]"
        aria-hidden="true"
      />
      <p className="flex-1 leading-relaxed">
        <strong className="font-semibold text-[var(--label)]">Privacy notice:</strong>{" "}
        When using the live AI analyzer, pasted client text is sent to Google Gemini for structured extraction. Please strip passwords, API keys, and sensitive personal details before pasting.{" "}
        <a
          href="https://ai.google.dev/gemini-api/terms"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-[var(--accent)] font-medium hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] rounded"
        >
          Provider data policy
          <ExternalLink className="w-3 h-3" aria-hidden="true" />
        </a>
      </p>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss privacy notice"
        className="p-1.5 rounded-full text-[var(--label-3)] hover:text-[var(--label)] hover:bg-[var(--separator)] transition-hig cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
      >
        <X className="w-4 h-4" aria-hidden="true" />
      </button>
    </div>
  );
}
