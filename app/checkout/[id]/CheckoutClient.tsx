"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  FileText,
  Loader2,
  Paperclip,
  ShieldCheck,
  X,
} from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { Button } from "@/components/ui/Button";
import { Input, Textarea } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { SmartImage } from "@/components/ui/SmartImage";
import { countBlockingOpen, type Brief, type MarketplaceOrder, type TierKey } from "@/lib/types";

function summarizeBrief(brief: Brief): string {
  const confirmed = brief.items
    .filter((i) => i.status === "confirmed")
    .map((i) => `${i.dimension}: ${i.value}`);
  return confirmed.length > 0 ? confirmed.join("\n") : brief.sourceMessage;
}

export default function CheckoutClient() {
  const params = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const router = useRouter();
  const { services, briefs, placeOrder, showToast } = useApp();

  const service = services.find((s) => s.id === params?.id);
  const initialTierParam = searchParams.get("tier");
  const initialTier: TierKey =
    initialTierParam === "basic" || initialTierParam === "premium"
      ? initialTierParam
      : "standard";
  const initialBriefId = searchParams.get("briefId") ?? "";

  const prefilledRef = useRef(false);

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [tierKey, setTierKey] = useState<TierKey>(initialTier);
  const [selectedBriefId, setSelectedBriefId] = useState(initialBriefId);
  const [projectTitle, setProjectTitle] = useState("");
  const [projectGoals, setProjectGoals] = useState("");
  const [attachments, setAttachments] = useState<string[]>([]);
  const [attachInput, setAttachInput] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [createdOrder, setCreatedOrder] = useState<MarketplaceOrder | null>(null);

  useEffect(() => {
    if (!initialBriefId || prefilledRef.current) return;
    const found = briefs.find((b) => b.id === initialBriefId);
    if (!found) return;
    const frame = window.requestAnimationFrame(() => {
      if (prefilledRef.current) return;
      prefilledRef.current = true;
      setSelectedBriefId(found.id);
      setProjectTitle(found.title);
      setProjectGoals(summarizeBrief(found));
    });
    return () => window.cancelAnimationFrame(frame);
  }, [initialBriefId, briefs]);

  if (!service) {
    return (
      <div className="max-w-[520px] mx-auto px-4 py-24 text-center space-y-4">
        <h1 className="text-[24px] font-semibold text-[var(--label)]">
          Service not found
        </h1>
        <Link href="/explore">
          <Button variant="primary">Browse Talent</Button>
        </Link>
      </div>
    );
  }

  const tier = service.tiers[tierKey];
  const escrowFee = Math.round(tier.price * 0.05);
  const total = tier.price + escrowFee;
  const activeBrief = briefs.find((b) => b.id === selectedBriefId);

  const handleSelectBrief = (briefId: string) => {
    prefilledRef.current = true;
    setSelectedBriefId(briefId);
    const found = briefs.find((b) => b.id === briefId);
    if (found) {
      setProjectTitle(found.title);
      setProjectGoals(summarizeBrief(found));
      showToast(`Loaded "${found.title}"`, "info");
    }
  };

  const handleAddAttachment = () => {
    const clean = attachInput.trim();
    if (!clean) return;
    setAttachments((prev) => Array.from(new Set([...prev, clean])));
    setAttachInput("");
  };

  const handleSubmitOrder = async (asDraft = false) => {
    const title = projectTitle.trim() || `${service.breadcrumb} Brief`;
    setSubmitting(true);
    try {
      const order = await placeOrder({
        serviceId: service.id,
        tierKey,
        title,
        briefId: activeBrief?.id,
        briefTitle: activeBrief?.title,
        briefGoals: projectGoals.trim() || undefined,
        attachments,
        asDraft,
      });
      if (!order) {
        showToast("Could not create order", "error");
        return;
      }
      setCreatedOrder(order);
      if (asDraft) {
        showToast("Saved draft", "success");
        router.push("/orders?tab=draft");
      } else {
        setStep(3);
        showToast(`Order ${order.code} started`, "success");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-[1040px] mx-auto w-full px-4 sm:px-6 py-8 sm:py-10 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <Link
            href={`/service/${service.id}`}
            className="inline-flex items-center gap-1 text-[13px] font-medium text-[var(--label-2)] hover:text-[var(--accent)]"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            Back
          </Link>
          <h1 className="text-[28px] sm:text-[32px] font-semibold tracking-[-0.025em] text-[var(--label)]">
            {step === 1
              ? "Attach Brief"
              : step === 2
              ? "Review & Pay"
              : "Order Confirmed"}
          </h1>
        </div>

        {/* Stepper */}
        <div className="flex items-center gap-2 text-[12.5px] font-medium">
          {[
            { n: 1, label: "Brief" },
            { n: 2, label: "Review" },
            { n: 3, label: "Confirmed" },
          ].map(({ n, label }) => (
            <span
              key={n}
              className={`px-3 py-1 rounded-full ${
                step === n
                  ? "bg-[var(--accent)] text-[var(--on-accent)]"
                  : step > n
                  ? "bg-[var(--status-confirmed-bg)] text-[var(--status-confirmed-fg)]"
                  : "bg-[var(--separator)] text-[var(--label-3)]"
              }`}
            >
              {n}. {label}
            </span>
          ))}
        </div>
      </div>

      {step === 3 && createdOrder ? (
        <div className="surface-card rounded-[22px] p-8 sm:p-10 text-center max-w-[600px] mx-auto space-y-5">
          <div className="w-12 h-12 rounded-full bg-[var(--status-confirmed-bg)] text-[var(--status-confirmed-fg)] inline-flex items-center justify-center">
            <CheckCircle2 className="w-6 h-6" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <h2 className="text-[24px] font-semibold text-[var(--label)]">
              {createdOrder.code}
            </h2>
            <p className="text-[14px] text-[var(--label-2)]">
              {createdOrder.title} · {createdOrder.dueLabel}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
            <Link
              href="/orders"
              className="inline-flex items-center justify-center h-[42px] px-5 rounded-full bg-[var(--accent)] text-[var(--on-accent)] text-[14px] font-medium hover:bg-[var(--accent-hover)] transition-hig"
            >
              View Orders
            </Link>
            <Link
              href="/messages"
              className="inline-flex items-center justify-center h-[42px] px-5 rounded-full border border-[var(--separator-strong)] text-[14px] font-medium text-[var(--label)] hover:bg-[var(--surface-2)] transition-hig"
            >
              Open Messages
            </Link>
          </div>
        </div>
      ) : (
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          {/* Left Form */}
          <div className="lg:col-span-8 surface-card rounded-[20px] p-6 space-y-5">
            {step === 1 ? (
              <>
                <div className="space-y-1.5">
                  <label
                    htmlFor="import-brief-select"
                    className="block text-[13px] font-semibold text-[var(--label)]"
                  >
                    Import Brief
                  </label>
                  <Select
                    id="import-brief-select"
                    wrapperClassName="w-full"
                    value={selectedBriefId}
                    onChange={(e) => handleSelectBrief(e.target.value)}
                  >
                    <option value="">Start blank</option>
                    {briefs.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.title} ({countBlockingOpen(b.items)} open)
                      </option>
                    ))}
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="checkout-title"
                    className="block text-[13px] font-semibold text-[var(--label)]"
                  >
                    Project Title
                  </label>
                  <Input
                    id="checkout-title"
                    value={projectTitle}
                    onChange={(e) => {
                      prefilledRef.current = true;
                      setProjectTitle(e.target.value);
                    }}
                    placeholder={`${service.breadcrumb} project`}
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="checkout-goals"
                    className="block text-[13px] font-semibold text-[var(--label)]"
                  >
                    Goals &amp; Scope
                  </label>
                  <Textarea
                    id="checkout-goals"
                    rows={6}
                    value={projectGoals}
                    onChange={(e) => {
                      prefilledRef.current = true;
                      setProjectGoals(e.target.value);
                    }}
                    placeholder="Confirmed facts, deliverables, and constraints…"
                  />
                </div>

                <div className="space-y-2">
                  <label
                    htmlFor="checkout-attach"
                    className="block text-[13px] font-semibold text-[var(--label)]"
                  >
                    Attachments
                  </label>
                  <div className="flex gap-2">
                    <Input
                      id="checkout-attach"
                      placeholder="Figma URL, spec.pdf, or link…"
                      value={attachInput}
                      onChange={(e) => setAttachInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          handleAddAttachment();
                        }
                      }}
                    />
                    <Button variant="secondary" onClick={handleAddAttachment}>
                      <Paperclip className="w-4 h-4" aria-hidden="true" />
                      Add
                    </Button>
                  </div>
                  {attachments.length > 0 && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {attachments.map((att) => (
                        <span
                          key={att}
                          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--separator)] text-[12.5px] text-[var(--label)]"
                        >
                          <FileText className="w-3.5 h-3.5 text-[var(--label-2)]" aria-hidden="true" />
                          <span className="max-w-[200px] truncate">{att}</span>
                          <button
                            type="button"
                            onClick={() =>
                              setAttachments((prev) => prev.filter((x) => x !== att))
                            }
                            aria-label={`Remove ${att}`}
                            className="cursor-pointer hover:text-[var(--status-review-fg)]"
                          >
                            <X className="w-3 h-3" aria-hidden="true" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[var(--separator)]">
                  <Button
                    variant="secondary"
                    onClick={() => handleSubmitOrder(true)}
                    disabled={submitting}
                  >
                    Save Draft
                  </Button>
                  <Button variant="primary" onClick={() => setStep(2)}>
                    Continue
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </Button>
                </div>
              </>
            ) : (
              <div className="space-y-5">
                <div className="rounded-[14px] p-4 bg-[var(--surface-2)] border border-[var(--separator)] space-y-2">
                  <p className="text-[12px] font-semibold uppercase tracking-[0.06em] text-[var(--label-3)]">
                    Brief
                  </p>
                  <p className="text-[15px] font-semibold text-[var(--label)]">
                    {projectTitle.trim() || `${service.breadcrumb} Brief`}
                  </p>
                  {projectGoals.trim() && (
                    <p className="text-[13.5px] text-[var(--label-2)] whitespace-pre-wrap">
                      {projectGoals}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="checkout-tier"
                    className="block text-[13px] font-semibold text-[var(--label)]"
                  >
                    Package
                  </label>
                  <Select
                    id="checkout-tier"
                    wrapperClassName="w-full"
                    value={tierKey}
                    onChange={(e) => setTierKey(e.target.value as TierKey)}
                  >
                    {(["basic", "standard", "premium"] as TierKey[]).map((k) => (
                      <option key={k} value={k}>
                        {service.tiers[k].label} — {service.tiers[k].title} (${service.tiers[k].price})
                      </option>
                    ))}
                  </Select>
                </div>

                <div className="flex items-center gap-2 text-[13px] text-[var(--status-confirmed-fg)]">
                  <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Escrow protection · Released after approval</span>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[var(--separator)]">
                  <Button variant="secondary" onClick={() => setStep(1)}>
                    Back
                  </Button>
                  <Button
                    variant="primary"
                    onClick={() => handleSubmitOrder(false)}
                    disabled={submitting}
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                        Confirming…
                      </>
                    ) : (
                      `Confirm & Pay ($${total})`
                    )}
                  </Button>
                </div>
              </div>
            )}
          </div>

          {/* Summary Rail */}
          <aside className="lg:col-span-4 surface-card rounded-[20px] p-5 space-y-4 lg:sticky lg:top-[76px]">
            <div className="flex gap-3">
              <SmartImage
                src={service.image}
                alt={service.title}
                className="w-[68px] h-[68px] rounded-[11px] object-cover shrink-0"
              />
              <div className="min-w-0">
                <p className="text-[12px] text-[var(--label-2)] truncate">
                  {service.sellerName}
                </p>
                <h2 className="text-[14px] font-semibold text-[var(--label)] line-clamp-2 leading-snug">
                  {service.title}
                </h2>
              </div>
            </div>

            <div className="space-y-2 pt-3 border-t border-[var(--separator)] text-[13.5px]">
              <div className="flex justify-between">
                <span className="text-[var(--label-2)]">{tier.label} Package</span>
                <span className="font-medium text-[var(--label)] tabular-nums">
                  ${tier.price}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--label-2)]">Escrow fee (5%)</span>
                <span className="font-medium text-[var(--label)] tabular-nums">
                  ${escrowFee}
                </span>
              </div>
              <div className="flex justify-between pt-2 border-t border-[var(--separator)] text-[15px] font-semibold text-[var(--label)]">
                <span>Total</span>
                <span className="tabular-nums">${total}</span>
              </div>
            </div>

            <div className="flex items-center gap-1.5 text-[12.5px] text-[var(--label-3)]">
              <Clock className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{tier.deliveryDays} days delivery · {tier.revisions}</span>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
