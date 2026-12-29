"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Briefcase,
  Compass,
  FileText,
  MessageSquare,
  Plus,
  Search,
  Settings,
  X,
} from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { countBlockingOpen } from "@/lib/types";

interface PaletteItem {
  id: string;
  group: string;
  label: string;
  meta: string;
  href: string;
  icon: "brief" | "service" | "order" | "thread" | "action";
}

export function CommandPalette() {
  const router = useRouter();
  const { commandOpen, setCommandOpen, briefs, services, orders, threads, role } =
    useApp();
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!commandOpen) return;
    const frame = window.requestAnimationFrame(() => {
      setQuery("");
      setActiveIndex(0);
      inputRef.current?.focus();
    });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setCommandOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("keydown", onKey);
    };
  }, [commandOpen, setCommandOpen]);

  const items = useMemo<PaletteItem[]>(() => {
    const q = query.trim().toLowerCase();
    const list: PaletteItem[] = [];

    const actions: PaletteItem[] = [
      {
        id: "act-new",
        group: "Actions",
        label: role === "giver" ? "New Request" : "New Brief",
        meta: role === "giver" ? "/request/new" : "/dashboard",
        href: role === "giver" ? "/request/new" : "/dashboard?new=1",
        icon: "action",
      },
      {
        id: "act-explore",
        group: "Actions",
        label: "Find vetted talent",
        meta: "/explore",
        href: "/explore",
        icon: "action",
      },
      {
        id: "act-orders",
        group: "Actions",
        label: "Orders",
        meta: `${orders.length}`,
        href: "/orders",
        icon: "order",
      },
      {
        id: "act-messages",
        group: "Actions",
        label: "Messages",
        meta: `${threads.length}`,
        href: "/messages",
        icon: "thread",
      },
      {
        id: "act-settings",
        group: "Actions",
        label: "Settings",
        meta: "/settings",
        href: "/settings",
        icon: "action",
      },
    ];

    for (const a of actions) {
      if (!q || a.label.toLowerCase().includes(q)) list.push(a);
    }

    for (const b of briefs) {
      if (
        !q ||
        b.title.toLowerCase().includes(q) ||
        b.category.toLowerCase().includes(q)
      ) {
        const open = countBlockingOpen(b.items);
        list.push({
          id: `b-${b.id}`,
          group: "Briefs",
          label: b.title,
          meta: `${b.category} · ${open} open`,
          href: `/workspace/${b.id}`,
          icon: "brief",
        });
      }
    }

    for (const s of services) {
      if (
        !q ||
        s.title.toLowerCase().includes(q) ||
        s.sellerName.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q)
      ) {
        list.push({
          id: `s-${s.id}`,
          group: "Talent",
          label: s.title,
          meta: `${s.sellerName} · $${s.startingPrice}`,
          href: `/service/${s.id}`,
          icon: "service",
        });
      }
    }

    for (const o of orders) {
      if (
        !q ||
        o.title.toLowerCase().includes(q) ||
        o.code.toLowerCase().includes(q) ||
        o.sellerName.toLowerCase().includes(q)
      ) {
        list.push({
          id: `o-${o.id}`,
          group: "Orders",
          label: o.title,
          meta: `${o.code} · ${o.statusLabel}`,
          href: "/orders",
          icon: "order",
        });
      }
    }

    for (const t of threads) {
      if (!q || t.name.toLowerCase().includes(q) || t.preview.toLowerCase().includes(q)) {
        list.push({
          id: `t-${t.id}`,
          group: "Messages",
          label: t.name,
          meta: t.lastTimestamp,
          href: `/messages?thread=${encodeURIComponent(t.id)}`,
          icon: "thread",
        });
      }
    }

    return list.slice(0, 14);
  }, [query, briefs, services, orders, threads, role]);

  if (!commandOpen) return null;

  const selectItem = (item: PaletteItem) => {
    setCommandOpen(false);
    router.push(item.href);
  };

  const renderIcon = (icon: PaletteItem["icon"], id: string) => {
    if (id === "act-explore") return <Compass className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />;
    if (id === "act-settings") return <Settings className="w-4 h-4 text-[var(--label-2)]" aria-hidden="true" />;
    switch (icon) {
      case "brief":
        return <FileText className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />;
      case "service":
        return <Compass className="w-4 h-4 text-[var(--label-2)]" aria-hidden="true" />;
      case "order":
        return <Briefcase className="w-4 h-4 text-[var(--label-2)]" aria-hidden="true" />;
      case "thread":
        return <MessageSquare className="w-4 h-4 text-[var(--label-2)]" aria-hidden="true" />;
      default:
        return <Plus className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />;
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] px-4"
      role="dialog"
      aria-modal="true"
      aria-label="Search"
    >
      <div
        className="fixed inset-0 bg-black/40 backdrop-blur-[4px]"
        onClick={() => setCommandOpen(false)}
        aria-hidden="true"
      />
      <div className="relative z-10 w-full max-w-[560px] sheet-surface rounded-[20px] overflow-hidden">
        <div className="flex items-center gap-2.5 px-4 h-[52px] border-b border-[var(--separator)]">
          <Search className="w-4 h-4 text-[var(--label-3)] shrink-0" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setActiveIndex((prev) => Math.min(prev + 1, items.length - 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setActiveIndex((prev) => Math.max(prev - 1, 0));
              } else if (e.key === "Enter" && items[activeIndex]) {
                e.preventDefault();
                selectItem(items[activeIndex]);
              }
            }}
            placeholder="Search briefs, talent, orders, messages…"
            className="flex-1 bg-transparent text-[15px] text-[var(--label)] placeholder:text-[var(--label-3)] focus:outline-none"
          />
          <button
            type="button"
            onClick={() => setCommandOpen(false)}
            aria-label="Close search"
            className="p-1.5 rounded-lg text-[var(--label-3)] hover:text-[var(--label)] hover:bg-[var(--separator)] cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="max-h-[360px] overflow-y-auto p-2">
          {items.length === 0 ? (
            <p className="py-10 text-center text-[13.5px] text-[var(--label-3)]">
              No results
            </p>
          ) : (
            items.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                onMouseEnter={() => setActiveIndex(idx)}
                onClick={() => selectItem(item)}
                className={`w-full px-3 py-2.5 rounded-[11px] flex items-center justify-between gap-3 text-left transition-hig cursor-pointer ${
                  idx === activeIndex
                    ? "bg-[var(--accent)]/10 text-[var(--label)]"
                    : "hover:bg-[var(--separator)] text-[var(--label)]"
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {renderIcon(item.icon, item.id)}
                  <span className="text-[13.5px] font-medium truncate">
                    {item.label}
                  </span>
                </div>
                <span className="text-[12px] text-[var(--label-3)] shrink-0 tabular-nums">
                  {item.meta}
                </span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
