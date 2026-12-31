"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  ArrowLeftRight,
  CheckCircle2,
  FileText,
  Handshake,
  HelpCircle,
  MessageSquarePlus,
  Paperclip,
  PanelRight,
  RotateCcw,
  Search,
  Send,
  Share2,
  X,
} from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { Button } from "@/components/ui/Button";
import { Input, Textarea } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Sheet } from "@/components/ui/Sheet";
import { SmartImage } from "@/components/ui/SmartImage";
import { ShareSheet } from "@/components/workspace/ShareSheet";
import { SubmitDeliverySheet } from "@/components/workspace/SubmitDeliverySheet";
import { ASSETS } from "@/lib/assets";
import {
  countBlockingOpen,
  type Brief,
  type ChatAttachment,
  type ConversationThread,
  type ServiceItem,
} from "@/lib/types";

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

const AUTO_REPLY_KEY = "briefready.autoreply.v1";

export default function MessagesClient() {
  const searchParams = useSearchParams();
  const {
    session,
    role,
    setRole,
    threads,
    orders,
    briefs,
    services,
    syncBrief,
    sendThreadMessage,
    markThreadRead,
    respondToOffer,
    triggerSpecialistReply,
    openSellerChat,
    openBriefChat,
    updateOrderStatus,
    showToast,
  } = useApp();

  const [autoReply, setAutoReply] = useState(true);
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(AUTO_REPLY_KEY);
      if (saved === "0") {
        const frame = window.requestAnimationFrame(() => setAutoReply(false));
        return () => window.cancelAnimationFrame(frame);
      }
    } catch {
      // ignore
    }
  }, []);

  const toggleAutoReply = () => {
    setAutoReply((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(AUTO_REPLY_KEY, next ? "1" : "0");
      } catch {
        // ignore
      }
      showToast(next ? "Auto-Reply On" : "Auto-Reply Off", "info");
      return next;
    });
  };

  const queryThreadId = searchParams.get("thread");
  const [activeId, setActiveId] = useState<string>(
    queryThreadId ?? threads[0]?.id ?? ""
  );
  const lastQueryRef = useRef<string | null>(queryThreadId);
  const [mobileView, setMobileView] = useState<"list" | "chat">(
    queryThreadId ? "chat" : "list"
  );

  const [search, setSearch] = useState("");
  const [draft, setDraft] = useState("");
  const [stagedAttachment, setStagedAttachment] = useState<ChatAttachment | null>(
    null
  );
  const [sending, setSending] = useState(false);
  const [typingThreadId, setTypingThreadId] = useState<string | null>(null);
  const [showRail, setShowRail] = useState(true);

  const [newChatOpen, setNewChatOpen] = useState(false);
  const [directName, setDirectName] = useState("");
  const [directBriefId, setDirectBriefId] = useState("");
  const [offerOpen, setOfferOpen] = useState(false);
  const [offerTitle, setOfferTitle] = useState("");
  const [offerPrice, setOfferPrice] = useState("450");
  const [offerDays, setOfferDays] = useState("4");
  const [offerNote, setOfferNote] = useState("");
  const [shareProposalBrief, setShareProposalBrief] = useState<Brief | null>(null);
  const [briefPickerOpen, setBriefPickerOpen] = useState(false);
  const [submitOpen, setSubmitOpen] = useState(false);
  const [revModalOrderId, setRevModalOrderId] = useState<string | null>(null);
  const [revNote, setRevNote] = useState("");

  const fileInputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Sync URL ?thread= parameter cleanly without synchronous setState in effect
  useEffect(() => {
    if (queryThreadId && queryThreadId !== lastQueryRef.current) {
      lastQueryRef.current = queryThreadId;
      const frame = window.requestAnimationFrame(() => {
        setActiveId(queryThreadId);
        setMobileView("chat");
      });
      return () => window.cancelAnimationFrame(frame);
    }
  }, [queryThreadId]);

  const filteredThreads = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = q
      ? threads.filter((t) => {
          const tBrief = t.briefId
            ? briefs.find((b) => b.id === t.briefId)
            : undefined;
          return (
            t.name.toLowerCase().includes(q) ||
            (t.clientName ?? "").toLowerCase().includes(q) ||
            (tBrief?.title ?? "").toLowerCase().includes(q) ||
            t.preview.toLowerCase().includes(q)
          );
        })
      : [...threads];

    // Put direct client/project brief chats above demo marketplace threads
    if (role === "doer") {
      list.sort((a, b) => {
        const aDirect = a.isSpecialist === false ? 0 : 1;
        const bDirect = b.isSpecialist === false ? 0 : 1;
        return aDirect - bDirect;
      });
    }
    return list;
  }, [threads, briefs, search, role]);

  const activeThread = useMemo(
    () =>
      threads.find((t) => t.id === activeId) ??
      filteredThreads[0] ??
      threads[0],
    [threads, filteredThreads, activeId]
  );

  // Mark active thread read for the current role
  useEffect(() => {
    if (!activeThread || !activeThread.unread) return;
    if (
      !activeThread.unreadBy ||
      activeThread.unreadBy === role ||
      activeThread.unreadBy === "both"
    ) {
      void markThreadRead(activeThread.id, role);
    }
  }, [activeThread, role, markThreadRead]);

  // Auto-scroll to latest message / typing indicator
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [activeThread?.id, activeThread?.messages.length, typingThreadId]);

  const linkedOrder = useMemo(() => {
    if (!activeThread) return undefined;
    return (
      (activeThread.orderId
        ? orders.find((o) => o.id === activeThread.orderId)
        : undefined) ??
      (activeThread.briefId
        ? orders.find((o) => o.briefId === activeThread.briefId)
        : undefined)
    );
  }, [orders, activeThread]);

  const linkedBrief = useMemo(() => {
    if (!activeThread) return undefined;
    const bid = activeThread.briefId ?? linkedOrder?.briefId;
    return bid ? briefs.find((b) => b.id === bid) : undefined;
  }, [briefs, activeThread, linkedOrder]);

  const specialists = useMemo(() => {
    const seen = new Set<string>();
    const list: ServiceItem[] = [];
    for (const s of services) {
      if (!seen.has(s.sellerName)) {
        seen.add(s.sellerName);
        list.push(s);
      }
    }
    return list;
  }, [services]);

  const getThreadDisplay = (t: ConversationThread) => {
    const tOrder = t.orderId ? orders.find((o) => o.id === t.orderId) : undefined;
    const tBrief = t.briefId ? briefs.find((b) => b.id === t.briefId) : undefined;
    if (role === "doer") {
      const label = t.clientName || tBrief?.clientName || "Client";
      const suffix = tBrief?.title || tOrder?.code;
      return {
        title: suffix ? `${label} · ${suffix}` : label,
        subtitle:
          t.isSpecialist === false
            ? `Direct Client · ${
                tOrder?.statusLabel ||
                (tBrief ? `${countBlockingOpen(tBrief.items)} open` : "Project Brief")
              }`
            : `As ${t.name}`,
        avatar: t.clientAvatar || ASSETS.avatarClient,
      };
    }
    if (t.isSpecialist === false) {
      const label = t.name || tBrief?.doerName || "Task Doer";
      return {
        title: tBrief?.title ? `${label} · ${tBrief.title}` : label,
        subtitle: tOrder?.statusLabel || "Project Brief",
        avatar: t.avatar,
      };
    }
    return {
      title: t.name,
      subtitle: t.statusText,
      avatar: t.avatar,
    };
  };

  const isUnreadForRole = (t: ConversationThread) =>
    t.unread && (!t.unreadBy || t.unreadBy === role || t.unreadBy === "both");

  const scheduleAutoReply = (thread: ConversationThread) => {
    // Never generate fake AI auto-replies inside real human-to-human direct chats
    if (!autoReply || !thread.isSpecialist) return;
    const senderRole = role;
    setTypingThreadId(thread.id);
    window.setTimeout(() => {
      void triggerSpecialistReply(thread.id, senderRole).finally(() => {
        setTypingThreadId((cur) => (cur === thread.id ? null : cur));
      });
    }, 650);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const base: ChatAttachment = {
      name: file.name,
      size: formatFileSize(file.size),
      mimeType: file.type || undefined,
    };
    if (file.size <= 1_400_000) {
      const reader = new FileReader();
      reader.onload = () => {
        setStagedAttachment({
          ...base,
          url: typeof reader.result === "string" ? reader.result : undefined,
        });
      };
      reader.readAsDataURL(file);
    } else {
      setStagedAttachment(base);
      showToast("File metadata attached (over 1.4 MB)", "info");
    }
    e.target.value = "";
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeThread || (!draft.trim() && !stagedAttachment)) return;
    setSending(true);
    try {
      const text = draft.trim();
      const attachment = stagedAttachment ?? undefined;
      setDraft("");
      setStagedAttachment(null);
      const updated = await sendThreadMessage(activeThread.id, {
        text: text || undefined,
        attachment,
        senderRole: role,
      });
      if (updated) {
        scheduleAutoReply(updated);
      }
    } finally {
      setSending(false);
    }
  };

  const handleSendBrief = async (brief: Brief) => {
    if (!activeThread) return;
    const updated = await sendThreadMessage(activeThread.id, {
      text: `Attached brief: ${brief.title}`,
      senderRole: role,
      linkedBrief: {
        id: brief.id,
        title: brief.title,
        openCount: countBlockingOpen(brief.items),
      },
    });
    setBriefPickerOpen(false);
    showToast("Brief attached", "success");
    if (updated) {
      scheduleAutoReply(updated);
    }
  };

  const handleCreateOffer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeThread) return;
    const price = Number(offerPrice);
    const days = Number(offerDays);
    if (!offerTitle.trim() || !Number.isFinite(price) || price <= 0) return;

    const cleanNote = offerNote.trim() || undefined;
    const cleanDays = Number.isFinite(days) && days > 0 ? Math.round(days) : 4;
    await sendThreadMessage(activeThread.id, {
      text: `Custom offer: ${offerTitle.trim()}${cleanNote ? `\n\n${cleanNote}` : ""}`,
      senderRole: role,
      offer: {
        title: offerTitle.trim(),
        price: Math.round(price),
        deliveryDays: cleanDays,
        note: cleanNote,
        briefId: linkedBrief?.id,
      },
    });
    if (linkedBrief && role === "doer") {
      const nextBrief: Brief = {
        ...linkedBrief,
        doerName:
          linkedBrief.doerName ||
          (session && !session.isGuest ? session.name : "Task Doer"),
        proposal: {
          id: `prop-${Date.now().toString(36)}`,
          code: linkedOrder?.code ?? "#OFFER",
          title: offerTitle.trim(),
          price: Math.round(price),
          deliveryDays: cleanDays,
          note: cleanNote,
          doerName: session && !session.isGuest ? session.name : "Task Doer",
          clientName: linkedBrief.clientName || activeThread.clientName,
          milestones: linkedOrder?.milestones ?? [],
          status: "pending",
          createdAt: new Date().toISOString(),
        },
        updatedAt: new Date().toISOString(),
      };
      syncBrief(nextBrief);
    }
    setOfferOpen(false);
    setOfferTitle("");
    setOfferNote("");
    showToast("Offer sent", "success");
  };

  const handleOfferAction = async (
    messageId: string,
    action: "accept" | "decline"
  ) => {
    if (!activeThread) return;
    const res = await respondToOffer(activeThread.id, messageId, action);
    if (res) {
      showToast(
        action === "accept"
          ? res.order
            ? `Started ${res.order.code}`
            : "Offer accepted"
          : "Offer declined",
        action === "accept" ? "success" : "info"
      );
    }
  };

  const handleStartDirectChat = async (e: React.FormEvent) => {
    e.preventDefault();
    const personName = directName.trim();
    if (!personName) return;
    const targetBrief = directBriefId
      ? briefs.find((b) => b.id === directBriefId)
      : undefined;

    let thread: ConversationThread | null = null;
    if (targetBrief) {
      thread = await openBriefChat(targetBrief, undefined, personName);
    } else {
      thread = await openSellerChat({
        sellerName:
          role === "giver"
            ? personName
            : session && !session.isGuest
              ? session.name
              : "Task Doer",
        clientName:
          role === "doer"
            ? personName
            : session && !session.isGuest
              ? session.name
              : "Client",
        isSpecialist: false,
      });
    }
    if (thread) {
      setActiveId(thread.id);
      setMobileView("chat");
    }
    setDirectName("");
    setDirectBriefId("");
    setNewChatOpen(false);
  };

  const handleStartWithSpecialist = async (service: ServiceItem) => {
    const thread = await openSellerChat({
      sellerName: service.sellerName,
      sellerAvatar: service.sellerAvatar,
      serviceId: service.id,
      isSpecialist: true,
    });
    if (thread) {
      setActiveId(thread.id);
      setMobileView("chat");
    }
    setNewChatOpen(false);
  };

  const handleStartWithBrief = async (brief: Brief) => {
    const thread = await openBriefChat(brief);
    if (thread) {
      setActiveId(thread.id);
      setMobileView("chat");
    }
    setNewChatOpen(false);
  };

  const activeDisplay = activeThread ? getThreadDisplay(activeThread) : null;
  const milestoneTotal = linkedOrder?.milestones?.length ?? 0;
  const milestoneDone =
    linkedOrder?.milestones?.filter((m) => m.done).length ?? 0;

  return (
    <div className="max-w-[1280px] mx-auto w-full px-4 sm:px-6 py-5 flex-1 flex flex-col">
      <div className="flex items-center justify-between gap-3 mb-3.5">
        <div className="flex items-center gap-2.5">
          <h1 className="text-[28px] font-semibold tracking-[-0.025em] text-[var(--label)]">
            Messages
          </h1>
          {session?.isGuest ? (
            <button
              type="button"
              onClick={() => {
                const next = role === "giver" ? "doer" : "giver";
                setRole(next);
                showToast(`Viewing as ${next === "giver" ? "Task Giver" : "Task Doer"}`, "info");
              }}
              title="Switch guest role"
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--surface)] border border-[var(--separator)] text-[12px] font-medium text-[var(--label-2)] hover:text-[var(--label)] hover:border-[var(--separator-strong)] transition-hig cursor-pointer"
            >
              <ArrowLeftRight className="w-3 h-3 text-[var(--accent)]" aria-hidden="true" />
              <span>{role === "giver" ? "Task Giver" : "Task Doer"}</span>
            </button>
          ) : (
            <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-[var(--surface)] border border-[var(--separator)] text-[12px] font-medium text-[var(--label-2)]">
              {role === "giver" ? "Task Giver" : "Task Doer"}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="secondary"
            onClick={() => setNewChatOpen(true)}
          >
            <MessageSquarePlus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>New</span>
          </Button>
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
      </div>

      <div className="surface-card rounded-[20px] overflow-hidden grid lg:grid-cols-12 h-[calc(100vh-148px)] min-h-[540px] max-h-[780px]">
        {/* Left Threads List */}
        <aside
          className={`${
            mobileView === "list" ? "flex" : "hidden lg:flex"
          } lg:col-span-3 border-r border-[var(--separator)] flex-col min-h-0`}
        >
          <div className="p-3 border-b border-[var(--separator)] shrink-0">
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

          <ul className="divide-y divide-[var(--separator)] overflow-y-auto flex-1 min-h-0">
            {filteredThreads.length === 0 ? (
              <li className="px-4 py-8 text-center text-[13px] text-[var(--label-3)]">
                No conversations yet
              </li>
            ) : (
              filteredThreads.map((t) => {
              const isSelected = activeThread?.id === t.id;
              const disp = getThreadDisplay(t);
              const unread = isUnreadForRole(t);
              return (
                <li key={t.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveId(t.id);
                      setMobileView("chat");
                    }}
                    className={`w-full px-3.5 py-3 flex items-center gap-3 text-left transition-hig cursor-pointer ${
                      isSelected
                        ? "bg-[var(--accent)]/10"
                        : "hover:bg-[var(--surface-2)]"
                    }`}
                  >
                    <SmartImage
                      src={disp.avatar}
                      alt={disp.title}
                      avatar
                      className="w-9 h-9 rounded-full object-cover shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[13.5px] font-semibold text-[var(--label)] truncate">
                          {disp.title}
                        </span>
                        <span className="text-[11px] text-[var(--label-3)] shrink-0">
                          {t.lastTimestamp}
                        </span>
                      </div>
                      <p
                        className={`text-[12.5px] truncate ${
                          unread
                            ? "text-[var(--label)] font-medium"
                            : "text-[var(--label-2)]"
                        }`}
                      >
                        {t.preview}
                      </p>
                    </div>
                    {unread && (
                      <span
                        className="w-2 h-2 rounded-full bg-[var(--accent)] shrink-0"
                        aria-label="Unread"
                      />
                    )}
                  </button>
                </li>
              );
            })
            )}
          </ul>
        </aside>

        {/* Center Chat Pane */}
        <section
          className={`${
            mobileView === "chat" ? "flex" : "hidden lg:flex"
          } ${
            showRail ? "lg:col-span-6" : "lg:col-span-9"
          } flex-col min-w-0 min-h-0`}
        >
          {activeThread && activeDisplay ? (
            <>
              <div className="px-4 py-3 border-b border-[var(--separator)] flex items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setMobileView("list")}
                  aria-label="Back to conversations"
                  className="lg:hidden p-1.5 -ml-1 rounded-full text-[var(--label-2)] hover:bg-[var(--separator)] cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                </button>
                <SmartImage
                  src={activeDisplay.avatar}
                  alt={activeDisplay.title}
                  avatar
                  className="w-8 h-8 rounded-full object-cover shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-[14.5px] font-semibold text-[var(--label)] truncate">
                    {activeDisplay.title}
                  </p>
                  <p className="text-[12px] text-[var(--label-3)] truncate">
                    {activeDisplay.subtitle}
                  </p>
                </div>
                {activeThread.isSpecialist && (
                <button
                  type="button"
                  onClick={toggleAutoReply}
                  className={`px-2.5 py-1 rounded-full text-[11.5px] font-medium border transition-hig cursor-pointer shrink-0 ${
                    autoReply
                      ? "bg-[var(--accent-soft)] text-[var(--accent)] border-[var(--accent)]/25"
                      : "bg-[var(--surface)] text-[var(--label-3)] border-[var(--separator)]"
                  }`}
                >
                  Auto-Reply: {autoReply ? "On" : "Off"}
                </button>
                )}
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3 bg-[var(--surface-2)]/40">
                {activeThread.messages.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-[13.5px] text-[var(--label-3)]">
                    Start the conversation
                  </div>
                ) : (
                  activeThread.messages.map((msg) => {
                    const msgRole =
                      msg.senderRole ?? (msg.sender === "me" ? "giver" : "doer");
                    const isMe = msg.senderId
                      ? msg.senderId === session?.id
                      : msgRole === role;
                    const offerStatus =
                      msg.offer?.status ??
                      (msg.offer?.accepted ? "accepted" : "pending");
                    const isImageData = Boolean(
                      msg.attachment?.url &&
                        msg.attachment.url.startsWith("data:image/")
                    );

                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col ${
                          isMe ? "items-end" : "items-start"
                        }`}
                      >
                        <div
                          className={`max-w-[84%] rounded-[16px] px-3.5 py-2.5 text-[14px] leading-relaxed space-y-2 ${
                            isMe
                              ? "bg-[linear-gradient(180deg,var(--accent),var(--accent-2))] text-[var(--on-accent)]"
                              : "bg-[var(--surface)] border border-[var(--separator)] text-[var(--label)]"
                          }`}
                        >
                          <p className="whitespace-pre-wrap break-words">{msg.text}</p>

                          {msg.attachment && (
                            isImageData ? (
                              <a
                                href={msg.attachment.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="block rounded-[10px] overflow-hidden border border-black/10"
                              >
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={msg.attachment.url}
                                  alt={msg.attachment.name}
                                  className="max-h-[200px] w-auto object-cover"
                                />
                              </a>
                            ) : msg.attachment.url ? (
                              <a
                                href={msg.attachment.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                download={
                                  msg.attachment.url.startsWith("data:")
                                    ? msg.attachment.name
                                    : undefined
                                }
                                className={`flex items-center gap-2 px-2.5 py-1.5 rounded-[10px] text-[12.5px] hover:opacity-90 ${
                                  isMe
                                    ? "bg-black/10 text-[var(--on-accent)]"
                                    : "bg-[var(--surface-2)] text-[var(--accent)]"
                                }`}
                              >
                                <Paperclip className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                <span className="truncate font-medium underline underline-offset-2">
                                  {msg.attachment.name}
                                </span>
                                <span className="opacity-75 shrink-0">
                                  {msg.attachment.size}
                                </span>
                              </a>
                            ) : (
                              <div
                                className={`flex items-center gap-2 px-2.5 py-1.5 rounded-[10px] text-[12.5px] ${
                                  isMe
                                    ? "bg-black/10 text-[var(--on-accent)]"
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
                            )
                          )}

                          {msg.linkedBrief && (
                            <Link
                              href={`/workspace/${msg.linkedBrief.id}`}
                              className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-[10px] text-[12.5px] ${
                                isMe
                                  ? "bg-black/10 text-[var(--on-accent)] hover:bg-black/15"
                                  : "bg-[var(--accent-soft)] text-[var(--accent)] hover:opacity-90"
                              }`}
                            >
                              <span className="inline-flex items-center gap-1.5 font-semibold truncate">
                                <FileText className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                {msg.linkedBrief.title}
                              </span>
                              <span className="shrink-0 opacity-85">
                                Open
                              </span>
                            </Link>
                          )}

                          {msg.questionsCard && (
                            <div
                              className={`rounded-[12px] p-3 space-y-2 ${
                                isMe
                                  ? "bg-black/10 text-[var(--on-accent)]"
                                  : "bg-[var(--surface-2)] border border-[var(--separator)] text-[var(--label)]"
                              }`}
                            >
                              <div className="flex items-center gap-1.5 text-[12.5px] font-semibold">
                                <HelpCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                <span>
                                  {msg.questionsCard.openCount} questions ·{" "}
                                  {msg.questionsCard.briefTitle}
                                </span>
                              </div>
                              <ul className="text-[12.5px] opacity-90 space-y-0.5">
                                {msg.questionsCard.questions.slice(0, 5).map((q) => (
                                  <li key={q}>· {q}</li>
                                ))}
                              </ul>
                              <Link
                                href={`/workspace/${msg.questionsCard.briefId}?role=giver`}
                                className={`inline-flex items-center px-2.5 py-1 rounded-full text-[12px] font-semibold ${
                                  isMe
                                    ? "bg-[var(--on-accent)] text-[var(--accent)]"
                                    : "bg-[var(--accent)] text-[var(--on-accent)]"
                                }`}
                              >
                                Answer Questions
                              </Link>
                            </div>
                          )}

                          {msg.offer && (
                            <div
                              className={`rounded-[12px] p-3 space-y-2 ${
                                isMe
                                  ? "bg-black/10 text-[var(--on-accent)]"
                                  : "bg-[var(--surface-2)] border border-[var(--separator)] text-[var(--label)]"
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold">
                                  <Handshake className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                  {msg.offer.title}
                                </span>
                                <span className="text-[14px] font-semibold tabular-nums">
                                  ${msg.offer.price}
                                </span>
                              </div>
                              <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
                                <span className="opacity-80">
                                  {msg.offer.deliveryDays} days delivery
                                </span>
                                {offerStatus === "accepted" ? (
                                  <span className="inline-flex items-center gap-1 font-semibold">
                                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                                    Accepted
                                  </span>
                                ) : offerStatus === "declined" ? (
                                  <span className="opacity-75 font-medium">
                                    Declined
                                  </span>
                                ) : !isMe ? (
                                  <div className="flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void handleOfferAction(msg.id, "decline")
                                      }
                                      className="px-2.5 py-1 rounded-full border border-[var(--separator-strong)] text-[12px] font-medium text-[var(--label-2)] hover:text-[var(--label)] cursor-pointer"
                                    >
                                      Decline
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void handleOfferAction(msg.id, "accept")
                                      }
                                      className="px-2.5 py-1 rounded-full bg-[var(--accent)] text-[var(--on-accent)] text-[12px] font-semibold hover:opacity-90 cursor-pointer"
                                    >
                                      Accept &amp; Start
                                    </button>
                                  </div>
                                ) : isMe && role === "doer" && linkedBrief ? (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const shareable: Brief = {
                                        ...linkedBrief,
                                        doerName:
                                          linkedBrief.doerName ||
                                          (session && !session.isGuest
                                            ? session.name
                                            : "Task Doer"),
                                        proposal: {
                                          id: msg.offer!.id,
                                          orderId: msg.offer!.orderId,
                                          code: linkedOrder?.code ?? "#OFFER",
                                          title: msg.offer!.title,
                                          price: msg.offer!.price,
                                          deliveryDays: msg.offer!.deliveryDays,
                                          note: msg.offer!.note,
                                          doerName:
                                            session && !session.isGuest
                                              ? session.name
                                              : "Task Doer",
                                          clientName:
                                            linkedBrief.clientName ||
                                            activeThread.clientName,
                                          milestones: linkedOrder?.milestones ?? [],
                                          status: "pending",
                                          createdAt: new Date().toISOString(),
                                        },
                                      };
                                      setShareProposalBrief(shareable);
                                    }}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-black/10 text-[var(--on-accent)] text-[11.5px] font-semibold hover:bg-black/15 cursor-pointer"
                                  >
                                    <Share2 className="w-3 h-3" aria-hidden="true" />
                                    Share Offer Link
                                  </button>
                                ) : (
                                  <span className="opacity-80">
                                    Awaiting response
                                  </span>
                                )}
                              </div>
                            </div>
                          )}

                          {msg.delivery && (
                            <div
                              className={`rounded-[12px] p-3 space-y-2 ${
                                isMe
                                  ? "bg-black/10 text-[var(--on-accent)]"
                                  : "bg-[var(--surface-2)] border border-[var(--separator)] text-[var(--label)]"
                              }`}
                            >
                              <p className="text-[12px] font-semibold">
                                Delivery · {msg.delivery.orderCode}
                              </p>
                              <p className="text-[13px] opacity-95 whitespace-pre-wrap">
                                {msg.delivery.note}
                              </p>
                              {msg.delivery.attachments.length > 0 && (
                                <div className="flex flex-wrap gap-1.5">
                                  {msg.delivery.attachments.map((att, idx) =>
                                    att.url ? (
                                      <a
                                        key={`${att.name}-${idx}`}
                                        href={att.url}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        download={
                                          att.url.startsWith("data:")
                                            ? att.name
                                            : undefined
                                        }
                                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11.5px] font-medium ${
                                          isMe
                                            ? "bg-black/10 text-[var(--on-accent)]"
                                            : "bg-[var(--surface)] border border-[var(--separator)] text-[var(--accent)]"
                                        }`}
                                      >
                                        <Paperclip className="w-3 h-3" aria-hidden="true" />
                                        {att.name}
                                      </a>
                                    ) : (
                                      <span
                                        key={`${att.name}-${idx}`}
                                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-black/10 text-[11.5px]"
                                      >
                                        <Paperclip className="w-3 h-3" aria-hidden="true" />
                                        {att.name}
                                      </span>
                                    )
                                  )}
                                </div>
                              )}
                              {!isMe &&
                                role === "giver" &&
                                linkedOrder?.id === msg.delivery.orderId &&
                                linkedOrder.status === "review" && (
                                  <div className="flex items-center gap-1.5 pt-1">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setRevModalOrderId(msg.delivery!.orderId)
                                      }
                                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-[var(--separator-strong)] text-[12px] font-medium text-[var(--label-2)] cursor-pointer"
                                    >
                                      <RotateCcw className="w-3 h-3" aria-hidden="true" />
                                      Revision
                                    </button>
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        const ok = await updateOrderStatus(
                                          msg.delivery!.orderId,
                                          "approve"
                                        );
                                        if (ok) showToast("Delivery approved", "success");
                                      }}
                                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--accent)] text-[var(--on-accent)] text-[12px] font-semibold cursor-pointer"
                                    >
                                      <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                                      Approve
                                    </button>
                                  </div>
                                )}
                            </div>
                          )}
                        </div>
                        <span className="text-[11px] text-[var(--label-3)] mt-1 px-1">
                          {msg.senderName ? `${msg.senderName} · ` : ""}
                          {msg.time}
                        </span>
                      </div>
                    );
                  })
                )}

                {typingThreadId === activeThread.id && (
                  <div className="flex items-start">
                    <div className="px-3.5 py-2 rounded-[16px] bg-[var(--surface)] border border-[var(--separator)] text-[13px] text-[var(--label-2)]">
                      {activeDisplay.title} is typing…
                    </div>
                  </div>
                )}

                <div ref={messagesEndRef} className="h-3 shrink-0" />
              </div>

              {/* Composer */}
              <form
                onSubmit={handleSend}
                className="p-3 border-t border-[var(--separator)] bg-[var(--surface)] space-y-2 shrink-0"
              >
                {stagedAttachment && (
                  <div className="flex items-center gap-2 px-3 py-1.5 rounded-[10px] bg-[var(--surface-2)] border border-[var(--separator)] text-[12.5px] text-[var(--label)] w-fit max-w-full">
                    <Paperclip className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" aria-hidden="true" />
                    <span className="truncate font-medium">
                      {stagedAttachment.name}
                    </span>
                    <span className="text-[var(--label-3)] shrink-0">
                      {stagedAttachment.size}
                    </span>
                    <button
                      type="button"
                      onClick={() => setStagedAttachment(null)}
                      aria-label="Remove attachment"
                      className="text-[var(--label-3)] hover:text-[var(--status-review-fg)] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                )}

                <input
                  ref={fileInputRef}
                  type="file"
                  className="hidden"
                  onChange={handleFileChange}
                />

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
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
                    disabled={sending || (!draft.trim() && !stagedAttachment)}
                  >
                    <Send className="w-3.5 h-3.5" aria-hidden="true" />
                    Send
                  </Button>
                </div>
              </form>
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center gap-3 p-8 text-center">
              <p className="text-[15px] font-semibold text-[var(--label)]">
                No conversations yet
              </p>
              <Button
                size="sm"
                variant="primary"
                onClick={() => setNewChatOpen(true)}
              >
                <MessageSquarePlus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>New Message</span>
              </Button>
            </div>
          )}
        </section>

        {/* Right Context Rail */}
        {showRail && (
          <aside className="hidden lg:flex lg:col-span-3 border-l border-[var(--separator)] p-4 flex-col gap-5 overflow-y-auto min-h-0">
            <div className="space-y-3">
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
                      {milestoneTotal > 0 && (
                        <span className="font-normal text-[var(--label-3)]">
                          {" "}
                          · {milestoneDone}/{milestoneTotal} done
                        </span>
                      )}
                    </p>
                  </div>
                  <div className="flex flex-col gap-2 pt-2 border-t border-[var(--separator)]">
                    {role === "doer" && linkedOrder.status === "active" && (
                      <Button
                        size="sm"
                        variant="primary"
                        className="w-full"
                        onClick={() => setSubmitOpen(true)}
                      >
                        Submit Delivery
                      </Button>
                    )}
                    {role === "giver" && linkedOrder.status === "review" && (
                      <Button
                        size="sm"
                        variant="primary"
                        className="w-full"
                        onClick={async () => {
                          const ok = await updateOrderStatus(
                            linkedOrder.id,
                            "approve"
                          );
                          if (ok) showToast("Delivery approved", "success");
                        }}
                      >
                        Approve Delivery
                      </Button>
                    )}
                    {role === "giver" && linkedOrder.status === "proposed" && (
                      <Button
                        size="sm"
                        variant="primary"
                        className="w-full"
                        onClick={async () => {
                          const ok = await updateOrderStatus(
                            linkedOrder.id,
                            "accept_proposal"
                          );
                          if (ok) showToast("Proposal accepted", "success");
                        }}
                      >
                        Accept Proposal
                      </Button>
                    )}
                    <Link
                      href="/orders"
                      className="w-full inline-flex items-center justify-center h-[36px] rounded-full border border-[var(--separator-strong)] text-[13px] font-medium text-[var(--label)] hover:bg-[var(--surface-2)] transition-hig"
                    >
                      Open Order
                    </Link>
                  </div>
                </div>
              ) : (
                <p className="text-[13px] text-[var(--label-3)]">
                  No linked order
                </p>
              )}
            </div>

            {linkedBrief && (
              <div className="space-y-2.5 pt-4 border-t border-[var(--separator)]">
                <h2 className="text-[12px] font-semibold uppercase tracking-[0.06em] text-[var(--label-3)]">
                  Brief Context
                </h2>
                <p className="text-[14px] font-semibold text-[var(--label)] leading-snug">
                  {linkedBrief.title}
                </p>
                <p className="text-[12.5px] text-[var(--label-2)] tabular-nums">
                  {linkedBrief.category} · {countBlockingOpen(linkedBrief.items)} open
                </p>
                <Link
                  href={`/workspace/${linkedBrief.id}${linkedOrder ? "?tab=work" : ""}`}
                  className="w-full inline-flex items-center justify-center h-[36px] rounded-full border border-[var(--separator-strong)] text-[13px] font-medium text-[var(--label)] hover:bg-[var(--surface-2)] transition-hig"
                >
                  Open Workspace
                </Link>
              </div>
            )}
          </aside>
        )}
      </div>

      {/* New Message Sheet */}
      <Sheet
        open={newChatOpen}
        onClose={() => setNewChatOpen(false)}
        title="New Message"
      >
        <div className="space-y-5">
          <form onSubmit={handleStartDirectChat} className="space-y-3">
            <p className="text-[12px] font-semibold uppercase tracking-[0.06em] text-[var(--label-3)]">
              {role === "doer" ? "Direct Client Chat" : "Direct Doer Chat"}
            </p>
            <Input
              aria-label={role === "doer" ? "Client name" : "Doer name"}
              placeholder={
                role === "doer"
                  ? "Client name (e.g. Rahul)"
                  : "Collaborator name"
              }
              value={directName}
              onChange={(e) => setDirectName(e.target.value)}
              required
            />
            {briefs.length > 0 && (
              <Select
                aria-label="Link brief"
                wrapperClassName="w-full"
                value={directBriefId}
                onChange={(e) => setDirectBriefId(e.target.value)}
              >
                <option value="">No linked brief</option>
                {briefs.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.clientName ? `${b.clientName} · ${b.title}` : b.title}
                  </option>
                ))}
              </Select>
            )}
            <div className="flex justify-end">
              <Button
                type="submit"
                size="sm"
                variant="primary"
                disabled={!directName.trim()}
              >
                Start Chat
              </Button>
            </div>
          </form>

          <div className="space-y-2 pt-3 border-t border-[var(--separator)]">
            <p className="text-[12px] font-semibold uppercase tracking-[0.06em] text-[var(--label-3)]">
              {role === "doer" ? "Client Briefs" : "Your Briefs"}
            </p>
            <ul className="divide-y divide-[var(--separator)] max-h-[220px] overflow-y-auto">
              {briefs.map((b) => (
                <li key={b.id}>
                  <button
                    type="button"
                    onClick={() => void handleStartWithBrief(b)}
                    className="w-full py-2.5 flex items-center justify-between gap-3 text-left hover:text-[var(--accent)] cursor-pointer"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-[14px] font-medium truncate">
                        {b.title}
                      </p>
                      {b.clientName && (
                        <p className="text-[12px] text-[var(--label-3)] truncate">
                          Client: {b.clientName}
                        </p>
                      )}
                    </div>
                    <span className="text-[12px] text-[var(--label-3)] shrink-0 tabular-nums">
                      {countBlockingOpen(b.items)} open
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>

          {role === "giver" && (
            <div className="space-y-2 pt-3 border-t border-[var(--separator)]">
              <p className="text-[12px] font-semibold uppercase tracking-[0.06em] text-[var(--label-3)]">
                Marketplace Specialists
              </p>
              <ul className="divide-y divide-[var(--separator)]">
                {specialists.map((s) => (
                  <li key={s.id}>
                    <button
                      type="button"
                      onClick={() => void handleStartWithSpecialist(s)}
                      className="w-full py-2.5 flex items-center gap-3 text-left hover:text-[var(--accent)] cursor-pointer"
                    >
                      <SmartImage
                        src={s.sellerAvatar}
                        alt={s.sellerName}
                        avatar
                        className="w-8 h-8 rounded-full object-cover shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-[14px] font-medium truncate">
                          {s.sellerName}
                        </p>
                        <p className="text-[12px] text-[var(--label-3)] truncate">
                          {s.category}
                        </p>
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </Sheet>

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
                onClick={() => void handleSendBrief(b)}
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
          <Textarea
            rows={2}
            aria-label="Proposal note"
            placeholder="Scope notes or terms (optional)…"
            value={offerNote}
            onChange={(e) => setOfferNote(e.target.value)}
          />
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

      {shareProposalBrief && (
        <ShareSheet
          open={Boolean(shareProposalBrief)}
          onClose={() => setShareProposalBrief(null)}
          brief={shareProposalBrief}
          kind="proposal"
          onLinkCopied={() => showToast("Proposal link copied", "success")}
        />
      )}

      {linkedOrder && (
        <SubmitDeliverySheet
          open={submitOpen}
          onClose={() => setSubmitOpen(false)}
          orderCode={linkedOrder.code}
          onSubmit={async (note, attachments) => {
            const ok = await updateOrderStatus(linkedOrder.id, "submit_delivery", {
              note,
              deliveryAttachments: attachments,
            });
            if (ok) showToast("Delivery submitted", "success");
          }}
        />
      )}

      <Sheet
        open={Boolean(revModalOrderId)}
        onClose={() => setRevModalOrderId(null)}
        title="Request Revision"
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!revModalOrderId) return;
            const ok = await updateOrderStatus(revModalOrderId, "request_revision", {
              note: revNote.trim(),
            });
            if (ok) showToast("Revision requested", "info");
            setRevNote("");
            setRevModalOrderId(null);
          }}
          className="space-y-4"
        >
          <Textarea
            rows={4}
            placeholder="Describe what needs updating…"
            value={revNote}
            onChange={(e) => setRevNote(e.target.value)}
            required
          />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setRevModalOrderId(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              Send Request
            </Button>
          </div>
        </form>
      </Sheet>
    </div>
  );
}
