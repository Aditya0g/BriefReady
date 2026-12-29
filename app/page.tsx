"use client";

import React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  CheckCircle2,
  ClipboardEdit,
  Quote,
  Send,
  ShieldCheck,
  SlidersHorizontal,
  Wrench,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { HeroPreviewCard } from "@/components/landing/HeroPreviewCard";
import { useApp } from "@/components/AppProvider";

export default function LandingPage() {
  const router = useRouter();
  const { session, authReady, continueAsGuest } = useApp();

  const handleStartAs = (role: "giver" | "doer") => {
    if (!session) {
      continueAsGuest(role);
    }
    router.push(role === "giver" ? "/request/new" : "/dashboard");
  };

  return (
    <div className="flex-1 flex flex-col">
      {/* Hero */}
      <section className="px-4 sm:px-6 pt-14 sm:pt-22 pb-16 text-center max-w-[1040px] mx-auto w-full">
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[var(--surface)] border border-[var(--separator)] text-[13px] font-medium text-[var(--label-2)] mb-6">
          <ShieldCheck
            className="w-4 h-4 text-[var(--accent)]"
            aria-hidden="true"
          />
          <span>Two-stage quote verification · English &amp; Hinglish</span>
        </div>

        <h1 className="text-[36px] sm:text-[52px] font-semibold leading-[1.08] tracking-[-0.03em] text-[var(--label)] max-w-[780px] mx-auto">
          Turn a vague client message into a clear brief, without guessing.
        </h1>

        <p className="mt-5 text-[17px] sm:text-[19px] leading-[1.5] text-[var(--label-2)] max-w-[620px] mx-auto">
          Built for both sides of a project. Every confirmed detail is backed by an exact quote, and anything unstated stays honestly marked “To be confirmed”.
        </p>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Button
            variant="primary"
            size="lg"
            onClick={() => handleStartAs(session?.role ?? "doer")}
          >
            <span>{session ? "Open Workspace" : "Try Workspace"}</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </Button>
          {authReady && session ? (
            <Link
              href="/dashboard"
              className="inline-flex items-center justify-center min-h-[48px] px-6 rounded-full text-[16px] font-medium text-[var(--accent)] hover:bg-[var(--accent-soft)] transition-hig focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            >
              Open Dashboard
            </Link>
          ) : (
            <Link
              href="/signin"
              className="inline-flex items-center justify-center min-h-[48px] px-6 rounded-full text-[16px] font-medium text-[var(--accent)] hover:bg-[var(--accent-soft)] transition-hig focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            >
              Sign In
            </Link>
          )}
        </div>

        <div className="mt-14">
          <HeroPreviewCard />
        </div>
      </section>

      {/* Two-Role Hand-Off Showcase */}
      <section
        aria-label="For Task Givers and Task Doers"
        className="px-4 sm:px-6 py-16 border-t border-[var(--separator)]"
      >
        <div className="max-w-[1040px] mx-auto space-y-8">
          <div className="text-center max-w-[600px] mx-auto">
            <h2 className="text-[28px] sm:text-[34px] font-semibold tracking-[-0.025em] text-[var(--label)]">
              Two clear views. One shared brief.
            </h2>
            <p className="mt-2 text-[15px] text-[var(--label-2)]">
              Choose your role at sign-in and hand briefs back and forth with private share links — no account required for the other person.
            </p>
          </div>

          <div className="grid md:grid-cols-2 gap-5">
            <div className="surface-card rounded-[22px] p-6 sm:p-7 flex flex-col justify-between gap-5">
              <div className="space-y-3">
                <div className="w-11 h-11 rounded-[13px] bg-[var(--accent-soft)] text-[var(--accent)] inline-flex items-center justify-center">
                  <ClipboardEdit className="w-5 h-5" aria-hidden="true" />
                </div>
                <h3 className="text-[20px] font-semibold tracking-[-0.015em] text-[var(--label)]">
                  I give tasks
                </h3>
                <p className="text-[14px] leading-relaxed text-[var(--label-2)]">
                  Client, manager, or founder. Draft a guided request that flags missing details before you send it — then answer follow-up questions in one clean form.
                </p>
              </div>
              <Button
                variant="secondary"
                onClick={() => handleStartAs("giver")}
                className="self-start"
              >
                <Send className="w-4 h-4" aria-hidden="true" />
                Write a Request
              </Button>
            </div>

            <div className="surface-card rounded-[22px] p-6 sm:p-7 flex flex-col justify-between gap-5">
              <div className="space-y-3">
                <div className="w-11 h-11 rounded-[13px] bg-[var(--accent-soft)] text-[var(--accent)] inline-flex items-center justify-center">
                  <Wrench className="w-5 h-5" aria-hidden="true" />
                </div>
                <h3 className="text-[20px] font-semibold tracking-[-0.015em] text-[var(--label)]">
                  I do tasks
                </h3>
                <p className="text-[14px] leading-relaxed text-[var(--label-2)]">
                  Freelancer, agency, or builder. Paste a vague message, verify every claim against verbatim quotes, spot contradictions, and send a single questions link back.
                </p>
              </div>
              <Button
                variant="secondary"
                onClick={() => handleStartAs("doer")}
                className="self-start"
              >
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
                Open Incoming Briefs
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* Core Principles */}
      <section
        aria-label="How BriefReady protects accuracy"
        className="px-4 sm:px-6 py-16 border-t border-[var(--separator)]"
      >
        <div className="max-w-[1040px] mx-auto grid md:grid-cols-3 gap-5">
          {[
            {
              Icon: Quote,
              title: "Grounded verbatim quotes",
              body: "Every quote is checked word-for-word against the original message. Unverified quotes are stripped and flagged for review automatically.",
            },
            {
              Icon: CheckCircle2,
              title: "Honest open questions",
              body: "No fake readiness percentages and no invented budgets. Missing fields stay strictly marked “To be confirmed” with example options.",
            },
            {
              Icon: SlidersHorizontal,
              title: "You stay in control",
              body: "Edit inline, mark exclusions as Out of Scope, or paste a reply to fill open items while preserving your manual edits.",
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
          <span>BriefReady · Grounded project briefs for both sides</span>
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
