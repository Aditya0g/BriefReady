"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeftRight,
  ArrowRight,
  ClipboardEdit,
  Compass,
  FileCheck2,
  HelpCircle,
  MessageSquare,
  Search,
  Send,
  Wrench,
} from "lucide-react";
import { HeroPreviewCard } from "@/components/landing/HeroPreviewCard";
import { PlanetBackdrop } from "@/components/landing/PlanetBackdrop";
import { useApp } from "@/components/AppProvider";

const rd = (ms: number) => ({ "--rd": `${ms}ms` }) as React.CSSProperties;

const FEATURES = [
  {
    icon: FileCheck2,
    title: "Grounded brief engine",
    body: "Every brief field links to the exact words in the client message. Two quote checks catch negations, hedges, and conflicts before you send.",
  },
  {
    icon: HelpCircle,
    title: "Honest open questions",
    body: "Unknown fields stay open and blocking until a real answer fills them. Missing details say “To be confirmed” — never invented.",
  },
  {
    icon: ArrowLeftRight,
    title: "Two-role handoff",
    body: "Task Givers write requests. Task Doers answer with a clear brief. Share with a short server code or a zero-server link.",
  },
  {
    icon: Compass,
    title: "Vetted talent marketplace",
    body: "Browse specialists, filter by budget and delivery time, and compare real packages, reviews, and starting prices.",
  },
  {
    icon: MessageSquare,
    title: "Orders and one inbox",
    body: "Proposals, milestones, deliveries, approvals, and chat live in one place, with the brief attached to every thread.",
  },
  {
    icon: Search,
    title: "Spotlight search and Match",
    body: "Press ⌘K to jump to any brief, service, order, or message. Match Talent scores specialists for any brief with reasons you can read.",
  },
];

const STATS = [
  { value: "11", label: "Brief fields checked in a website brief" },
  { value: "2-stage", label: "Quote check: exact match, then meaning audit" },
  { value: "0", label: "Fields guessed. Unknowns stay open" },
  { value: "2", label: "Roles: Giver writes, Doer delivers" },
];

const TRUST_POINTS = [
  "Verbatim quotes",
  "Blocking open questions",
  "Giver + Doer handoff",
  "Guest mode, no account",
];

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

  useEffect(() => {
    const els = Array.from(document.querySelectorAll<HTMLElement>("[data-reveal]"));
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      els.forEach((el) => el.classList.add("in"));
      return;
    }
    const observer = new IntersectionObserver(
      (entries, obs) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("in");
            obs.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.18, rootMargin: "0px 0px -8% 0px" }
    );
    els.forEach((el) => observer.observe(el));
    const frame = window.requestAnimationFrame(() => {
      els.forEach((el) => {
        const r = el.getBoundingClientRect();
        if (r.top < window.innerHeight * 0.92 && r.bottom > 0) el.classList.add("in");
      });
    });
    return () => {
      window.cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, []);

  return (
    <div className="relative flex-1 flex flex-col">
      <PlanetBackdrop />

      <div className="relative z-10 flex-1 flex flex-col">
        {/* ── HERO ─────────────────────────────────────────────── */}
        <header className="relative min-h-[calc(100vh-56px)] flex flex-col px-5 sm:px-6">
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                "radial-gradient(125% 62% at 50% -10%, rgba(8,18,50,0.92) 0%, rgba(8,18,50,0.42) 44%, transparent 68%), linear-gradient(180deg, rgba(8,18,50,0) 34%, rgba(8,18,50,0.6) 68%, rgba(8,18,50,0.94) 100%)",
            }}
            aria-hidden="true"
          />

          <div className="relative flex-1 flex flex-col items-center justify-center text-center pt-14 pb-10">
            <p className="eyebrow" data-reveal style={rd(40)}>
              Client message → clear brief
            </p>

            <h1
              className="mt-4 text-[clamp(40px,6.4vw,68px)] font-extrabold leading-[1.03] tracking-[-0.035em] text-[var(--label)] max-w-[15ch]"
              data-reveal
              style={{ ...rd(100), textShadow: "0 2px 50px rgba(0,0,0,0.55)" }}
            >
              Clear briefs.
              <br />
              No{" "}
              <em className="not-italic bg-gradient-to-b from-[var(--accent)] to-[var(--accent-2)] bg-clip-text text-transparent">
                guessing
              </em>
              .
            </h1>

            <p
              className="mt-6 max-w-[580px] text-[clamp(16px,2vw,19px)] leading-[1.6] text-[var(--label-2)]"
              data-reveal
              style={rd(160)}
            >
              BriefReady turns a vague client message into a clear project brief.
              Every field shows the exact words behind it, or says “To be
              confirmed”.
            </p>

            <div
              className="mt-9 flex flex-wrap items-center justify-center gap-3.5 w-full sm:w-auto"
              data-reveal
              style={rd(280)}
            >
              <button
                type="button"
                onClick={() => void handleStartAs(session?.role ?? "doer")}
                className="btn-primary inline-flex items-center justify-center gap-2 min-h-[52px] px-7 rounded-full text-[15.5px] font-semibold cursor-pointer transition-hig hover:-translate-y-0.5 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] flex-1 sm:flex-none"
              >
                <span>{session ? "Open workspace" : "Start a sample brief"}</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>

              <Link
                href="/explore"
                className="btn-outline inline-flex items-center justify-center gap-2 min-h-[52px] px-6 rounded-full text-[15.5px] font-semibold transition-hig hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] flex-1 sm:flex-none"
              >
                <Compass className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
                <span>Browse talent</span>
              </Link>

              {!authReady || !session ? (
                <Link
                  href="/signin"
                  className="inline-flex items-center justify-center min-h-[52px] px-5 rounded-full text-[15px] font-semibold text-[var(--label)] bg-[var(--surface)] border border-[var(--separator-strong)] backdrop-blur-md hover:bg-[var(--surface-2)] transition-hig focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                >
                  Sign in
                </Link>
              ) : null}
            </div>

            {!session ? (
              <p
                className="mt-5 text-[13px] text-[var(--label-2)]"
                style={{ ...rd(360), textShadow: "0 1px 14px rgba(0,0,0,0.75)" }}
                data-reveal
              >
                Guest mode: try the sample brief right away. No account needed.
              </p>
            ) : null}
          </div>

          {/* Trust strip */}
          <div className="relative pb-9 sm:pb-12 text-center" data-reveal style={rd(440)}>
            <span className="block text-[11.5px] font-semibold uppercase tracking-[0.18em] text-[var(--label-3)]">
              Grounded in the exact words
            </span>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-x-7 gap-y-2.5">
              {TRUST_POINTS.map((point) => (
                <span
                  key={point}
                  className="text-[14px] sm:text-[15px] font-semibold text-[var(--label-2)]"
                  style={{ textShadow: "0 1px 18px rgba(0,0,0,0.55)" }}
                >
                  {point}
                </span>
              ))}
            </div>
          </div>
        </header>

        {/* ── FEATURES ─────────────────────────────────────────── */}
        <section id="features" className="relative px-5 sm:px-6 py-20 sm:py-28">
          <div className="max-w-[1180px] mx-auto">
            <div className="max-w-[680px] mx-auto text-center mb-12 sm:mb-16">
              <span className="eyebrow" data-reveal>
                Everything in orbit
              </span>
              <h2
                className="mt-3 text-[clamp(30px,4.4vw,50px)] font-extrabold leading-[1.05] tracking-[-0.025em] text-[var(--label)]"
                data-reveal
                style={{ ...rd(70), textShadow: "0 2px 40px rgba(0,0,0,0.55)" }}
              >
                One workspace for the whole brief-to-delivery flow
              </h2>
              <p
                className="mt-4 text-[17px] sm:text-[18px] leading-[1.65] text-[var(--label-2)]"
                data-reveal
                style={rd(140)}
              >
                Stop stitching chats, notes, and guesswork together. BriefReady
                keeps every word traceable from the first message to the final
                delivery.
              </p>
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-[18px]">
              {FEATURES.map((feature, i) => {
                const Icon = feature.icon;
                return (
                  <div key={feature.title} data-reveal style={rd(i * 80)} className="flex">
                    <article className="surface-card rounded-[18px] p-6 sm:p-7 flex-1 hover:-translate-y-1 hover:border-[var(--separator-strong)] hover:bg-[var(--surface-2)] transition-hig">
                      <div className="w-[46px] h-[46px] rounded-[12px] flex items-center justify-center text-[var(--accent)] bg-[var(--accent-soft)] border border-[color-mix(in_srgb,var(--accent)_20%,transparent)] mb-5">
                        <Icon className="w-[22px] h-[22px]" aria-hidden="true" />
                      </div>
                      <h3 className="text-[19px] font-bold tracking-[-0.015em] text-[var(--label)] mb-2.5">
                        {feature.title}
                      </h3>
                      <p className="text-[14.5px] leading-[1.65] text-[var(--label-2)]">
                        {feature.body}
                      </p>
                    </article>
                  </div>
                );
              })}
            </div>

            {/* Two entry cards */}
            <div className="mt-6 grid md:grid-cols-2 gap-[18px]">
              <button
                type="button"
                onClick={() => void handleStartAs("giver")}
                data-reveal
                style={rd(60)}
                className="group text-left surface-card rounded-[18px] p-6 flex items-center justify-between gap-4 hover:-translate-y-1 hover:border-[var(--separator-strong)] transition-hig cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <span className="w-11 h-11 rounded-[12px] bg-[var(--accent-soft)] text-[var(--accent)] inline-flex items-center justify-center shrink-0">
                    <ClipboardEdit className="w-5 h-5" aria-hidden="true" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[17px] font-bold tracking-[-0.015em] text-[var(--label)]">
                      I give tasks
                    </span>
                    <span className="mt-0.5 block text-[13px] text-[var(--label-2)]">
                      Write a request in plain words. Send a brief your doer can follow.
                    </span>
                  </span>
                </div>
                <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[var(--accent)] shrink-0">
                  <Send className="w-3.5 h-3.5" aria-hidden="true" />
                  New request
                </span>
              </button>

              <button
                type="button"
                onClick={() => void handleStartAs("doer")}
                data-reveal
                style={rd(140)}
                className="group text-left surface-card rounded-[18px] p-6 flex items-center justify-between gap-4 hover:-translate-y-1 hover:border-[var(--separator-strong)] transition-hig cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <span className="w-11 h-11 rounded-[12px] bg-[var(--accent-soft)] text-[var(--accent)] inline-flex items-center justify-center shrink-0">
                    <Wrench className="w-5 h-5" aria-hidden="true" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[17px] font-bold tracking-[-0.015em] text-[var(--label)]">
                      I do tasks
                    </span>
                    <span className="mt-0.5 block text-[13px] text-[var(--label-2)]">
                      Paste a client message. Get the brief, the quotes, and the questions to ask.
                    </span>
                  </span>
                </div>
                <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[var(--accent)] shrink-0">
                  Briefs
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </span>
              </button>
            </div>
          </div>
        </section>

        {/* ── SHOWCASE + STATS ─────────────────────────────────── */}
        <section id="showcase" className="relative px-5 sm:px-6 py-10 sm:py-16">
          <div className="max-w-[1180px] mx-auto">
            <div className="grid lg:grid-cols-[1fr_1.08fr] gap-10 lg:gap-16 items-center">
              <div className="text-center lg:text-left flex flex-col items-center lg:items-start" data-reveal>
                <span className="eyebrow">Built for clarity</span>
                <h2
                  className="mt-3 text-[clamp(30px,4.4vw,50px)] font-extrabold leading-[1.05] tracking-[-0.025em] text-[var(--label)]"
                  style={{ textShadow: "0 2px 40px rgba(0,0,0,0.55)" }}
                >
                  See vague words become a brief you can defend
                </h2>
                <p className="mt-4 max-w-[520px] text-[17px] sm:text-[18px] leading-[1.65] text-[var(--label-2)]">
                  Paste a client message. BriefReady pulls out each field with
                  the quote behind it. Where the message is silent, the field
                  stays open and blocking — so you ask before you quote a price.
                </p>
                <button
                  type="button"
                  onClick={() => void handleStartAs("giver")}
                  className="btn-primary mt-7 inline-flex items-center justify-center gap-2 min-h-[48px] px-6 rounded-full text-[15px] font-semibold cursor-pointer transition-hig hover:-translate-y-0.5 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                >
                  Try it with a sample brief
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>

              <div data-reveal style={rd(120)}>
                <HeroPreviewCard />
              </div>
            </div>

            {/* Stats */}
            <div className="mt-16 sm:mt-24 grid grid-cols-2 lg:grid-cols-4 gap-[18px]">
              {STATS.map((stat, i) => (
                <div
                  key={stat.label}
                  data-reveal
                  style={rd(i * 80)}
                  className="surface-card rounded-[18px] text-center px-4 py-7 sm:py-8"
                >
                  <div className="text-[clamp(30px,4vw,44px)] font-extrabold leading-[1.05] tracking-[-0.02em] bg-gradient-to-b from-[var(--label)] to-[var(--accent)] bg-clip-text text-transparent">
                    {stat.value}
                  </div>
                  <div className="mt-2 text-[13.5px] leading-[1.5] text-[var(--label-2)]">
                    {stat.label}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ── CTA ──────────────────────────────────────────────── */}
        <section id="cta" className="relative px-5 sm:px-6 pt-14 sm:pt-20">
          <div className="max-w-[1180px] mx-auto">
            <div
              className="gradient-border relative text-center max-w-[780px] mx-auto rounded-[26px] border border-[var(--separator-strong)] px-6 sm:px-12 py-12 sm:py-16 shadow-[var(--glass-shadow)] backdrop-blur-[18px]"
              style={{
                background:
                  "radial-gradient(120% 140% at 50% 0%, color-mix(in srgb, var(--accent) 18%, transparent), transparent 55%), var(--surface-2)",
              }}
              data-reveal
            >
              <span className="eyebrow">Ready when you are</span>
              <h2
                className="mt-3 text-[clamp(30px,4.4vw,50px)] font-extrabold leading-[1.05] tracking-[-0.025em] text-[var(--label)]"
                style={{ textShadow: "0 2px 40px rgba(0,0,0,0.5)" }}
              >
                Send a brief you can stand behind
              </h2>
              <p className="mt-4 mb-8 mx-auto max-w-[520px] text-[17px] sm:text-[18px] leading-[1.65] text-[var(--label-2)]">
                Start with the sample brief — no account needed. Sign in when
                you want your briefs, orders, and messages synced to your
                account.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3.5">
                <button
                  type="button"
                  onClick={() => void handleStartAs(session?.role ?? "doer")}
                  className="btn-primary inline-flex items-center justify-center gap-2 min-h-[50px] px-6 rounded-full text-[15px] font-semibold cursor-pointer transition-hig hover:-translate-y-0.5 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                >
                  {session ? "Open workspace" : "Start a sample brief"}
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
                <Link
                  href="/explore"
                  className="btn-outline inline-flex items-center justify-center gap-2 min-h-[50px] px-6 rounded-full text-[15px] font-semibold transition-hig hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                >
                  Browse talent
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* ── FOOTER ───────────────────────────────────────────── */}
        <footer className="relative px-5 sm:px-6 pt-16 sm:pt-24 pb-10">
          <div className="max-w-[1180px] mx-auto">
            <div className="flex flex-wrap justify-between gap-10 border-t border-[var(--separator)] pt-10">
              <div className="max-w-[300px]">
                <Link
                  href="/"
                  className="inline-flex items-center gap-2 font-extrabold text-[18px] tracking-[0.02em] text-[var(--label)]"
                >
                  <span className="text-[var(--accent)] text-[13px]" aria-hidden="true">
                    ▲
                  </span>
                  BriefReady
                </Link>
                <p className="mt-3.5 text-[14.5px] leading-[1.6] text-[var(--label-2)]">
                  Clear project briefs, grounded in the client&apos;s own words —
                  from the first message to the final delivery.
                </p>
              </div>

              <div className="flex gap-12 sm:gap-20 flex-wrap">
                <div>
                  <h4 className="text-[11.5px] font-semibold uppercase tracking-[0.16em] text-[var(--label-3)] mb-4">
                    Product
                    </h4>
                  <div className="flex flex-col gap-2.5 text-[14.5px]">
                    <Link href="/dashboard" className="text-[var(--label-2)] hover:text-[var(--label)] transition-hig">
                      Briefs
                    </Link>
                    <Link href="/explore" className="text-[var(--label-2)] hover:text-[var(--label)] transition-hig">
                      Talent
                    </Link>
                    <Link href="/orders" className="text-[var(--label-2)] hover:text-[var(--label)] transition-hig">
                      Orders
                    </Link>
                    <Link href="/messages" className="text-[var(--label-2)] hover:text-[var(--label)] transition-hig">
                      Messages
                    </Link>
                  </div>
                </div>

                <div>
                  <h3 className="text-[11.5px] font-semibold uppercase tracking-[0.16em] text-[var(--label-3)] mb-4">
                    Workspace
                  </h3>
                  <div className="flex flex-col gap-2.5 text-[14.5px]">
                    <Link href="/request/new" className="text-[var(--label-2)] hover:text-[var(--label)] transition-hig">
                      New request
                    </Link>
                    <Link href="/settings" className="text-[var(--label-2)] hover:text-[var(--label)] transition-hig">
                      Settings
                    </Link>
                    <Link href="/signin" className="text-[var(--label-2)] hover:text-[var(--label)] transition-hig">
                      Sign in
                    </Link>
                  </div>
                </div>
              </div>
            </div>

            <p className="mt-12 text-center text-[13px] text-[var(--label-3)]">
              © {new Date().getFullYear()} BriefReady — Clear briefs, no guessing.
            </p>
          </div>
        </footer>
      </div>
    </div>
  );
}
