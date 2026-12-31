"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Bookmark,
  Box,
  Code2,
  Film,
  Layers,
  Palette,
  PenTool,
  Search,
  Star,
} from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { SmartImage } from "@/components/ui/SmartImage";
import { MARKETPLACE_CATEGORIES, type MarketplaceCategory } from "@/lib/types";

const CATEGORY_ICONS: Record<MarketplaceCategory, React.ReactNode> = {
  "UI/UX & Design Systems": <Layers className="w-5 h-5" aria-hidden="true" />,
  "Web Development": <Code2 className="w-5 h-5" aria-hidden="true" />,
  "Brand Strategy": <Palette className="w-5 h-5" aria-hidden="true" />,
  Copywriting: <PenTool className="w-5 h-5" aria-hidden="true" />,
  "3D & Industrial": <Box className="w-5 h-5" aria-hidden="true" />,
  "Video & Motion": <Film className="w-5 h-5" aria-hidden="true" />,
};

const QUICK_CHIPS = [
  "Figma System",
  "Next.js",
  "Stripe",
  "Brand Book",
  "Launch Film",
  "3D Render",
];

export default function ExplorePage() {
  const router = useRouter();
  const { services, bookmarks, toggleBookmark } = useApp();
  const [query, setQuery] = useState("");

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = query.trim();
    router.push(cleaned ? `/search?q=${encodeURIComponent(cleaned)}` : "/search");
  };

  const featured = services.slice(0, 4);

  return (
    <div className="max-w-[1200px] mx-auto w-full px-4 sm:px-6 py-10 sm:py-14 space-y-12">
      {/* Plain Hero + Search */}
      <section className="text-center space-y-5 max-w-[680px] mx-auto">
        <div className="space-y-1.5">
          <h1 className="text-[34px] sm:text-[44px] font-semibold tracking-[-0.03em] text-[var(--label)] leading-[1.08]">
            Find vetted talent
          </h1>
          <p className="text-[13.5px] text-[var(--label-3)] tabular-nums">
            {services.length} specialists
          </p>
        </div>

        <form
          onSubmit={handleSearch}
          className="relative flex items-center max-w-[560px] mx-auto"
        >
          <Search
            className="w-4 h-4 text-[var(--label-3)] absolute left-4 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search skills, roles, or deliverables…"
            aria-label="Search talent"
            className="w-full h-[48px] pl-11 pr-24 rounded-full bg-[var(--surface)] border border-[var(--separator-strong)] text-[15px] text-[var(--label)] placeholder:text-[var(--label-3)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
          />
          <button
            type="submit"
            className="absolute right-1.5 h-[36px] px-4 rounded-full bg-[var(--accent)] text-[var(--on-accent)] text-[13.5px] font-medium hover:bg-[var(--accent-hover)] transition-hig cursor-pointer"
          >
            Search
          </button>
        </form>

        <div className="flex flex-wrap items-center justify-center gap-2">
          {QUICK_CHIPS.map((chip) => (
            <Link
              key={chip}
              href={`/search?q=${encodeURIComponent(chip)}`}
              className="px-3 py-1 rounded-full text-[12.5px] font-medium bg-[var(--surface)] border border-[var(--separator)] text-[var(--label-2)] hover:text-[var(--label)] hover:border-[var(--separator-strong)] transition-hig"
            >
              {chip}
            </Link>
          ))}
        </div>
      </section>

      {/* Categories */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-[20px] font-semibold tracking-[-0.02em] text-[var(--label)]">
            Categories
          </h2>
          <Link
            href="/search"
            className="inline-flex items-center gap-1 text-[13.5px] font-medium text-[var(--accent)] hover:underline"
          >
            View all
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </Link>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 gap-3.5">
          {MARKETPLACE_CATEGORIES.map((category) => {
            const count = services.filter((s) => s.category === category).length;
            return (
              <Link
                key={category}
                href={`/search?category=${encodeURIComponent(category)}`}
                className="surface-card rounded-[16px] p-5 flex items-center justify-between gap-3 hover:border-[var(--accent)]/50 transition-hig focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-10 h-10 rounded-[11px] bg-[var(--accent-soft)] text-[var(--accent)] inline-flex items-center justify-center shrink-0">
                    {CATEGORY_ICONS[category]}
                  </span>
                  <div className="min-w-0">
                    <p className="text-[14.5px] font-semibold text-[var(--label)] truncate">
                      {category}
                    </p>
                    <p className="text-[12px] text-[var(--label-3)] tabular-nums">
                      {count} {count === 1 ? "service" : "services"}
                    </p>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Featured Specialists */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-[20px] font-semibold tracking-[-0.02em] text-[var(--label)]">
            Featured specialists
          </h2>
          <Link
            href="/search?sort=rating"
            className="inline-flex items-center gap-1 text-[13.5px] font-medium text-[var(--accent)] hover:underline"
          >
            Top rated
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </Link>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {featured.map((service) => {
            const saved = bookmarks.includes(service.id);
            return (
              <article
                key={service.id}
                className="surface-card rounded-[18px] overflow-hidden flex flex-col group"
              >
                <div className="relative aspect-[16/10] bg-[var(--surface-2)] overflow-hidden">
                  <Link href={`/service/${service.id}`} className="block h-full w-full">
                    <SmartImage
                      src={service.image}
                      alt={service.title}
                      className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-200"
                    />
                  </Link>
                  <button
                    type="button"
                    aria-label={saved ? "Remove bookmark" : "Save service"}
                    onClick={() => toggleBookmark(service.id)}
                    className="absolute top-2.5 right-2.5 w-8 h-8 rounded-full bg-black/45 backdrop-blur-md text-white inline-flex items-center justify-center hover:bg-black/65 transition-hig cursor-pointer"
                  >
                    <Bookmark
                      className={`w-4 h-4 ${saved ? "fill-white" : ""}`}
                      aria-hidden="true"
                    />
                  </button>
                </div>

                <div className="p-4 flex-1 flex flex-col gap-2.5">
                  <div className="flex items-center gap-2">
                    <SmartImage
                      src={service.sellerAvatar}
                      alt={service.sellerName}
                      avatar
                      className="w-6 h-6 rounded-full object-cover shrink-0"
                    />
                    <span className="text-[12.5px] font-medium text-[var(--label-2)] truncate">
                      {service.sellerName}
                    </span>
                    <span className="ml-auto inline-flex items-center gap-1 text-[12px] font-semibold text-[var(--label)] tabular-nums shrink-0">
                      <Star
                        className="w-3 h-3 fill-[var(--status-unclear-fg)] text-[var(--status-unclear-fg)]"
                        aria-hidden="true"
                      />
                      {service.rating.toFixed(1)}
                    </span>
                  </div>

                  <Link
                    href={`/service/${service.id}`}
                    className="text-[14.5px] font-semibold text-[var(--label)] leading-snug line-clamp-2 hover:text-[var(--accent)] transition-hig"
                  >
                    {service.title}
                  </Link>

                  <div className="mt-auto pt-2 border-t border-[var(--separator)] flex items-center justify-between text-[13px]">
                    <span className="text-[var(--label-3)] tabular-nums">
                      {service.deliveryDays}d delivery
                    </span>
                    <span className="font-semibold text-[var(--label)] tabular-nums">
                      From ${service.startingPrice}
                    </span>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}
