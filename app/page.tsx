"use client";

import React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  ClipboardEdit,
  Compass,
  Send,
  Wrench,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { HeroPreviewCard } from "@/components/landing/HeroPreviewCard";
import { useApp } from "@/components/AppProvider";

export default function LandingPage() {
  const router = useRouter();
  const { session, authReady, continueAsGuest } = useApp();

  const handleStartAs = async (role: "giver" | "doer") => {
    if (!session) {
      const guest = await continueAsGuest(role);
      if (!guest) return;
    }
    router.push(role === "giver" ? "/request/new" : "/dashboard");
  };

  return (
    <div className="flex-1 flex flex-col">
      {/* Hero */}
      <section className="px-4 sm:px-6 pt-14 sm:pt-20 pb-14 text-center max-w-[1040px] mx-auto w-full">
        <h1 className="text-[36px] sm:text-[54px] font-semibold leading-[1.06] tracking-[-0.035em] text-[var(--label)] max-w-[760px] mx-auto">
          Clear briefs. No guessing.
        </h1>

        <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
          <Button
            variant="primary"
            size="lg"
            onClick={() => handleStartAs(session?.role ?? "doer")}
          >
            <span>{session ? "Open Workspace" : "Try Workspace"}</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </Button>
          <Link
            href="/explore"
            className="inline-flex items-center justify-center gap-1.5 min-h-[48px] px-6 rounded-full text-[15.5px] font-medium text-[var(--label)] bg-[var(--surface)] border border-[var(--separator-strong)] hover:bg-[var(--surface-2)] transition-hig focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
          >
            <Compass className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
            <span>Browse Talent</span>
          </Link>
          {!authReady || !session ? (
            <Link
              href="/signin"
              className="inline-flex items-center justify-center min-h-[48px] px-5 rounded-full text-[15.5px] font-medium text-[var(--accent)] hover:bg-[var(--accent-soft)] transition-hig focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            >
              Sign In
            </Link>
          ) : null}
        </div>

        <div className="mt-12">
          <HeroPreviewCard />
        </div>
      </section>

      {/* Two Plain Role Cards */}
      <section className="px-4 sm:px-6 pb-16 max-w-[1040px] mx-auto w-full">
        <div className="grid md:grid-cols-2 gap-4">
          <button
            type="button"
            onClick={() => handleStartAs("giver")}
            className="text-left surface-card rounded-[20px] p-6 flex items-center justify-between gap-4 hover:border-[var(--accent)]/50 transition-hig cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-11 h-11 rounded-[12px] bg-[var(--accent-soft)] text-[var(--accent)] inline-flex items-center justify-center shrink-0">
                <ClipboardEdit className="w-5 h-5" aria-hidden="true" />
              </div>
              <span className="text-[19px] font-semibold tracking-[-0.015em] text-[var(--label)]">
                I give tasks
              </span>
            </div>
            <span className="inline-flex items-center gap-1.5 text-[13.5px] font-medium text-[var(--accent)] shrink-0">
              <Send className="w-3.5 h-3.5" aria-hidden="true" />
              New Request
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleStartAs("doer")}
            className="text-left surface-card rounded-[20px] p-6 flex items-center justify-between gap-4 hover:border-[var(--accent)]/50 transition-hig cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-11 h-11 rounded-[12px] bg-[var(--accent-soft)] text-[var(--accent)] inline-flex items-center justify-center shrink-0">
                <Wrench className="w-5 h-5" aria-hidden="true" />
              </div>
              <span className="text-[19px] font-semibold tracking-[-0.015em] text-[var(--label)]">
                I do tasks
              </span>
            </div>
            <span className="inline-flex items-center gap-1.5 text-[13.5px] font-medium text-[var(--accent)] shrink-0">
              Briefs
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </span>
          </button>
        </div>
      </section>

      {/* Footer */}
      <footer className="mt-auto px-4 sm:px-6 py-7 border-t border-[var(--separator)]">
        <div className="max-w-[1040px] mx-auto flex flex-wrap items-center justify-between gap-4 text-[13px] text-[var(--label-3)]">
          <span>BriefReady</span>
          <div className="flex items-center gap-5">
            <Link href="/dashboard" className="hover:text-[var(--label)] transition-hig">
              Briefs
            </Link>
            <Link href="/explore" className="hover:text-[var(--label)] transition-hig">
              Talent
            </Link>
            <Link href="/orders" className="hover:text-[var(--label)] transition-hig">
              Orders
            </Link>
            <Link href="/settings" className="hover:text-[var(--label)] transition-hig">
              Settings
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
