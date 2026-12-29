"use client";

import React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  CheckCircle2,
  Quote,
  ShieldCheck,
  SlidersHorizontal,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { HeroPreviewCard } from "@/components/landing/HeroPreviewCard";
import { useApp } from "@/components/AppProvider";

export default function LandingPage() {
  const router = useRouter();
  const { session, continueAsGuest } = useApp();

  const handleTryWorkspace = () => {
    if (!session) {
      continueAsGuest();
    }
    router.push("/dashboard");
  };

  return (
    <div className="flex-1 flex flex-col">
      {/* Hero */}
      <section className="px-4 sm:px-6 pt-16 sm:pt-24 pb-16 text-center max-w-[1040px] mx-auto w-full">
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[var(--surface)] border border-[var(--separator)] text-[13px] font-medium text-[var(--label-2)] mb-6">
          <ShieldCheck
            className="w-4 h-4 text-[var(--accent)]"
            aria-hidden="true"
          />
          <span>Two-stage quote verification · Hinglish supported</span>
        </div>

        <h1 className="text-[36px] sm:text-[52px] font-semibold leading-[1.08] tracking-[-0.03em] text-[var(--label)] max-w-[780px] mx-auto">
          Turn a vague client message into a clear brief, without guessing.
        </h1>

        <p className="mt-5 text-[17px] sm:text-[19px] leading-[1.5] text-[var(--label-2)] max-w-[600px] mx-auto">
          Every confirmed field is tied to an exact verbatim quote from the client. Anything unstated stays honestly marked “To be confirmed”.
        </p>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Button variant="primary" size="lg" onClick={handleTryWorkspace}>
            <span>Try Workspace</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </Button>
          <Link
            href="/signin"
            className="inline-flex items-center justify-center min-h-[48px] px-6 rounded-full text-[16px] font-medium text-[var(--accent)] hover:bg-[var(--accent-soft)] transition-hig focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
          >
            Sign In
          </Link>
        </div>

        <div className="mt-14">
          <HeroPreviewCard />
        </div>
      </section>

      {/* Core Principles / Pillars */}
      <section
        aria-label="How BriefReady protects accuracy"
        className="px-4 sm:px-6 py-16 border-t border-[var(--separator)]"
      >
        <div className="max-w-[1040px] mx-auto grid md:grid-cols-3 gap-5">
          {[
            {
              Icon: Quote,
              title: "Grounded verbatim quotes",
              body: "A deterministic substring verifier checks every quote against the client's raw message. Anything that fails exact matching is downgraded to Needs Review.",
            },
            {
              Icon: CheckCircle2,
              title: "Honest open questions",
              body: "No fake readiness percentages and no invented budgets. Missing fields strictly read “To be confirmed” with clear question suggestions.",
            },
            {
              Icon: SlidersHorizontal,
              title: "You stay in control",
              body: "Edit inline, reject any assumption back to missing, or paste a client reply to fill open items while preserving your manual edits.",
            },
          ].map(({ Icon, title, body }) => (
            <div
              key={title}
              className="surface-card rounded-[20px] p-6 flex flex-col gap-3"
            >
              <div className="w-10 h-10 rounded-[12px] bg-[var(--accent-soft)] text-[var(--accent)] inline-flex items-center justify-center">
                <Icon className="w-5 h-5" aria-hidden="true" />
              </div>
              <h2 className="text-[18px] font-semibold tracking-[-0.015em] text-[var(--label)]">
                {title}
              </h2>
              <p className="text-[14px] leading-relaxed text-[var(--label-2)]">
                {body}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Footer */}
      <footer className="mt-auto px-4 sm:px-6 py-8 border-t border-[var(--separator)]">
        <div className="max-w-[1040px] mx-auto flex flex-wrap items-center justify-between gap-4 text-[13px] text-[var(--label-3)]">
          <span>BriefReady · Grounded project brief workspace</span>
          <div className="flex items-center gap-5">
            <Link
              href="/dashboard"
              className="hover:text-[var(--label)] transition-hig"
            >
              Dashboard
            </Link>
            <Link
              href="/settings"
              className="hover:text-[var(--label)] transition-hig"
            >
              Privacy &amp; Settings
            </Link>
            <a
              href="https://ai.google.dev/gemini-api/terms"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-[var(--label)] transition-hig"
            >
              Gemini Data Policy
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
