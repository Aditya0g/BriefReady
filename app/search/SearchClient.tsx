"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Bookmark, Search, Star, X } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { SmartImage } from "@/components/ui/SmartImage";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { MARKETPLACE_CATEGORIES } from "@/lib/types";

type SortKey = "recommended" | "rating" | "price_asc" | "price_desc" | "delivery";

export default function SearchClient() {
  const searchParams = useSearchParams();
  const { services, bookmarks, toggleBookmark } = useApp();

  const [query, setQuery] = useState(searchParams.get("q") ?? "");
  const [category, setCategory] = useState(searchParams.get("category") ?? "All");
  const [maxPrice, setMaxPrice] = useState<string>("all");
  const [maxDays, setMaxDays] = useState<string>("all");
  const [topRated, setTopRated] = useState(false);
  const [savedOnly, setSavedOnly] = useState(false);
  const [sort, setSort] = useState<SortKey>(
    (searchParams.get("sort") as SortKey) || "recommended"
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = [...services];

    if (category !== "All") {
      list = list.filter((s) => s.category === category);
    }
    if (q) {
      list = list.filter(
        (s) =>
          s.title.toLowerCase().includes(q) ||
          s.category.toLowerCase().includes(q) ||
          s.sellerName.toLowerCase().includes(q) ||
          s.tags.some((t) => t.toLowerCase().includes(q))
      );
    }
    if (maxPrice !== "all") {
      const cap = Number(maxPrice);
      list = list.filter((s) => s.startingPrice <= cap);
    }
    if (maxDays !== "all") {
      const cap = Number(maxDays);
      list = list.filter((s) => s.deliveryDays <= cap);
    }
    if (topRated) {
      list = list.filter((s) => s.rating >= 4.9);
    }
    if (savedOnly) {
      list = list.filter((s) => bookmarks.includes(s.id));
    }

    if (sort === "rating") {
      list.sort((a, b) => b.rating - a.rating || b.reviewCount - a.reviewCount);
    } else if (sort === "price_asc") {
      list.sort((a, b) => a.startingPrice - b.startingPrice);
    } else if (sort === "price_desc") {
      list.sort((a, b) => b.startingPrice - a.startingPrice);
    } else if (sort === "delivery") {
      list.sort((a, b) => a.deliveryDays - b.deliveryDays);
    }

    return list;
  }, [services, query, category, maxPrice, maxDays, topRated, savedOnly, sort, bookmarks]);

  const hasFilters =
    query ||
    category !== "All" ||
    maxPrice !== "all" ||
    maxDays !== "all" ||
    topRated ||
    savedOnly;

  const clearFilters = () => {
    setQuery("");
    setCategory("All");
    setMaxPrice("all");
    setMaxDays("all");
    setTopRated(false);
    setSavedOnly(false);
  };

  return (
    <div className="max-w-[1200px] mx-auto w-full px-4 sm:px-6 py-8 sm:py-10 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h1 className="text-[30px] font-semibold tracking-[-0.025em] text-[var(--label)]">
            Talent
          </h1>
          <span className="px-2.5 py-0.5 rounded-full text-[12px] font-medium bg-[var(--surface)] border border-[var(--separator)] text-[var(--label-2)] tabular-nums">
            {filtered.length}
          </span>
        </div>

        <Select
          aria-label="Sort services"
          value={sort}
          onChange={(e) => setSort(e.target.value as SortKey)}
          className="!h-[38px] !rounded-[10px] !text-[13.5px] font-medium"
        >
          <option value="recommended">Recommended</option>
          <option value="rating">Highest rated</option>
          <option value="price_asc">Price: low to high</option>
          <option value="price_desc">Price: high to low</option>
          <option value="delivery">Fastest delivery</option>
        </Select>
      </div>

      {/* Filters bar */}
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="relative w-full sm:w-[240px]">
          <Search
            className="w-4 h-4 text-[var(--label-3)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <Input
            type="search"
            aria-label="Search services"
            placeholder="Search…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="pl-9 min-h-[38px] text-[14px]"
          />
        </div>

        <Select
          aria-label="Category filter"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="!h-[38px] !rounded-[10px] !text-[13.5px]"
        >
          <option value="All">All categories</option>
          {MARKETPLACE_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </Select>

        <Select
          aria-label="Budget cap"
          value={maxPrice}
          onChange={(e) => setMaxPrice(e.target.value)}
          className="!h-[38px] !rounded-[10px] !text-[13.5px]"
        >
          <option value="all">Any budget</option>
          <option value="400">Under $400</option>
          <option value="600">Under $600</option>
          <option value="900">Under $900</option>
        </Select>

        <Select
          aria-label="Delivery time"
          value={maxDays}
          onChange={(e) => setMaxDays(e.target.value)}
          className="!h-[38px] !rounded-[10px] !text-[13.5px]"
        >
          <option value="all">Any timeline</option>
          <option value="3">≤ 3 days</option>
          <option value="5">≤ 5 days</option>
        </Select>

        <button
          type="button"
          onClick={() => setTopRated((v) => !v)}
          className={`h-[38px] px-3 rounded-[10px] text-[13.5px] font-medium border transition-hig cursor-pointer ${
            topRated
              ? "bg-[var(--accent)] text-[var(--on-accent)] border-[var(--accent)]"
              : "bg-[var(--surface)] border-[var(--separator-strong)] text-[var(--label-2)] hover:text-[var(--label)]"
          }`}
        >
          4.9+ ★
        </button>

        <button
          type="button"
          onClick={() => setSavedOnly((v) => !v)}
          className={`h-[38px] px-3 rounded-[10px] text-[13.5px] font-medium border transition-hig cursor-pointer inline-flex items-center gap-1.5 ${
            savedOnly
              ? "bg-[var(--accent)] text-[var(--on-accent)] border-[var(--accent)]"
              : "bg-[var(--surface)] border-[var(--separator-strong)] text-[var(--label-2)] hover:text-[var(--label)]"
          }`}
        >
          <Bookmark className="w-3.5 h-3.5" aria-hidden="true" />
          Saved
        </button>

        {hasFilters && (
          <button
            type="button"
            onClick={clearFilters}
            className="h-[38px] px-2.5 text-[13px] font-medium text-[var(--accent)] hover:underline inline-flex items-center gap-1 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
            Clear
          </button>
        )}
      </div>

      {/* Results grid */}
      {filtered.length === 0 ? (
        <div className="surface-card rounded-[18px] p-12 text-center">
          <p className="text-[15px] font-semibold text-[var(--label)]">
            No matching services
          </p>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((service) => {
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
                      {service.rating.toFixed(1)} ({service.reviewCount})
                    </span>
                  </div>

                  <Link
                    href={`/service/${service.id}`}
                    className="text-[15px] font-semibold text-[var(--label)] leading-snug line-clamp-2 hover:text-[var(--accent)] transition-hig"
                  >
                    {service.title}
                  </Link>

                  <div className="flex flex-wrap gap-1.5">
                    {service.tags.slice(0, 3).map((tag) => (
                      <span
                        key={tag}
                        className="px-2 py-0.5 rounded-full bg-[var(--separator)] text-[var(--label-2)] text-[11px] font-medium"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>

                  <div className="mt-auto pt-2.5 border-t border-[var(--separator)] flex items-center justify-between text-[13px]">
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
      )}
    </div>
  );
}
