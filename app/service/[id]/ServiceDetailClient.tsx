"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowRight,
  Bookmark,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  MapPin,
  MessageSquare,
  RotateCcw,
  Star,
} from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { Button } from "@/components/ui/Button";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { SmartImage } from "@/components/ui/SmartImage";
import type { TierKey } from "@/lib/types";

export default function ServiceDetailClient() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { services, bookmarks, toggleBookmark, openSellerChat } = useApp();

  const service = services.find((s) => s.id === params?.id);
  const [selectedImg, setSelectedImg] = useState(0);
  const [tierKey, setTierKey] = useState<TierKey>("standard");
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [messaging, setMessaging] = useState(false);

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
  const saved = bookmarks.includes(service.id);

  const handleAsk = async () => {
    setMessaging(true);
    try {
      const thread = await openSellerChat({
        sellerName: service.sellerName,
        sellerAvatar: service.sellerAvatar,
        serviceId: service.id,
      });
      if (thread) {
        router.push(`/messages?thread=${encodeURIComponent(thread.id)}`);
      } else {
        router.push("/messages");
      }
    } finally {
      setMessaging(false);
    }
  };

  return (
    <div className="max-w-[1200px] mx-auto w-full px-4 sm:px-6 py-8 sm:py-10 space-y-6">
      {/* Breadcrumbs */}
      <nav aria-label="Breadcrumb" className="text-[13px] text-[var(--label-3)] flex items-center gap-1.5 flex-wrap">
        <Link href="/explore" className="hover:text-[var(--label)]">
          Talent
        </Link>
        <span>/</span>
        <Link
          href={`/search?category=${encodeURIComponent(service.category)}`}
          className="hover:text-[var(--label)]"
        >
          {service.category}
        </Link>
        <span>/</span>
        <span className="text-[var(--label-2)]">{service.breadcrumb}</span>
      </nav>

      <div className="grid lg:grid-cols-12 gap-8 items-start">
        {/* Main Column */}
        <div className="lg:col-span-8 space-y-7">
          <div className="space-y-4">
            <h1 className="text-[28px] sm:text-[34px] font-semibold tracking-[-0.025em] text-[var(--label)] leading-tight">
              {service.title}
            </h1>

            {/* Seller strip */}
            <div className="flex flex-wrap items-center justify-between gap-3 py-3 border-y border-[var(--separator)]">
              <div className="flex items-center gap-3">
                <SmartImage
                  src={service.sellerAvatar}
                  alt={service.sellerName}
                  avatar
                  className="w-10 h-10 rounded-full object-cover shrink-0"
                />
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-[14.5px] font-semibold text-[var(--label)]">
                      {service.sellerName}
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-[var(--accent-soft)] text-[var(--accent)]">
                      {service.sellerBadge}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-[12.5px] text-[var(--label-2)]">
                    <span className="inline-flex items-center gap-1 font-semibold text-[var(--label)] tabular-nums">
                      <Star
                        className="w-3.5 h-3.5 fill-[var(--status-unclear-fg)] text-[var(--status-unclear-fg)]"
                        aria-hidden="true"
                      />
                      {service.rating.toFixed(1)} ({service.reviewCount})
                    </span>
                    <span>·</span>
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3 h-3" aria-hidden="true" />
                      {service.sellerLocation}
                    </span>
                    <span>·</span>
                    <span>Replies in {service.sellerResponseTime}</span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => toggleBookmark(service.id)}
                >
                  <Bookmark
                    className={`w-3.5 h-3.5 ${saved ? "fill-[var(--accent)] text-[var(--accent)]" : ""}`}
                    aria-hidden="true"
                  />
                  {saved ? "Saved" : "Save"}
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={handleAsk}
                  disabled={messaging}
                >
                  <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
                  Ask a question
                </Button>
              </div>
            </div>
          </div>

          {/* 4-thumbnail gallery */}
          <div className="space-y-3">
            <div className="aspect-[16/9] rounded-[18px] overflow-hidden bg-[var(--surface-2)] border border-[var(--separator)]">
              <SmartImage
                src={service.gallery[selectedImg]?.src ?? service.image}
                alt={service.gallery[selectedImg]?.alt ?? service.title}
                className="w-full h-full object-cover"
              />
            </div>
            <div className="grid grid-cols-4 gap-2.5">
              {service.gallery.map((item, idx) => (
                <button
                  key={item.alt}
                  type="button"
                  onClick={() => setSelectedImg(idx)}
                  className={`aspect-[16/10] rounded-[10px] overflow-hidden border-2 transition-hig cursor-pointer ${
                    idx === selectedImg
                      ? "border-[var(--accent)]"
                      : "border-transparent opacity-75 hover:opacity-100"
                  }`}
                >
                  <SmartImage
                    src={item.src}
                    alt={item.alt}
                    className="w-full h-full object-cover"
                  />
                </button>
              ))}
            </div>
          </div>

          {/* About */}
          <section className="surface-card rounded-[18px] p-6 space-y-4">
            <h2 className="text-[19px] font-semibold text-[var(--label)]">About</h2>
            <p className="text-[15px] leading-relaxed text-[var(--label-2)]">
              {service.about}
            </p>
            <div className="flex flex-wrap gap-2">
              {service.tags.map((tag) => (
                <span
                  key={tag}
                  className="px-3 py-1 rounded-full bg-[var(--separator)] text-[12.5px] font-medium text-[var(--label)]"
                >
                  {tag}
                </span>
              ))}
            </div>
          </section>

          {/* FAQs */}
          {service.faqs.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-[19px] font-semibold text-[var(--label)]">FAQ</h2>
              <div className="surface-card rounded-[18px] divide-y divide-[var(--separator)] overflow-hidden">
                {service.faqs.map((faq, idx) => {
                  const isOpen = openFaq === idx;
                  return (
                    <div key={faq.q}>
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        onClick={() => setOpenFaq(isOpen ? null : idx)}
                        className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left text-[14.5px] font-semibold text-[var(--label)] cursor-pointer hover:bg-[var(--surface-2)] transition-hig"
                      >
                        <span>{faq.q}</span>
                        {isOpen ? (
                          <ChevronUp className="w-4 h-4 text-[var(--label-3)] shrink-0" aria-hidden="true" />
                        ) : (
                          <ChevronDown className="w-4 h-4 text-[var(--label-3)] shrink-0" aria-hidden="true" />
                        )}
                      </button>
                      {isOpen && (
                        <div className="px-5 pb-4 text-[14px] leading-relaxed text-[var(--label-2)]">
                          {faq.a}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Reviews */}
          {service.reviews.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-[19px] font-semibold text-[var(--label)]">
                Reviews
              </h2>
              <div className="space-y-3">
                {service.reviews.map((rev) => (
                  <div
                    key={rev.id}
                    className="surface-card rounded-[16px] p-5 space-y-2"
                  >
                    <div className="flex items-center justify-between text-[13.5px]">
                      <span className="font-semibold text-[var(--label)]">
                        {rev.author}
                      </span>
                      <span className="font-semibold text-[var(--status-unclear-fg)] tabular-nums">
                        {rev.rating}
                      </span>
                    </div>
                    <p className="text-[14.5px] leading-relaxed text-[var(--label-2)]">
                      {rev.comment}
                    </p>
                    <p className="text-[12px] text-[var(--label-3)]">{rev.meta}</p>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>

        {/* Sticky Tier Card */}
        <aside className="lg:col-span-4 lg:sticky lg:top-[76px]">
          <div className="surface-card rounded-[20px] p-5 space-y-5">
            <SegmentedControl<TierKey>
              ariaLabel="Package tier"
              fullWidth
              value={tierKey}
              onChange={setTierKey}
              options={[
                { value: "basic", label: "Basic" },
                { value: "standard", label: "Standard" },
                { value: "premium", label: "Premium" },
              ]}
            />

            <div className="flex items-baseline justify-between gap-2">
              <h3 className="text-[16px] font-semibold text-[var(--label)]">
                {tier.title}
              </h3>
              <span className="text-[24px] font-semibold tracking-[-0.02em] text-[var(--label)] tabular-nums">
                ${tier.price}
              </span>
            </div>

            <div className="flex items-center gap-4 text-[13px] text-[var(--label-2)]">
              <span className="inline-flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-[var(--label-3)]" aria-hidden="true" />
                {tier.deliveryDays}d delivery
              </span>
              <span className="inline-flex items-center gap-1.5">
                <RotateCcw className="w-4 h-4 text-[var(--label-3)]" aria-hidden="true" />
                {tier.revisions}
              </span>
            </div>

            <ul className="space-y-2 pt-2 border-t border-[var(--separator)]">
              {tier.items.map((item) => (
                <li
                  key={item}
                  className="flex items-start gap-2 text-[13.5px] text-[var(--label)]"
                >
                  <Check
                    className="w-4 h-4 text-[var(--status-confirmed-fg)] shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <span>{item}</span>
                </li>
              ))}
            </ul>

            <Link
              href={`/checkout/${service.id}?tier=${tierKey}`}
              className="w-full inline-flex items-center justify-center gap-1.5 h-[44px] rounded-full bg-[var(--accent)] text-[var(--on-accent)] text-[14.5px] font-medium hover:bg-[var(--accent-hover)] transition-hig focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            >
              <span>Continue (${tier.price})</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>

            <button
              type="button"
              onClick={handleAsk}
              disabled={messaging}
              className="w-full h-[38px] rounded-full border border-[var(--separator-strong)] text-[13.5px] font-medium text-[var(--label)] hover:bg-[var(--surface-2)] transition-hig cursor-pointer"
            >
              Message {service.sellerName.split(" ")[0]}
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
}
