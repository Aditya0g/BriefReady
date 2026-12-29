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
  saveBriefs as saveLocalBriefs,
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
    proposalNote?: string;
    sellerName?: string;
    clientName?: string;
    milestones?: OrderMilestone[];
    briefOverride?: Brief;
  }) => Promise<{
    order: MarketplaceOrder;
    thread?: ConversationThread;
    brief?: Brief;
  } | null>;
  acceptBriefProposal: (brief: Brief) => Promise<{
    order: MarketplaceOrder;
    thread: ConversationThread;
    brief: Brief;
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
      offer?: {
        title: string;
        price: number;
        deliveryDays: number;
        note?: string;
        briefId?: string;
      };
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
    initialMessage?: string,
    peerNameOverride?: string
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

/**
 * Non-destructively merges local briefs with server briefs, keeping whichever
 * copy has the newer updatedAt while preserving linked IDs, names, and proposals.
 * Returns any non-seed local briefs missing on the server so cold serverless
 * instances get hydrated automatically.
 */
function mergeBriefLists(
  current: Brief[],
  incoming: Brief[],
  deletedIds: Set<string>
): { merged: Brief[]; missingOnServer: Brief[] } {
  const byId = new Map<string, Brief>();
  const serverIds = new Set<string>();
  const missingOnServer: Brief[] = [];

  for (const s of incoming) {
    if (deletedIds.has(s.id)) continue;
    serverIds.add(s.id);
    byId.set(s.id, s);
  }

  for (const local of current) {
    if (deletedIds.has(local.id)) continue;
    const server = byId.get(local.id);
    if (!server) {
      byId.set(local.id, local);
      if (!local.id.startsWith("seed-")) {
        missingOnServer.push(local);
      }
      continue;
    }

    const localNewer = (local.updatedAt || "") > (server.updatedAt || "");
    const primary = localNewer ? local : server;
    const secondary = localNewer ? server : local;

    const mergedProposal =
      primary.proposal && secondary.proposal
        ? primary.proposal.status !== "pending" &&
          secondary.proposal.status === "pending"
          ? primary.proposal
          : secondary.proposal.status !== "pending" &&
              primary.proposal.status === "pending"
            ? secondary.proposal
            : primary.proposal
        : primary.proposal ?? secondary.proposal;

    byId.set(local.id, {
      ...primary,
      linkedOrderId: primary.linkedOrderId ?? secondary.linkedOrderId,
      linkedThreadId: primary.linkedThreadId ?? secondary.linkedThreadId,
      clientName: primary.clientName ?? secondary.clientName,
      doerName: primary.doerName ?? secondary.doerName,
      isPublished: primary.isPublished ?? secondary.isPublished,
      proposal: mergedProposal,
    });
  }

  const merged = Array.from(byId.values()).sort((a, b) =>
    (b.updatedAt || "").localeCompare(a.updatedAt || "")
  );

  // Only push back truly newer local edits if missing on server
  return {
    merged,
    missingOnServer: missingOnServer.filter((b) => !serverIds.has(b.id)),
  };
}

const ORDER_STATUS_RANK: Record<MarketplaceOrder["status"], number> = {
  draft: 0,
  proposed: 1,
  active: 2,
  review: 3,
  completed: 4,
};

function mergeOrderLists(
  current: MarketplaceOrder[],
  incoming: MarketplaceOrder[]
): MarketplaceOrder[] {
  const byId = new Map<string, MarketplaceOrder>();
  const order: string[] = [];

  for (const o of incoming) {
    byId.set(o.id, o);
    order.push(o.id);
  }

  for (const local of current) {
    const server = byId.get(local.id);
    if (!server) {
      byId.set(local.id, local);
      order.unshift(local.id);
      continue;
    }
    const localAhead =
      ORDER_STATUS_RANK[local.status] > ORDER_STATUS_RANK[server.status];
    if (localAhead) {
      byId.set(local.id, local);
    }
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

  const briefsRef = useRef<Brief[]>([]);
  useEffect(() => {
    briefsRef.current = briefs;
  }, [briefs]);

  const ordersRef = useRef<MarketplaceOrder[]>(SEED_ORDERS);
  useEffect(() => {
    ordersRef.current = orders;
  }, [orders]);

  const deletedBriefIdsRef = useRef<Set<string>>(new Set());
  const syncedMissingRef = useRef<Set<string>>(new Set());

  const role: UserRole = session?.role ?? "doer";

  const persistBriefs = useCallback(
    (updater: (prev: Brief[]) => Brief[]) => {
      setBriefs((prev) => {
        const next = updater(prev);
        briefsRef.current = next;
        saveLocalBriefs(next);
        return next;
      });
    },
    []
  );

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
        ordersRef.current = next;
        writeLocalJson(ORDERS_KEY, next);
        return next;
      });
    },
    []
  );

  const applyServerBriefs = useCallback(
    (incoming: Brief[]) => {
      const missing: Brief[] = [];
      persistBriefs((prev) => {
        const result = mergeBriefLists(prev, incoming, deletedBriefIdsRef.current);
        missing.push(...result.missingOnServer);
        return result.merged;
      });
      for (const b of missing) {
        if (syncedMissingRef.current.has(`${b.id}:${b.updatedAt}`)) continue;
        syncedMissingRef.current.add(`${b.id}:${b.updatedAt}`);
        void fetch(`/api/briefs/${encodeURIComponent(b.id)}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(b),
        }).catch(() => {});
      }
    },
    [persistBriefs]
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
        if (Array.isArray(data.briefs)) applyServerBriefs(data.briefs);
      }
      if (sRes.ok) {
        const data = (await sRes.json()) as { services?: ServiceItem[] };
        if (Array.isArray(data.services)) setServices(data.services);
      }
      if (oRes.ok) {
        const data = (await oRes.json()) as { orders?: MarketplaceOrder[] };
        if (Array.isArray(data.orders)) {
          persistOrders((prev) => mergeOrderLists(prev, data.orders!));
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
  }, [applyServerBriefs, persistOrders, persistThreads]);

  const refreshLive = useCallback(async () => {
    try {
      const [bRes, oRes, tRes] = await Promise.all([
        fetch("/api/briefs", { cache: "no-store" }),
        fetch("/api/orders", { cache: "no-store" }),
        fetch("/api/threads", { cache: "no-store" }),
      ]);
      if (bRes.ok) {
        const data = (await bRes.json()) as { briefs?: Brief[] };
        if (Array.isArray(data.briefs)) applyServerBriefs(data.briefs);
      }
      if (oRes.ok) {
        const data = (await oRes.json()) as { orders?: MarketplaceOrder[] };
        if (Array.isArray(data.orders)) {
          persistOrders((prev) => mergeOrderLists(prev, data.orders!));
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
  }, [applyServerBriefs, persistOrders, persistThreads]);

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
    deletedBriefIdsRef.current.delete(brief.id);
    const saved = saveLocalBrief(brief);
    setBriefs((prev) => {
      const idx = prev.findIndex((b) => b.id === saved.id);
      const next =
        idx >= 0
          ? prev.map((b, i) => (i === idx ? saved : b))
          : [saved, ...prev];
      briefsRef.current = next;
      return next;
    });
    void fetch(`/api/briefs/${encodeURIComponent(saved.id)}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(saved),
    }).catch(() => {});
  }, []);

  const removeBrief = useCallback((id: string) => {
    deletedBriefIdsRef.current.add(id);
    deleteLocalBrief(id);
    setBriefs((prev) => {
      const next = prev.filter((b) => b.id !== id);
      briefsRef.current = next;
      return next;
    });
    void fetch(`/api/briefs/${encodeURIComponent(id)}`, {
      method: "DELETE",
    }).catch(() => {});
  }, []);

  const restoreBrief = useCallback((brief: Brief) => {
    deletedBriefIdsRef.current.delete(brief.id);
    restoreDeletedBrief(brief);
    setBriefs((prev) => {
      if (prev.some((b) => b.id === brief.id)) return prev;
      const next = [brief, ...prev];
      briefsRef.current = next;
      return next;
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
      proposalNote?: string;
      sellerName?: string;
      clientName?: string;
      milestones?: OrderMilestone[];
      briefOverride?: Brief;
    }): Promise<{
      order: MarketplaceOrder;
      thread?: ConversationThread;
      brief?: Brief;
    } | null> => {
      const currentBrief =
        input.briefOverride ??
        briefsRef.current.find((b) => b.id === input.briefId);
      const sellerName =
        input.sellerName?.trim() ||
        (session?.isGuest ? "Assigned Doer" : session?.name || "Assigned Doer");
      const clientName =
        input.clientName?.trim() || currentBrief?.clientName || "Client";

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
            proposalNote: input.proposalNote,
            milestones: input.milestones,
            sellerName,
            clientName,
            briefSnapshot: currentBrief,
          }),
        });
        if (res.ok) {
          const data = (await res.json()) as {
            order: MarketplaceOrder;
            thread?: ConversationThread;
            brief?: Brief;
          };
          persistOrders((prev) => mergeOrderLists(prev, [data.order]));
          if (data.thread) mergeThread(data.thread);
          if (data.brief) mergeBrief(data.brief);
          return data;
        }
      } catch {
        // Fallback locally below so Start Project / Send Proposal never fails
      }

      const suffix = Math.floor(4100 + Math.random() * 890);
      const orderId = `ord-${Date.now().toString(36)}-${suffix}`;
      const isProposal = input.mode === "send_proposal";
      const dueDate = new Date(
        Date.now() + input.deliveryDays * 24 * 60 * 60 * 1000
      ).toLocaleDateString([], { month: "short", day: "numeric" });
      const milestones = input.milestones ?? [];
      const order: MarketplaceOrder = {
        id: orderId,
        code: `#BR-${suffix}`,
        serviceId: services[0]?.id ?? "nextjs-stripe-saas",
        title: input.title,
        sellerName,
        sellerAvatar: ASSETS.avatarLiam,
        clientName,
        clientAvatar: ASSETS.avatarClient,
        image: services[0]?.image ?? ASSETS.serviceWebdev,
        tierLabel: isProposal ? "Proposal" : "Direct Brief",
        status: isProposal ? "proposed" : "active",
        statusLabel: isProposal ? "Proposal Sent" : "In Progress",
        dueLabel: `Due ${dueDate}`,
        price: Math.round(input.price),
        revisionsLeft: "3 of 3",
        briefId: input.briefId,
        briefTitle: currentBrief?.title ?? input.title,
        milestones,
        deliveries: [],
        createdAt: new Date().toISOString(),
      };

      const existingThread = threadsRef.current.find(
        (t) => t.briefId === input.briefId
      );
      const threadId =
        existingThread?.id ??
        `thread-${input.briefId
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .slice(0, 28)}-${Date.now().toString(36).slice(-4)}`;
      const noteText = input.proposalNote?.trim();
      const msgText = isProposal
        ? `Sent proposal for "${order.title}" ($${order.price}, ${input.deliveryDays} days).${noteText ? `\n\n${noteText}` : ""}`
        : `Started working on "${order.title}" (${order.code}).`;
      const newMsg: ChatMessage = {
        id: `m-${Date.now().toString(36)}`,
        sender: "them",
        senderRole: "doer",
        senderName: sellerName,
        text: msgText,
        time: formatNowTime(),
        offer: isProposal
          ? {
              id: `offer-${Date.now().toString(36)}`,
              title: order.title,
              price: order.price,
              deliveryDays: input.deliveryDays,
              note: noteText || undefined,
              status: "pending",
              accepted: false,
              orderId: order.id,
              briefId: input.briefId,
            }
          : undefined,
        linkedBrief: currentBrief
          ? {
              id: currentBrief.id,
              title: currentBrief.title,
              openCount: currentBrief.items.filter(
                (i) => i.blocking && i.status !== "confirmed" && !i.outOfScope
              ).length,
            }
          : undefined,
      };
      const thread: ConversationThread = existingThread
        ? {
            ...existingThread,
            orderId: order.id,
            clientName,
            name: sellerName,
            messages: [...existingThread.messages, newMsg],
            preview: isProposal
              ? `Proposal: $${order.price} · ${input.deliveryDays}d`
              : msgText.slice(0, 64),
            lastTimestamp: "Just now",
            unread: true,
            unreadBy: "giver",
          }
        : {
            id: threadId,
            name: sellerName,
            avatar: ASSETS.avatarLiam,
            clientName,
            clientAvatar: ASSETS.avatarClient,
            statusText: "Brief project thread",
            lastTimestamp: "Just now",
            preview: isProposal
              ? `Proposal: $${order.price} · ${input.deliveryDays}d`
              : msgText.slice(0, 64),
            unread: true,
            unreadBy: "giver",
            isSpecialist: false,
            orderId: order.id,
            briefId: input.briefId,
            messages: [newMsg],
          };

      let updatedBrief: Brief | undefined;
      if (currentBrief) {
        updatedBrief = {
          ...currentBrief,
          linkedOrderId: order.id,
          linkedThreadId: thread.id,
          doerName: sellerName,
          clientName,
          proposal: isProposal
            ? {
                id: `prop-${order.id}`,
                orderId: order.id,
                code: order.code,
                title: order.title,
                price: order.price,
                deliveryDays: input.deliveryDays,
                note: noteText || undefined,
                doerName: sellerName,
                clientName,
                milestones,
                status: "pending",
                createdAt: order.createdAt || new Date().toISOString(),
              }
            : currentBrief.proposal
              ? { ...currentBrief.proposal, orderId: order.id, status: "accepted" }
              : undefined,
          updatedAt: new Date().toISOString(),
        };
        syncBrief(updatedBrief);
      }

      persistOrders((prev) => mergeOrderLists(prev, [order]));
      mergeThread(thread);
      return { order, thread, brief: updatedBrief };
    },
    [session, services, persistOrders, mergeThread, mergeBrief, syncBrief]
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

  const acceptBriefProposal = useCallback(
    async (
      brief: Brief
    ): Promise<{
      order: MarketplaceOrder;
      thread: ConversationThread;
      brief: Brief;
    } | null> => {
      const proposal = brief.proposal;
      if (!proposal) return null;

      const clientName =
        brief.clientName ||
        proposal.clientName ||
        (session && !session.isGuest && session.name !== proposal.doerName
          ? session.name
          : "Client");
      const acceptedBrief: Brief = {
        ...brief,
        clientName,
        doerName: proposal.doerName,
        proposal: { ...proposal, status: "accepted", clientName },
        updatedAt: new Date().toISOString(),
      };

      const existingOrder = proposal.orderId
        ? ordersRef.current.find((o) => o.id === proposal.orderId)
        : ordersRef.current.find((o) => o.briefId === brief.id);

      if (existingOrder) {
        const updatedOrder =
          existingOrder.status === "proposed"
            ? (await updateOrderStatus(existingOrder.id, "accept_proposal")) ?? {
                ...existingOrder,
                status: "active" as const,
                statusLabel: "In Progress",
              }
            : existingOrder;
        persistOrders((prev) => mergeOrderLists(prev, [updatedOrder]));
        const thread =
          threadsRef.current.find(
            (t) => t.orderId === updatedOrder.id || t.briefId === brief.id
          ) ??
          ({
            id:
              brief.linkedThreadId ??
              `thread-${brief.id.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 28)}-${Date.now().toString(36).slice(-4)}`,
            name: proposal.doerName,
            avatar: ASSETS.avatarLiam,
            clientName,
            clientAvatar: ASSETS.avatarClient,
            statusText: "Brief project thread",
            lastTimestamp: "Just now",
            preview: `Accepted proposal · ${updatedOrder.code}`,
            unread: false,
            unreadBy: null,
            isSpecialist: false,
            orderId: updatedOrder.id,
            briefId: brief.id,
            messages: [
              {
                id: `m-${Date.now().toString(36)}-acc`,
                sender: "me",
                senderRole: "giver",
                senderName: clientName,
                text: `Accepted proposal for "${proposal.title}" ($${proposal.price}, ${proposal.deliveryDays} days). Ready to start.`,
                time: formatNowTime(),
              },
            ],
          } satisfies ConversationThread);
        mergeThread(thread);
        const finalBrief: Brief = {
          ...acceptedBrief,
          linkedOrderId: updatedOrder.id,
          linkedThreadId: thread.id,
        };
        syncBrief(finalBrief);
        return { order: updatedOrder, thread, brief: finalBrief };
      }

      const started = await startProjectFromBrief({
        mode: "start_now",
        briefId: brief.id,
        title: proposal.title,
        price: proposal.price,
        deliveryDays: proposal.deliveryDays,
        sellerName: proposal.doerName,
        clientName,
        milestones: proposal.milestones,
        briefOverride: acceptedBrief,
      });
      if (!started) return null;

      const ensuredThread =
        started.thread ??
        ({
          id: `thread-${brief.id.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 28)}-${Date.now().toString(36).slice(-4)}`,
          name: proposal.doerName,
          avatar: ASSETS.avatarLiam,
          clientName,
          clientAvatar: ASSETS.avatarClient,
          statusText: "Brief project thread",
          lastTimestamp: "Just now",
          preview: `Accepted proposal · ${started.order.code}`,
          unread: false,
          unreadBy: null,
          isSpecialist: false,
          orderId: started.order.id,
          briefId: brief.id,
          messages: [],
        } satisfies ConversationThread);

      const finalBrief: Brief = {
        ...(started.brief ?? acceptedBrief),
        linkedOrderId: started.order.id,
        linkedThreadId: ensuredThread.id,
        proposal: {
          ...proposal,
          orderId: started.order.id,
          status: "accepted",
          clientName,
        },
        updatedAt: new Date().toISOString(),
      };
      syncBrief(finalBrief);
      return { order: started.order, thread: ensuredThread, brief: finalBrief };
    },
    [
      session,
      persistOrders,
      mergeThread,
      startProjectFromBrief,
      syncBrief,
      updateOrderStatus,
    ]
  );

  const sendThreadMessage = useCallback(
    async (
      threadId: string,
      input: {
        text?: string;
        senderRole?: UserRole;
        senderName?: string;
        attachment?: ChatAttachment;
        offer?: {
          title: string;
          price: number;
          deliveryDays: number;
          note?: string;
          briefId?: string;
        };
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
      initialMessage?: string,
      peerNameOverride?: string
    ): Promise<ConversationThread | null> => {
      const resolvedSeller =
        (role === "giver" ? peerNameOverride?.trim() : undefined) ||
        brief.doerName ||
        brief.proposal?.doerName ||
        (role === "doer" && session && !session.isGuest
          ? session.name
          : "Task Doer");
      const resolvedClient =
        (role === "doer" ? peerNameOverride?.trim() : undefined) ||
        brief.clientName ||
        brief.proposal?.clientName ||
        (role === "giver" && session && !session.isGuest
          ? session.name
          : `Client (${brief.title.slice(0, 24)})`);

      const thread = await openSellerChat({
        sellerName: resolvedSeller,
        clientName: resolvedClient,
        briefId: brief.id,
        isSpecialist: false,
        initialMessage,
      });
      if (thread && brief.linkedThreadId !== thread.id) {
        syncBrief({
          ...brief,
          clientName: brief.clientName || (role === "giver" ? resolvedClient : undefined),
          doerName: brief.doerName || (role === "doer" ? resolvedSeller : undefined),
          linkedThreadId: thread.id,
          updatedAt: new Date().toISOString(),
        });
      }
      return thread;
    },
    [openSellerChat, role, session, syncBrief]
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
      acceptBriefProposal,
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
      acceptBriefProposal,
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
