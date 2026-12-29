"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  CheckCircle2,
  FileText,
  Handshake,
  Paperclip,
  PanelRight,
  Search,
  Send,
} from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Sheet } from "@/components/ui/Sheet";
import { SmartImage } from "@/components/ui/SmartImage";
import { countBlockingOpen, type Brief } from "@/lib/types";

export default function MessagesClient() {
  const searchParams = useSearchParams();
  const {
    threads,
    orders,
    briefs,
    sendThreadMessage,
    markThreadRead,
    acceptCustomOffer,
    showToast,
  } = useApp();

  const initialThreadId = searchParams.get("thread");
  const [activeId, setActiveId] = useState<string>(
    initialThreadId ?? threads[0]?.id ?? ""
  );
  const [search, setSearch] = useState("");
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [showRail, setShowRail] = useState(true);

  const [offerOpen, setOfferOpen] = useState(false);
  const [offerTitle, setOfferTitle] = useState("");
  const [offerPrice, setOfferPrice] = useState("450");
  const [offerDays, setOfferDays] = useState("4");

  const [briefPickerOpen, setBriefPickerOpen] = useState(false);

  const activeThread = useMemo(
    () => threads.find((t) => t.id === activeId) ?? threads[0],
    [threads, activeId]
  );

  useEffect(() => {
    if (activeThread && activeThread.unread) {
      void markThreadRead(activeThread.id);
    }
  }, [activeThread, markThreadRead]);

  const filteredThreads = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return threads;
    return threads.filter(
      (t) =>
        t.name.toLowerCase().includes(q) || t.preview.toLowerCase().includes(q)
    );
  }, [threads, search]);

  const linkedOrder = useMemo(
    () =>
      activeThread?.orderId
        ? orders.find((o) => o.id === activeThread.orderId)
        : undefined,
    [orders, activeThread]
  );

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeThread || !draft.trim()) return;
    setSending(true);
    try {
      const text = draft.trim();
      setDraft("");
      await sendThreadMessage(activeThread.id, { text });
    } finally {
      setSending(false);
    }
  };

  const handleAttachFile = async () => {
    if (!activeThread) return;
    await sendThreadMessage(activeThread.id, {
      text: "Shared updated project asset.",
      attachment: {
        name: `BriefReady_Spec_${Date.now().toString(36).slice(-4)}.pdf`,
        size: "2.1 MB",
      },
    });
    showToast("Attachment sent", "success");
  };

  const handleSendBrief = async (brief: Brief) => {
    if (!activeThread) return;
    await sendThreadMessage(activeThread.id, {
      text: `Attached brief: ${brief.title}`,
      linkedBrief: {
        id: brief.id,
        title: brief.title,
        openCount: countBlockingOpen(brief.items),
      },
    });
    setBriefPickerOpen(false);
    showToast("Brief attached", "success");
  };

  const handleCreateOffer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeThread) return;
    const price = Number(offerPrice);
    const days = Number(offerDays);
    if (!offerTitle.trim() || !Number.isFinite(price) || price <= 0) return;

    await sendThreadMessage(activeThread.id, {
      text: `Custom offer: ${offerTitle.trim()}`,
      offer: {
        title: offerTitle.trim(),
        price,
        deliveryDays: Number.isFinite(days) && days > 0 ? Math.round(days) : 4,
      },
    });
    setOfferOpen(false);
    setOfferTitle("");
    showToast("Offer sent", "success");
  };

  const handleAcceptOffer = async (messageId: string) => {
    if (!activeThread) return;
    const order = await acceptCustomOffer(activeThread.id, messageId);
    if (order) {
      showToast(`Created ${order.code}`, "success");
    }
  };

  return (
    <div className="max-w-[1280px] mx-auto w-full px-4 sm:px-6 py-6 flex-1 flex flex-col">
      <div className="flex items-center justify-between gap-3 mb-4">
        <h1 className="text-[28px] font-semibold tracking-[-0.025em] text-[var(--label)]">
          Messages
        </h1>
        <button
          type="button"
          onClick={() => setShowRail((v) => !v)}
          aria-label="Toggle order context"
          className="hidden lg:inline-flex items-center gap-1.5 h-[34px] px-3 rounded-full border border-[var(--separator-strong)] text-[13px] font-medium text-[var(--label-2)] hover:text-[var(--label)] cursor-pointer"
        >
          <PanelRight className="w-4 h-4" aria-hidden="true" />
          Details
        </button>
      </div>

      <div className="surface-card rounded-[20px] overflow-hidden grid lg:grid-cols-12 min-h-[580px]">
        {/* Left Threads List */}
        <aside className="lg:col-span-3 border-b lg:border-b-0 lg:border-r border-[var(--separator)] flex flex-col">
          <div className="p-3 border-b border-[var(--separator)]">
            <div className="relative">
              <Search
                className="w-3.5 h-3.5 text-[var(--label-3)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <Input
                type="search"
                aria-label="Search conversations"
                placeholder="Search…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-8 min-h-[36px] text-[13.5px]"
              />
            </div>
          </div>

          <ul className="divide-y divide-[var(--separator)] overflow-y-auto flex-1">
            {filteredThreads.map((t) => {
              const isSelected = activeThread?.id === t.id;
              return (
                <li key={t.id}>
                  <button
                    type="button"
                    onClick={() => setActiveId(t.id)}
                    className={`w-full px-3.5 py-3 flex items-center gap-3 text-left transition-hig cursor-pointer ${
                      isSelected
                        ? "bg-[var(--accent)]/10"
                        : "hover:bg-[var(--surface-2)]"
                    }`}
                  >
                    <SmartImage
                      src={t.avatar}
                      alt={t.name}
                      avatar
                      className="w-9 h-9 rounded-full object-cover shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[13.5px] font-semibold text-[var(--label)] truncate">
                          {t.name}
                        </span>
                        <span className="text-[11px] text-[var(--label-3)] shrink-0">
                          {t.lastTimestamp}
                        </span>
                      </div>
                      <p className="text-[12.5px] text-[var(--label-2)] truncate">
                        {t.preview}
                      </p>
                    </div>
                    {t.unread && (
                      <span
                        className="w-2 h-2 rounded-full bg-[var(--accent)] shrink-0"
                        aria-label="Unread"
                      />
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </aside>

        {/* Center Chat Pane */}
        <section
          className={`${
            showRail ? "lg:col-span-6" : "lg:col-span-9"
          } flex flex-col min-w-0`}
        >
          {activeThread ? (
            <>
              <div className="px-4 py-3 border-b border-[var(--separator)] flex items-center gap-3">
                <SmartImage
                  src={activeThread.avatar}
                  alt={activeThread.name}
                  avatar
                  className="w-8 h-8 rounded-full object-cover shrink-0"
                />
                <div className="min-w-0">
                  <p className="text-[14.5px] font-semibold text-[var(--label)] truncate">
                    {activeThread.name}
                  </p>
                  <p className="text-[12px] text-[var(--label-3)] truncate">
                    {activeThread.statusText}
                  </p>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[var(--surface-2)]/40">
                {activeThread.messages.map((msg) => {
                  const isMe = msg.sender === "me";
                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${
                        isMe ? "items-end" : "items-start"
                      }`}
                    >
                      <div
                        className={`max-w-[82%] rounded-[16px] px-3.5 py-2.5 text-[14px] leading-relaxed space-y-2 ${
                          isMe
                            ? "bg-[var(--accent)] text-white"
                            : "bg-[var(--surface)] border border-[var(--separator)] text-[var(--label)]"
                        }`}
                      >
                        <p>{msg.text}</p>

                        {msg.attachment && (
                          <div
                            className={`flex items-center gap-2 px-2.5 py-1.5 rounded-[10px] text-[12.5px] ${
                              isMe
                                ? "bg-white/15 text-white"
                                : "bg-[var(--surface-2)] text-[var(--label)]"
                            }`}
                          >
                            <Paperclip className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span className="truncate font-medium">
                              {msg.attachment.name}
                            </span>
                            <span className="opacity-75 shrink-0">
                              {msg.attachment.size}
                            </span>
                          </div>
                        )}

                        {msg.linkedBrief && (
                          <Link
                            href={`/workspace/${msg.linkedBrief.id}`}
                            className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-[10px] text-[12.5px] ${
                              isMe
                                ? "bg-white/15 text-white hover:bg-white/25"
                                : "bg-[var(--accent-soft)] text-[var(--accent)] hover:opacity-90"
                            }`}
                          >
                            <span className="inline-flex items-center gap-1.5 font-semibold truncate">
                              <FileText className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              {msg.linkedBrief.title}
                            </span>
                            <span className="shrink-0 opacity-80">
                              {msg.linkedBrief.openCount} open
                            </span>
                          </Link>
                        )}

                        {msg.offer && (
                          <div
                            className={`rounded-[12px] p-3 space-y-2 ${
                              isMe
                                ? "bg-white/15 text-white"
                                : "bg-[var(--surface-2)] border border-[var(--separator)] text-[var(--label)]"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold">
                                <Handshake className="w-3.5 h-3.5" aria-hidden="true" />
                                {msg.offer.title}
                              </span>
                              <span className="text-[14px] font-semibold tabular-nums">
                                ${msg.offer.price}
                              </span>
                            </div>
                            <div className="flex items-center justify-between gap-2 text-[12px]">
                              <span className="opacity-80">
                                {msg.offer.deliveryDays} days delivery
                              </span>
                              {msg.offer.accepted ? (
                                <span className="inline-flex items-center gap-1 font-semibold">
                                  <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                                  Accepted
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleAcceptOffer(msg.id)}
                                  className="px-2.5 py-1 rounded-full bg-white text-[var(--accent)] text-[12px] font-semibold hover:opacity-90 cursor-pointer"
                                >
                                  Accept Offer
                                </button>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                      <span className="text-[11px] text-[var(--label-3)] mt-1 px-1">
                        {msg.time}
                      </span>
                    </div>
                  );
                })}
              </div>

              {/* Composer */}
              <form
                onSubmit={handleSend}
                className="p-3 border-t border-[var(--separator)] bg-[var(--surface)] space-y-2"
              >
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleAttachFile}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--separator)] text-[12px] font-medium text-[var(--label-2)] hover:text-[var(--label)] cursor-pointer"
                  >
                    <Paperclip className="w-3 h-3" aria-hidden="true" />
                    File
                  </button>
                  <button
                    type="button"
                    onClick={() => setBriefPickerOpen(true)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--separator)] text-[12px] font-medium text-[var(--label-2)] hover:text-[var(--label)] cursor-pointer"
                  >
                    <FileText className="w-3 h-3" aria-hidden="true" />
                    Attach Brief
                  </button>
                  <button
                    type="button"
                    onClick={() => setOfferOpen(true)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--separator)] text-[12px] font-medium text-[var(--label-2)] hover:text-[var(--label)] cursor-pointer"
                  >
                    <Handshake className="w-3 h-3" aria-hidden="true" />
                    Custom Offer
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <Input
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    placeholder="Write a message…"
                    aria-label="Message"
                    className="min-h-[40px]"
                  />
                  <Button
                    type="submit"
                    size="sm"
                    variant="primary"
                    disabled={sending || !draft.trim()}
                  >
                    <Send className="w-3.5 h-3.5" aria-hidden="true" />
                    Send
                  </Button>
                </div>
              </form>
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center text-[var(--label-3)] text-[14px]">
              Select a conversation
            </div>
          )}
        </section>

        {/* Right Order Context Rail */}
        {showRail && (
          <aside className="hidden lg:flex lg:col-span-3 border-l border-[var(--separator)] p-4 flex-col gap-4">
            <h2 className="text-[12px] font-semibold uppercase tracking-[0.06em] text-[var(--label-3)]">
              Order Context
            </h2>
            {linkedOrder ? (
              <div className="space-y-3">
                <SmartImage
                  src={linkedOrder.image}
                  alt={linkedOrder.title}
                  className="w-full aspect-[16/10] rounded-[12px] object-cover"
                />
                <div className="space-y-1">
                  <p className="text-[12px] font-mono text-[var(--label-3)]">
                    {linkedOrder.code}
                  </p>
                  <p className="text-[14.5px] font-semibold text-[var(--label)] leading-snug">
                    {linkedOrder.title}
                  </p>
                  <p className="text-[13px] text-[var(--label-2)]">
                    {linkedOrder.statusLabel} · {linkedOrder.dueLabel}
                  </p>
                  <p className="text-[14px] font-semibold text-[var(--label)] tabular-nums">
                    ${linkedOrder.price}
                  </p>
                </div>
                <div className="flex flex-col gap-2 pt-2 border-t border-[var(--separator)]">
                  <Link
                    href="/orders"
                    className="w-full inline-flex items-center justify-center h-[36px] rounded-full bg-[var(--accent)] text-white text-[13px] font-medium hover:bg-[var(--accent-hover)] transition-hig"
                  >
                    Open Order
                  </Link>
                  {linkedOrder.briefId && (
                    <Link
                      href={`/workspace/${linkedOrder.briefId}`}
                      className="w-full inline-flex items-center justify-center h-[36px] rounded-full border border-[var(--separator-strong)] text-[13px] font-medium text-[var(--label)] hover:bg-[var(--surface-2)] transition-hig"
                    >
                      View Brief
                    </Link>
                  )}
                </div>
              </div>
            ) : (
              <p className="text-[13px] text-[var(--label-3)]">
                No linked order
              </p>
            )}
          </aside>
        )}
      </div>

      {/* Attach Brief Picker */}
      <Sheet
        open={briefPickerOpen}
        onClose={() => setBriefPickerOpen(false)}
        title="Attach Brief"
      >
        <ul className="divide-y divide-[var(--separator)]">
          {briefs.map((b) => (
            <li key={b.id}>
              <button
                type="button"
                onClick={() => handleSendBrief(b)}
                className="w-full py-3 flex items-center justify-between gap-3 text-left hover:text-[var(--accent)] cursor-pointer"
              >
                <span className="text-[14.5px] font-medium truncate">
                  {b.title}
                </span>
                <span className="text-[12px] text-[var(--label-3)] shrink-0 tabular-nums">
                  {countBlockingOpen(b.items)} open
                </span>
              </button>
            </li>
          ))}
        </ul>
      </Sheet>

      {/* Custom Offer Modal */}
      <Sheet
        open={offerOpen}
        onClose={() => setOfferOpen(false)}
        title="Custom Offer"
      >
        <form onSubmit={handleCreateOffer} className="space-y-4">
          <Input
            aria-label="Deliverable title"
            placeholder="Deliverable title"
            value={offerTitle}
            onChange={(e) => setOfferTitle(e.target.value)}
            required
          />
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[12.5px] font-medium text-[var(--label-2)] mb-1">
                Price ($)
              </label>
              <Input
                type="number"
                min={1}
                value={offerPrice}
                onChange={(e) => setOfferPrice(e.target.value)}
                required
              />
            </div>
            <div>
              <label className="block text-[12.5px] font-medium text-[var(--label-2)] mb-1">
                Days
              </label>
              <Input
                type="number"
                min={1}
                value={offerDays}
                onChange={(e) => setOfferDays(e.target.value)}
                required
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-1">
            <Button variant="secondary" onClick={() => setOfferOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              Send Offer
            </Button>
          </div>
        </form>
      </Sheet>
    </div>
  );
}
