"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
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
import type {
  AppSettings,
  Brief,
  ChatLinkedBrief,
  ConversationThread,
  MarketplaceOrder,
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
  // Data layer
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
  updateOrderStatus: (
    orderId: string,
    action: "approve" | "request_revision" | "update_draft",
    patch?: { note?: string; title?: string; briefGoals?: string }
  ) => Promise<MarketplaceOrder | null>;
  sendThreadMessage: (
    threadId: string,
    input: {
      text: string;
      attachment?: { name: string; size: string };
      offer?: { title: string; price: number; deliveryDays: number };
      linkedBrief?: ChatLinkedBrief;
    }
  ) => Promise<ConversationThread | null>;
  markThreadRead: (threadId: string) => Promise<void>;
  acceptCustomOffer: (
    threadId: string,
    messageId: string
  ) => Promise<MarketplaceOrder | null>;
  openSellerChat: (input: {
    sellerName: string;
    sellerAvatar?: string;
    serviceId?: string;
    initialMessage?: string;
  }) => Promise<ConversationThread | null>;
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

function loadBookmarks(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(BOOKMARKS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveBookmarks(list: string[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(BOOKMARKS_KEY, JSON.stringify(list));
  } catch {
    // ignore quota errors
  }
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
        if (Array.isArray(data.orders)) setOrders(data.orders);
      }
      if (tRes.ok) {
        const data = (await tRes.json()) as { threads?: ConversationThread[] };
        if (Array.isArray(data.threads)) setThreads(data.threads);
      }
    } catch {
      // Fallback already populated from localStorage & seeds
    }
  }, []);

  useEffect(() => {
    const initialSession = loadSession();
    const initialSettings = loadSettings();
    const localBriefs = ensureSeeded();
    const localBookmarks = loadBookmarks();
    applyThemeToDom(initialSettings.theme);

    const id = window.requestAnimationFrame(() => {
      setSessionState(initialSession);
      setSettingsState(initialSettings);
      setBriefs(localBriefs);
      setBookmarks(localBookmarks);
      setAuthReady(true);
      void refreshData();
    });
    return () => window.cancelAnimationFrame(id);
  }, [refreshData]);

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

  const setRole = useCallback((role: UserRole) => {
    const updated = updateUserRole(role);
    if (updated) {
      setSessionState(updated);
    }
  }, []);

  const continueAsGuest = useCallback((role: UserRole = "doer") => {
    const guest = createGuestSession(role);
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

  const restoreBrief = useCallback((brief: Brief, index: number) => {
    restoreDeletedBrief(brief);
    setBriefs((prev) => {
      if (prev.some((b) => b.id === brief.id)) return prev;
      const next = [...prev];
      next.splice(Math.min(index, next.length), 0, brief);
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
      saveBookmarks(next);
      return next;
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
          body: JSON.stringify(input),
        });
        if (!res.ok) return null;
        const data = (await res.json()) as {
          order: MarketplaceOrder;
          thread?: ConversationThread;
        };
        setOrders((prev) => [data.order, ...prev]);
        if (data.thread) {
          setThreads((prev) => {
            const idx = prev.findIndex((t) => t.id === data.thread!.id);
            if (idx >= 0) {
              const next = [...prev];
              next[idx] = data.thread!;
              return next;
            }
            return [data.thread!, ...prev];
          });
        }
        return data.order;
      } catch {
        return null;
      }
    },
    []
  );

  const updateOrderStatus = useCallback(
    async (
      orderId: string,
      action: "approve" | "request_revision" | "update_draft",
      patch?: { note?: string; title?: string; briefGoals?: string }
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
        setOrders((prev) =>
          prev.map((o) => (o.id === data.order.id ? data.order : o))
        );
        if (Array.isArray(data.threads)) {
          setThreads(data.threads);
        }
        return data.order;
      } catch {
        return null;
      }
    },
    []
  );

  const sendThreadMessage = useCallback(
    async (
      threadId: string,
      input: {
        text: string;
        attachment?: { name: string; size: string };
        offer?: { title: string; price: number; deliveryDays: number };
        linkedBrief?: ChatLinkedBrief;
      }
    ): Promise<ConversationThread | null> => {
      try {
        const res = await fetch(
          `/api/threads/${encodeURIComponent(threadId)}/messages`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(input),
          }
        );
        if (!res.ok) return null;
        const data = (await res.json()) as { thread: ConversationThread };
        setThreads((prev) =>
          prev.map((t) => (t.id === data.thread.id ? data.thread : t))
        );
        return data.thread;
      } catch {
        return null;
      }
    },
    []
  );

  const markThreadRead = useCallback(async (threadId: string) => {
    setThreads((prev) =>
      prev.map((t) => (t.id === threadId ? { ...t, unread: false } : t))
    );
    try {
      await fetch(`/api/threads/${encodeURIComponent(threadId)}/messages`, {
        method: "PATCH",
      });
    } catch {
      // ignore
    }
  }, []);

  const acceptCustomOffer = useCallback(
    async (
      threadId: string,
      messageId: string
    ): Promise<MarketplaceOrder | null> => {
      try {
        const res = await fetch(
          `/api/threads/${encodeURIComponent(threadId)}/accept-offer`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ messageId }),
          }
        );
        if (!res.ok) return null;
        const data = (await res.json()) as {
          thread: ConversationThread;
          order: MarketplaceOrder;
        };
        setThreads((prev) =>
          prev.map((t) => (t.id === data.thread.id ? data.thread : t))
        );
        setOrders((prev) =>
          prev.some((o) => o.id === data.order.id)
            ? prev
            : [data.order, ...prev]
        );
        return data.order;
      } catch {
        return null;
      }
    },
    []
  );

  const openSellerChat = useCallback(
    async (input: {
      sellerName: string;
      sellerAvatar?: string;
      serviceId?: string;
      initialMessage?: string;
    }): Promise<ConversationThread | null> => {
      try {
        const res = await fetch("/api/threads", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(input),
        });
        if (!res.ok) return null;
        const data = (await res.json()) as { thread: ConversationThread };
        setThreads((prev) => {
          const idx = prev.findIndex((t) => t.id === data.thread.id);
          if (idx >= 0) {
            const next = [...prev];
            next[idx] = data.thread;
            return next;
          }
          return [data.thread, ...prev];
        });
        return data.thread;
      } catch {
        return null;
      }
    },
    []
  );

  const resetEverything = useCallback(async () => {
    deleteAllLocalData();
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
      }
    } catch {
      setBriefs(ensureSeeded());
      setServices(SEED_SERVICES);
      setOrders(SEED_ORDERS);
      setThreads(SEED_THREADS);
    }
    setBookmarks([]);
    saveBookmarks([]);
    setSessionState(null);
    setSettingsState({ theme: "system" });
    applyThemeToDom("system");
  }, []);

  const unreadCount = useMemo(
    () => threads.filter((t) => t.unread).length,
    [threads]
  );

  const value = useMemo<AppContextValue>(
    () => ({
      session,
      role: session?.role ?? "doer",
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
      updateOrderStatus,
      sendThreadMessage,
      markThreadRead,
      acceptCustomOffer,
      openSellerChat,
      resetEverything,
    }),
    [
      session,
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
      updateOrderStatus,
      sendThreadMessage,
      markThreadRead,
      acceptCustomOffer,
      openSellerChat,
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
