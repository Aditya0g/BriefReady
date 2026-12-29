"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  createGuestSession,
  deleteAllLocalData,
  deleteBrief as deleteLocalBrief,
  ensureSeeded,
  loadSession,
  loadSettings,
  restoreDeletedBrief,
  saveBrief as saveLocalBrief,
  saveSession,
  saveSettings,
  updateUserRole,
} from "@/lib/storage";
import { SEED_ORDERS, SEED_SERVICES, SEED_THREADS } from "@/lib/marketplaceSeed";
import { ASSETS } from "@/lib/assets";
import type {
  AppSettings,
  Brief,
  ChatAttachment,
  ChatDeliveryCard,
  ChatLinkedBrief,
  ChatMessage,
  ChatQuestionsCard,
  ConversationThread,
  MarketplaceOrder,
  OrderMilestone,
  ServiceItem,
  ThemeMode,
  TierKey,
  UserRole,
  UserSession,
} from "@/lib/types";
import {
  ToastContainer,
  type ToastAction,
  type ToastMessage,
} from "@/components/ui/Toast";

const BOOKMARKS_KEY = "briefready.bookmarks.v1";
const THREADS_KEY = "briefready_threads_v2";
const ORDERS_KEY = "briefready_orders_v2";

export type OrderUpdateAction =
  | "accept_proposal"
  | "toggle_milestone"
  | "add_milestone"
  | "remove_milestone"
  | "submit_delivery"
  | "approve"
  | "request_revision"
  | "update_draft";

interface AppContextValue {
  session: UserSession | null;
  role: UserRole;
  authReady: boolean;
  setSession: (session: UserSession | null) => void;
  setRole: (role: UserRole) => void;
  continueAsGuest: (role?: UserRole) => UserSession;
  signOut: () => void;
  settings: AppSettings;
  updateSettings: (patch: Partial<AppSettings>) => void;
  theme: ThemeMode;
  setTheme: (theme: ThemeMode) => void;
  showToast: (
    message: string,
    tone?: "info" | "success" | "warning" | "error",
    action?: ToastAction
  ) => void;
  briefs: Brief[];
  services: ServiceItem[];
  orders: MarketplaceOrder[];
  threads: ConversationThread[];
  bookmarks: string[];
  unreadCount: number;
  commandOpen: boolean;
  setCommandOpen: (open: boolean) => void;
  refreshData: () => Promise<void>;
  syncBrief: (brief: Brief) => void;
  removeBrief: (id: string) => void;
  restoreBrief: (brief: Brief, index: number) => void;
  toggleBookmark: (serviceId: string) => void;
  placeOrder: (input: {
    serviceId: string;
    tierKey: TierKey;
    title: string;
    briefId?: string;
    briefTitle?: string;
    briefGoals?: string;
    attachments?: string[];
    asDraft?: boolean;
  }) => Promise<MarketplaceOrder | null>;
  startProjectFromBrief: (input: {
    mode: "start_now" | "send_proposal";
    briefId: string;
    title: string;
    price: number;
    deliveryDays: number;
    milestones?: OrderMilestone[];
  }) => Promise<{
    order: MarketplaceOrder;
    thread?: ConversationThread;
    brief?: Brief;
  } | null>;
  updateOrderStatus: (
    orderId: string,
    action: OrderUpdateAction,
    patch?: {
      milestoneId?: string;
      milestoneTitle?: string;
      note?: string;
      title?: string;
      briefGoals?: string;
      deliveryAttachments?: ChatAttachment[];
    }
  ) => Promise<MarketplaceOrder | null>;
  sendThreadMessage: (
    threadId: string,
    input: {
      text?: string;
      senderRole?: UserRole;
      senderName?: string;
      attachment?: ChatAttachment;
      offer?: { title: string; price: number; deliveryDays: number; briefId?: string };
      linkedBrief?: ChatLinkedBrief;
      delivery?: ChatDeliveryCard;
      questionsCard?: ChatQuestionsCard;
    }
  ) => Promise<ConversationThread | null>;
  markThreadRead: (threadId: string, readerRole?: UserRole) => Promise<void>;
  respondToOffer: (
    threadId: string,
    messageId: string,
    action: "accept" | "decline"
  ) => Promise<{ thread: ConversationThread; order?: MarketplaceOrder } | null>;
  acceptCustomOffer: (
    threadId: string,
    messageId: string
  ) => Promise<MarketplaceOrder | null>;
  triggerSpecialistReply: (
    threadId: string,
    senderRole?: UserRole
  ) => Promise<ConversationThread | null>;
  openSellerChat: (input: {
    sellerName: string;
    sellerAvatar?: string;
    clientName?: string;
    serviceId?: string;
    briefId?: string;
    isSpecialist?: boolean;
    initialMessage?: string;
  }) => Promise<ConversationThread | null>;
  openBriefChat: (
    brief: Brief,
    initialMessage?: string
  ) => Promise<ConversationThread | null>;
  resetEverything: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

function applyThemeToDom(theme: ThemeMode) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  if (theme === "system") {
    root.removeAttribute("data-theme");
  } else {
    root.setAttribute("data-theme", theme);
  }
}

function readLocalJson<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeLocalJson(key: string, value: unknown) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore quota errors
  }
}

function formatNowTime(): string {
  return new Date().toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit",
  });
}

function buildThreadSnapshot(t?: ConversationThread) {
  if (!t) return undefined;
  return {
    id: t.id,
    name: t.name,
    avatar: t.avatar,
    clientName: t.clientName,
    clientAvatar: t.clientAvatar,
    statusText: t.statusText,
    isSpecialist: t.isSpecialist,
    orderId: t.orderId,
    serviceId: t.serviceId,
    briefId: t.briefId,
  };
}

/**
 * Non-destructively merges server threads with local/optimistic threads so
 * background polling delivers collaborator messages without wiping out
 * in-flight local messages or threads on cold serverless instances.
 */
function mergeThreadLists(
  current: ConversationThread[],
  incoming: ConversationThread[]
): ConversationThread[] {
  const byId = new Map<string, ConversationThread>();
  const order: string[] = [];

  for (const t of incoming) {
    byId.set(t.id, t);
    order.push(t.id);
  }

  for (const local of current) {
    const server = byId.get(local.id);
    if (!server) {
      byId.set(local.id, local);
      order.unshift(local.id);
      continue;
    }

    const msgMap = new Map<string, ChatMessage>();
    const msgOrder: string[] = [];

    for (const m of local.messages) {
      msgMap.set(m.id, m);
      msgOrder.push(m.id);
    }
    for (const m of server.messages) {
      if (!msgMap.has(m.id)) {
        msgOrder.push(m.id);
      }
      msgMap.set(m.id, m);
    }

    const mergedMessages = msgOrder.map((id) => msgMap.get(id)!);
    const keepLocalPreview =
      local.messages.length > server.messages.length;

    byId.set(local.id, {
      ...server,
      messages: mergedMessages,
      preview: keepLocalPreview ? local.preview : server.preview,
      lastTimestamp: keepLocalPreview
        ? local.lastTimestamp
        : server.lastTimestamp,
      unread: keepLocalPreview ? local.unread : server.unread,
      unreadBy: keepLocalPreview ? local.unreadBy : server.unreadBy,
    });
  }

  return Array.from(new Set(order)).map((id) => byId.get(id)!);
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [session, setSessionState] = useState<UserSession | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [settings, setSettingsState] = useState<AppSettings>({ theme: "system" });
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const [briefs, setBriefs] = useState<Brief[]>([]);
  const [services, setServices] = useState<ServiceItem[]>(SEED_SERVICES);
  const [orders, setOrders] = useState<MarketplaceOrder[]>(SEED_ORDERS);
  const [threads, setThreads] = useState<ConversationThread[]>(SEED_THREADS);
  const [bookmarks, setBookmarks] = useState<string[]>([]);
  const [commandOpen, setCommandOpen] = useState(false);

  const threadsRef = useRef<ConversationThread[]>(SEED_THREADS);
  useEffect(() => {
    threadsRef.current = threads;
  }, [threads]);

  const role: UserRole = session?.role ?? "doer";

  const persistThreads = useCallback(
    (updater: (prev: ConversationThread[]) => ConversationThread[]) => {
      setThreads((prev) => {
        const next = updater(prev);
        threadsRef.current = next;
        writeLocalJson(THREADS_KEY, next);
        return next;
      });
    },
    []
  );

  const persistOrders = useCallback(
    (updater: (prev: MarketplaceOrder[]) => MarketplaceOrder[]) => {
      setOrders((prev) => {
        const next = updater(prev);
        writeLocalJson(ORDERS_KEY, next);
        return next;
      });
    },
    []
  );

  const refreshData = useCallback(async () => {
    try {
      const [bRes, sRes, oRes, tRes] = await Promise.all([
        fetch("/api/briefs", { cache: "no-store" }),
        fetch("/api/services", { cache: "no-store" }),
        fetch("/api/orders", { cache: "no-store" }),
        fetch("/api/threads", { cache: "no-store" }),
      ]);
      if (bRes.ok) {
        const data = (await bRes.json()) as { briefs?: Brief[] };
        if (Array.isArray(data.briefs)) setBriefs(data.briefs);
      }
      if (sRes.ok) {
        const data = (await sRes.json()) as { services?: ServiceItem[] };
        if (Array.isArray(data.services)) setServices(data.services);
      }
      if (oRes.ok) {
        const data = (await oRes.json()) as { orders?: MarketplaceOrder[] };
        if (Array.isArray(data.orders)) {
          persistOrders(() => data.orders!);
        }
      }
      if (tRes.ok) {
        const data = (await tRes.json()) as { threads?: ConversationThread[] };
        if (Array.isArray(data.threads)) {
          persistThreads((prev) => mergeThreadLists(prev, data.threads!));
        }
      }
    } catch {
      // Fallback already populated from localStorage & seeds
    }
  }, [persistOrders, persistThreads]);

  const refreshLive = useCallback(async () => {
    try {
      const [bRes, oRes, tRes] = await Promise.all([
        fetch("/api/briefs", { cache: "no-store" }),
        fetch("/api/orders", { cache: "no-store" }),
        fetch("/api/threads", { cache: "no-store" }),
      ]);
      if (bRes.ok) {
        const data = (await bRes.json()) as { briefs?: Brief[] };
        if (Array.isArray(data.briefs)) setBriefs(data.briefs);
      }
      if (oRes.ok) {
        const data = (await oRes.json()) as { orders?: MarketplaceOrder[] };
        if (Array.isArray(data.orders)) {
          persistOrders(() => data.orders!);
        }
      }
      if (tRes.ok) {
        const data = (await tRes.json()) as { threads?: ConversationThread[] };
        if (Array.isArray(data.threads)) {
          persistThreads((prev) => mergeThreadLists(prev, data.threads!));
        }
      }
    } catch {
      // Ignore transient poll errors
    }
  }, [persistOrders, persistThreads]);

  useEffect(() => {
    const initialSession = loadSession();
    const initialSettings = loadSettings();
    const localBriefs = ensureSeeded();
    const localBookmarks = readLocalJson<string[]>(BOOKMARKS_KEY, []);
    const localThreads = readLocalJson<ConversationThread[]>(THREADS_KEY, SEED_THREADS);
    const localOrders = readLocalJson<MarketplaceOrder[]>(ORDERS_KEY, SEED_ORDERS);
    applyThemeToDom(initialSettings.theme);

    const id = window.requestAnimationFrame(() => {
      setSessionState(initialSession);
      setSettingsState(initialSettings);
      setBriefs(localBriefs);
      setBookmarks(localBookmarks);
      setThreads(localThreads);
      threadsRef.current = localThreads;
      setOrders(localOrders);
      setAuthReady(true);
      void refreshData();
    });
    return () => window.cancelAnimationFrame(id);
  }, [refreshData]);

  // Lightweight live sync across tabs & windows
  useEffect(() => {
    const onFocus = () => {
      void refreshLive();
    };
    window.addEventListener("focus", onFocus);
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void refreshLive();
      }
    }, 3500);
    return () => {
      window.removeEventListener("focus", onFocus);
      window.clearInterval(interval);
    };
  }, [refreshLive]);

  // Global Cmd/Ctrl+K shortcut for Command Palette
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCommandOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const setSession = useCallback((next: UserSession | null) => {
    saveSession(next);
    setSessionState(next);
  }, []);

  const setRole = useCallback((nextRole: UserRole) => {
    const updated = updateUserRole(nextRole) ?? createGuestSession(nextRole);
    setSessionState(updated);
  }, []);

  const continueAsGuest = useCallback((nextRole: UserRole = "doer") => {
    const guest = createGuestSession(nextRole);
    setSessionState(guest);
    return guest;
  }, []);

  const signOut = useCallback(() => {
    saveSession(null);
    setSessionState(null);
  }, []);

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettingsState((prev) => {
      const next = { ...prev, ...patch };
      saveSettings(next);
      if (patch.theme !== undefined) {
        applyThemeToDom(patch.theme);
      }
      return next;
    });
  }, []);

  const setTheme = useCallback(
    (theme: ThemeMode) => {
      updateSettings({ theme });
    },
    [updateSettings]
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (
      message: string,
      tone: "info" | "success" | "warning" | "error" = "info",
      action?: ToastAction
    ) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-2), { id, message, tone, action }]);
      window.setTimeout(
        () => {
          dismissToast(id);
        },
        action ? 5200 : 3200
      );
    },
    [dismissToast]
  );

  const syncBrief = useCallback((brief: Brief) => {
    saveLocalBrief(brief);
    setBriefs((prev) => {
      const idx = prev.findIndex((b) => b.id === brief.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = brief;
        return next;
      }
      return [brief, ...prev];
    });
    void fetch(`/api/briefs/${encodeURIComponent(brief.id)}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(brief),
    }).catch(() => {});
  }, []);

  const removeBrief = useCallback((id: string) => {
    deleteLocalBrief(id);
    setBriefs((prev) => prev.filter((b) => b.id !== id));
    void fetch(`/api/briefs/${encodeURIComponent(id)}`, {
      method: "DELETE",
    }).catch(() => {});
  }, []);

  const restoreBrief = useCallback((brief: Brief) => {
    restoreDeletedBrief(brief);
    setBriefs((prev) => {
      if (prev.some((b) => b.id === brief.id)) return prev;
      return [brief, ...prev];
    });
    void fetch("/api/briefs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(brief),
    }).catch(() => {});
  }, []);

  const toggleBookmark = useCallback((serviceId: string) => {
    setBookmarks((prev) => {
      const next = prev.includes(serviceId)
        ? prev.filter((id) => id !== serviceId)
        : [...prev, serviceId];
      writeLocalJson(BOOKMARKS_KEY, next);
      return next;
    });
  }, []);

  const mergeThread = useCallback(
    (thread: ConversationThread) => {
      persistThreads((prev) => mergeThreadLists(prev, [thread]));
    },
    [persistThreads]
  );

  const mergeBrief = useCallback((brief: Brief) => {
    saveLocalBrief(brief);
    setBriefs((prev) => {
      const idx = prev.findIndex((b) => b.id === brief.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = brief;
        return next;
      }
      return [brief, ...prev];
    });
  }, []);

  const placeOrder = useCallback(
    async (input: {
      serviceId: string;
      tierKey: TierKey;
      title: string;
      briefId?: string;
      briefTitle?: string;
      briefGoals?: string;
      attachments?: string[];
      asDraft?: boolean;
    }): Promise<MarketplaceOrder | null> => {
      try {
        const res = await fetch("/api/orders", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            mode: "checkout",
            clientName: session?.name || "Client",
            ...input,
          }),
        });
        if (!res.ok) return null;
        const data = (await res.json()) as {
          order: MarketplaceOrder;
          thread?: ConversationThread;
          brief?: Brief;
        };
        persistOrders((prev) => [data.order, ...prev]);
        if (data.thread) mergeThread(data.thread);
        if (data.brief) mergeBrief(data.brief);
        return data.order;
      } catch {
        return null;
      }
    },
    [session, persistOrders, mergeThread, mergeBrief]
  );

  const startProjectFromBrief = useCallback(
    async (input: {
      mode: "start_now" | "send_proposal";
      briefId: string;
      title: string;
      price: number;
      deliveryDays: number;
      milestones?: OrderMilestone[];
    }): Promise<{
      order: MarketplaceOrder;
      thread?: ConversationThread;
      brief?: Brief;
    } | null> => {
      try {
        const res = await fetch("/api/orders", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            mode: input.mode,
            briefId: input.briefId,
            title: input.title,
            price: input.price,
            deliveryDays: input.deliveryDays,
            milestones: input.milestones,
            sellerName: session?.isGuest
              ? "Assigned Doer"
              : session?.name || "Assigned Doer",
          }),
        });
        if (!res.ok) return null;
        const data = (await res.json()) as {
          order: MarketplaceOrder;
          thread?: ConversationThread;
          brief?: Brief;
        };
        persistOrders((prev) => [data.order, ...prev]);
        if (data.thread) mergeThread(data.thread);
        if (data.brief) mergeBrief(data.brief);
        return data;
      } catch {
        return null;
      }
    },
    [session, persistOrders, mergeThread, mergeBrief]
  );

  const updateOrderStatus = useCallback(
    async (
      orderId: string,
      action: OrderUpdateAction,
      patch?: {
        milestoneId?: string;
        milestoneTitle?: string;
        note?: string;
        title?: string;
        briefGoals?: string;
        deliveryAttachments?: ChatAttachment[];
      }
    ): Promise<MarketplaceOrder | null> => {
      try {
        const res = await fetch(`/api/orders/${encodeURIComponent(orderId)}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action, ...patch }),
        });
        if (!res.ok) return null;
        const data = (await res.json()) as {
          order: MarketplaceOrder;
          threads?: ConversationThread[];
        };
        persistOrders((prev) =>
          prev.map((o) => (o.id === data.order.id ? data.order : o))
        );
        if (Array.isArray(data.threads)) {
          persistThreads((prev) => mergeThreadLists(prev, data.threads!));
        }
        return data.order;
      } catch {
        return null;
      }
    },
    [persistOrders, persistThreads]
  );

  const sendThreadMessage = useCallback(
    async (
      threadId: string,
      input: {
        text?: string;
        senderRole?: UserRole;
        senderName?: string;
        attachment?: ChatAttachment;
        offer?: { title: string; price: number; deliveryDays: number; briefId?: string };
        linkedBrief?: ChatLinkedBrief;
        delivery?: ChatDeliveryCard;
        questionsCard?: ChatQuestionsCard;
      }
    ): Promise<ConversationThread | null> => {
      const effectiveRole = input.senderRole ?? role;
      const existingThread = threadsRef.current.find((t) => t.id === threadId);
      const clientMessageId = `m-${Date.now().toString(36)}-${Math.random()
        .toString(36)
        .slice(2, 6)}`;
      const fallbackText =
        input.text?.trim() ||
        (input.offer
          ? `Custom offer: ${input.offer.title}`
          : input.linkedBrief
            ? `Attached brief: ${input.linkedBrief.title}`
            : input.questionsCard
              ? `Sent ${input.questionsCard.openCount} open questions for ${input.questionsCard.briefTitle}.`
              : input.delivery
                ? `Submitted delivery for ${input.delivery.orderCode}.`
                : input.attachment
                  ? `Shared ${input.attachment.name}`
                  : "");

      if (!fallbackText) return existingThread ?? null;

      const senderName =
        input.senderName?.trim() ||
        (session?.isGuest ? undefined : session?.name?.trim()) ||
        (effectiveRole === "giver"
          ? existingThread?.clientName || "Client"
          : existingThread?.name || "Assigned Doer");

      const optimisticMessage: ChatMessage = {
        id: clientMessageId,
        sender: effectiveRole === "giver" ? "me" : "them",
        senderRole: effectiveRole,
        senderName,
        text: fallbackText,
        time: formatNowTime(),
        attachment: input.attachment,
        offer: input.offer
          ? {
              id: `offer-${Date.now().toString(36)}`,
              title: input.offer.title,
              price: input.offer.price,
              deliveryDays: input.offer.deliveryDays,
              status: "pending",
              accepted: false,
              briefId: input.offer.briefId ?? existingThread?.briefId,
            }
          : undefined,
        linkedBrief: input.linkedBrief,
        delivery: input.delivery,
        questionsCard: input.questionsCard,
      };

      const preview = input.offer
        ? `Custom offer: $${input.offer.price}`
        : input.questionsCard
          ? `${input.questionsCard.openCount} questions sent`
          : input.linkedBrief
            ? `Brief: ${input.linkedBrief.title}`
            : input.delivery
              ? `Delivery · ${input.delivery.orderCode}`
              : fallbackText.slice(0, 64);

      // Instant optimistic update + localStorage persistence
      let optimisticThread: ConversationThread | undefined;
      persistThreads((prev) => {
        const idx = prev.findIndex((t) => t.id === threadId);
        if (idx >= 0) {
          const next = [...prev];
          optimisticThread = {
            ...next[idx],
            messages: [...next[idx].messages, optimisticMessage],
            preview,
            lastTimestamp: "Just now",
            unread: false,
            unreadBy: null,
          };
          next[idx] = optimisticThread;
          return next;
        }
        optimisticThread = {
          id: threadId,
          name: "Assigned Doer",
          avatar: ASSETS.avatarMaya,
          clientName: "Client",
          clientAvatar: ASSETS.avatarClient,
          statusText: "Online",
          lastTimestamp: "Just now",
          preview,
          unread: false,
          unreadBy: null,
          isSpecialist: true,
          messages: [optimisticMessage],
        };
        return [optimisticThread, ...prev];
      });

      const snapshot = buildThreadSnapshot(existingThread ?? optimisticThread);

      try {
        const res = await fetch(
          `/api/threads/${encodeURIComponent(threadId)}/messages`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              ...input,
              clientMessageId,
              text: fallbackText,
              senderRole: effectiveRole,
              senderName,
              threadSnapshot: snapshot,
            }),
          }
        );
        if (res.ok) {
          const data = (await res.json()) as { thread: ConversationThread };
          mergeThread(data.thread);
          return data.thread;
        }
      } catch {
        // Keep optimistic message locally
      }
      return optimisticThread ?? null;
    },
    [role, session, persistThreads, mergeThread]
  );

  const markThreadRead = useCallback(
    async (threadId: string, readerRole?: UserRole) => {
      const targetRole = readerRole ?? role;
      persistThreads((prev) =>
        prev.map((t) => {
          if (t.id !== threadId) return t;
          if (!t.unreadBy || t.unreadBy === targetRole || t.unreadBy === "both") {
            return { ...t, unread: false, unreadBy: null };
          }
          return t;
        })
      );
      try {
        await fetch(
          `/api/threads/${encodeURIComponent(threadId)}/messages?role=${encodeURIComponent(targetRole)}`,
          { method: "PATCH" }
        );
      } catch {
        // ignore
      }
    },
    [role, persistThreads]
  );

  const respondToOffer = useCallback(
    async (
      threadId: string,
      messageId: string,
      action: "accept" | "decline"
    ): Promise<{ thread: ConversationThread; order?: MarketplaceOrder } | null> => {
      const snapshot = buildThreadSnapshot(
        threadsRef.current.find((t) => t.id === threadId)
      );
      try {
        const res = await fetch(
          `/api/threads/${encodeURIComponent(threadId)}/accept-offer`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              messageId,
              action,
              responderRole: role,
              threadSnapshot: snapshot,
            }),
          }
        );
        if (!res.ok) return null;
        const data = (await res.json()) as {
          thread: ConversationThread;
          order?: MarketplaceOrder;
          brief?: Brief;
        };
        mergeThread(data.thread);
        if (data.order) {
          persistOrders((prev) => {
            const idx = prev.findIndex((o) => o.id === data.order!.id);
            if (idx >= 0) {
              const next = [...prev];
              next[idx] = data.order!;
              return next;
            }
            return [data.order!, ...prev];
          });
        }
        if (data.brief) mergeBrief(data.brief);
        return data;
      } catch {
        return null;
      }
    },
    [role, mergeThread, persistOrders, mergeBrief]
  );

  const acceptCustomOffer = useCallback(
    async (
      threadId: string,
      messageId: string
    ): Promise<MarketplaceOrder | null> => {
      const res = await respondToOffer(threadId, messageId, "accept");
      return res?.order ?? null;
    },
    [respondToOffer]
  );

  const triggerSpecialistReply = useCallback(
    async (
      threadId: string,
      senderRole?: UserRole
    ): Promise<ConversationThread | null> => {
      const effectiveSender: UserRole = senderRole ?? role;
      const responderRole: UserRole =
        effectiveSender === "doer" ? "giver" : "doer";
      const currentThread = threadsRef.current.find((t) => t.id === threadId);
      const snapshot = buildThreadSnapshot(currentThread);

      try {
        const headers: Record<string, string> = {
          "Content-Type": "application/json",
        };
        if (settings.geminiApiKey?.trim()) {
          headers["x-gemini-key"] = settings.geminiApiKey.trim();
        }
        const res = await fetch(
          `/api/threads/${encodeURIComponent(threadId)}/reply`,
          {
            method: "POST",
            headers,
            body: JSON.stringify({
              senderRole: effectiveSender,
              threadSnapshot: snapshot,
            }),
          }
        );
        if (res.ok) {
          const data = (await res.json()) as { thread: ConversationThread };
          mergeThread(data.thread);
          return data.thread;
        }
      } catch {
        // Offline local fallback below
      }

      if (!currentThread) return null;
      const localReply: ChatMessage = {
        id: `m-${Date.now().toString(36)}-rep`,
        sender: responderRole === "doer" ? "them" : "me",
        senderRole: responderRole,
        senderName:
          responderRole === "doer"
            ? currentThread.name
            : currentThread.clientName || "Claire",
        text:
          responderRole === "giver"
            ? "Got your message — aligned on next steps. Let me know if anything needs sign-off."
            : "Received — I'll review this and follow up on the next milestone.",
        time: formatNowTime(),
      };
      let updated: ConversationThread | null = null;
      persistThreads((prev) =>
        prev.map((t) => {
          if (t.id !== threadId) return t;
          updated = {
            ...t,
            messages: [...t.messages, localReply],
            preview: localReply.text.slice(0, 64),
            lastTimestamp: "Just now",
            unread: false,
            unreadBy: null,
          };
          return updated;
        })
      );
      return updated;
    },
    [role, settings.geminiApiKey, mergeThread, persistThreads]
  );

  const openSellerChat = useCallback(
    async (input: {
      sellerName: string;
      sellerAvatar?: string;
      clientName?: string;
      serviceId?: string;
      briefId?: string;
      isSpecialist?: boolean;
      initialMessage?: string;
    }): Promise<ConversationThread | null> => {
      try {
        const res = await fetch("/api/threads", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...input,
            senderRole: role,
          }),
        });
        if (res.ok) {
          const data = (await res.json()) as {
            thread: ConversationThread;
            brief?: Brief;
          };
          mergeThread(data.thread);
          if (data.brief) mergeBrief(data.brief);
          return data.thread;
        }
      } catch {
        // Fallback local thread below
      }

      const existing = threadsRef.current.find(
        (t) =>
          (input.briefId && t.briefId === input.briefId) ||
          (input.isSpecialist !== false &&
            t.name.toLowerCase() === input.sellerName.toLowerCase())
      );
      if (existing) return existing;

      const localThread: ConversationThread = {
        id: `thread-${(input.briefId || input.sellerName)
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .slice(0, 28)}-${Date.now().toString(36).slice(-4)}`,
        name: input.sellerName || "Assigned Doer",
        avatar: input.sellerAvatar || ASSETS.avatarLiam,
        clientName: input.clientName || "Client",
        clientAvatar: ASSETS.avatarClient,
        statusText: input.isSpecialist ? "Online" : "Brief project thread",
        lastTimestamp: "Just now",
        preview: input.initialMessage?.slice(0, 64) || "New conversation",
        unread: false,
        unreadBy: null,
        isSpecialist: input.isSpecialist ?? true,
        serviceId: input.serviceId,
        briefId: input.briefId,
        messages: [],
      };
      persistThreads((prev) => [localThread, ...prev]);
      return localThread;
    },
    [role, mergeThread, mergeBrief, persistThreads]
  );

  const openBriefChat = useCallback(
    async (
      brief: Brief,
      initialMessage?: string
    ): Promise<ConversationThread | null> => {
      return openSellerChat({
        sellerName:
          role === "doer"
            ? session?.isGuest
              ? "Assigned Doer"
              : session?.name || "Assigned Doer"
            : brief.doerName || "Assigned Doer",
        clientName:
          role === "giver"
            ? session?.isGuest
              ? "Client"
              : session?.name || "Client"
            : brief.clientName || "Client",
        briefId: brief.id,
        isSpecialist: false,
        initialMessage,
      });
    },
    [openSellerChat, role, session]
  );

  const resetEverything = useCallback(async () => {
    deleteAllLocalData();
    if (typeof window !== "undefined") {
      window.localStorage.removeItem(THREADS_KEY);
      window.localStorage.removeItem(ORDERS_KEY);
      window.localStorage.removeItem(BOOKMARKS_KEY);
    }
    try {
      const res = await fetch("/api/reset", { method: "POST" });
      if (res.ok) {
        const data = (await res.json()) as {
          briefs: Brief[];
          services: ServiceItem[];
          orders: MarketplaceOrder[];
          threads: ConversationThread[];
        };
        setBriefs(data.briefs);
        setServices(data.services);
        setOrders(data.orders);
        setThreads(data.threads);
        threadsRef.current = data.threads;
        writeLocalJson(ORDERS_KEY, data.orders);
        writeLocalJson(THREADS_KEY, data.threads);
      }
    } catch {
      setBriefs(ensureSeeded());
      setServices(SEED_SERVICES);
      setOrders(SEED_ORDERS);
      setThreads(SEED_THREADS);
      threadsRef.current = SEED_THREADS;
    }
    setBookmarks([]);
    setSessionState(null);
    setSettingsState({ theme: "system" });
    applyThemeToDom("system");
  }, []);

  const unreadCount = useMemo(
    () =>
      threads.filter(
        (t) =>
          t.unread &&
          (!t.unreadBy || t.unreadBy === role || t.unreadBy === "both")
      ).length,
    [threads, role]
  );

  const value = useMemo<AppContextValue>(
    () => ({
      session,
      role,
      authReady,
      setSession,
      setRole,
      continueAsGuest,
      signOut,
      settings,
      updateSettings,
      theme: settings.theme,
      setTheme,
      showToast,
      briefs,
      services,
      orders,
      threads,
      bookmarks,
      unreadCount,
      commandOpen,
      setCommandOpen,
      refreshData,
      syncBrief,
      removeBrief,
      restoreBrief,
      toggleBookmark,
      placeOrder,
      startProjectFromBrief,
      updateOrderStatus,
      sendThreadMessage,
      markThreadRead,
      respondToOffer,
      acceptCustomOffer,
      triggerSpecialistReply,
      openSellerChat,
      openBriefChat,
      resetEverything,
    }),
    [
      session,
      role,
      authReady,
      setSession,
      setRole,
      continueAsGuest,
      signOut,
      settings,
      updateSettings,
      setTheme,
      showToast,
      briefs,
      services,
      orders,
      threads,
      bookmarks,
      unreadCount,
      commandOpen,
      refreshData,
      syncBrief,
      removeBrief,
      restoreBrief,
      toggleBookmark,
      placeOrder,
      startProjectFromBrief,
      updateOrderStatus,
      sendThreadMessage,
      markThreadRead,
      respondToOffer,
      acceptCustomOffer,
      triggerSpecialistReply,
      openSellerChat,
      openBriefChat,
      resetEverything,
    ]
  );

  return (
    <AppContext.Provider value={value}>
      {children}
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error("useApp must be used inside AppProvider");
  }
  return ctx;
}
