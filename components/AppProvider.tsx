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
import { loadSettings, saveSettings, signInLocalAccount } from "@/lib/storage";
import { SEED_SERVICES } from "@/lib/marketplaceSeed";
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
  OrderStatus,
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

const AUTH_KEY = "briefready_auth_v3";
const ACCOUNT_CERTS_KEY = "briefready_account_certs_v3";
export const LAST_EMAIL_KEY = "briefready_last_email_v3";
const POLL_INTERVAL_MS = 5000;
const FOCUS_DEBOUNCE_MS = 2500;
const MUTATION_GRACE_MS = 1500;

export type OrderUpdateAction =
  | "accept_proposal"
  | "toggle_milestone"
  | "add_milestone"
  | "remove_milestone"
  | "submit_delivery"
  | "approve"
  | "request_revision"
  | "update_draft";

interface StoredAuth {
  session: UserSession;
  token: string;
}

interface AppContextValue {
  session: UserSession | null;
  role: UserRole;
  authReady: boolean;
  setSession: (session: UserSession | null) => void;
  setRole: (role: UserRole) => void;
  signIn: (
    email: string,
    password: string
  ) => Promise<
    | { ok: true; session: UserSession }
    | { ok: false; error: string; code?: string }
  >;
  signUp: (
    name: string,
    email: string,
    password: string,
    role: UserRole
  ) => Promise<{ ok: true; session: UserSession } | { ok: false; error: string }>;
  continueAsGuest: (role?: UserRole) => Promise<UserSession>;
  signOut: () => Promise<void>;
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
  syncBrief: (brief: Brief) => Promise<boolean>;
  removeBrief: (id: string) => Promise<boolean>;
  restoreBrief: (brief: Brief, index: number) => Promise<void>;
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
    thread?: ConversationThread;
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
  let resolved: "light" | "dark" = theme === "light" ? "light" : "dark";
  if (theme === "system") {
    resolved = window.matchMedia("(prefers-color-scheme: light)").matches
      ? "light"
      : "dark";
  }
  root.setAttribute("data-theme", resolved);
}

function userKey(userId: string, suffix: string): string {
  return `briefready_v3:${userId}:${suffix}`;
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

function removeLocalKey(key: string) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(key);
  } catch {
    // ignore
  }
}

function readAccountCert(email: string): string | undefined {
  const map = readLocalJson<Record<string, string>>(ACCOUNT_CERTS_KEY, {});
  return map[email.trim().toLowerCase()];
}

function saveAccountCert(email: string, cert?: string) {
  if (!cert) return;
  const map = readLocalJson<Record<string, string>>(ACCOUNT_CERTS_KEY, {});
  map[email.trim().toLowerCase()] = cert;
  writeLocalJson(ACCOUNT_CERTS_KEY, map);
}

function saveLastEmail(email: string) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(LAST_EMAIL_KEY, email.trim().toLowerCase());
  } catch {
    // ignore
  }
}

function formatNowTime(): string {
  return new Date().toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit",
  });
}

function briefsFingerprint(list: Brief[]): string {
  return list
    .map((b) => `${b.id}:${b.updatedAt}:${b.linkedOrderId ?? ""}:${b.linkedThreadId ?? ""}:${b.assignedDoerId ?? ""}:${b.proposal?.status ?? ""}`)
    .join("|");
}

function ordersFingerprint(list: MarketplaceOrder[]): string {
  return list
    .map(
      (o) =>
        `${o.id}:${o.status}:${o.price}:${o.deliveries?.length ?? 0}:${(o.milestones ?? []).map((m) => (m.done ? "1" : "0")).join("")}:${o.revisionNote ?? ""}`
    )
    .join("|");
}

function threadsFingerprint(list: ConversationThread[]): string {
  return list
    .map(
      (t) =>
        `${t.id}:${t.messages.length}:${t.unread ? 1 : 0}:${t.unreadBy ?? ""}:${t.orderId ?? ""}:${t.preview}`
    )
    .join("|");
}

const ORDER_STATUS_RANK: Record<OrderStatus, number> = {
  draft: 0,
  proposed: 1,
  active: 2,
  review: 3,
  completed: 4,
};

function mergeClientBriefs(
  remote: Brief[],
  local: Brief[],
  userId: string,
  deletedIds: Set<string>
): { merged: Brief[]; missingForServer: Brief[] } {
  const remoteById = new Map(remote.map((b) => [b.id, b]));
  const mergedMap = new Map(remote.map((b) => [b.id, b]));
  const missingForServer: Brief[] = [];

  for (const b of local) {
    if (b.isDemo || deletedIds.has(b.id)) continue;
    const isParticipant =
      b.ownerId === userId ||
      b.giverId === userId ||
      b.assignedDoerId === userId;
    if (!isParticipant) continue;

    const r = remoteById.get(b.id);
    if (!r) {
      mergedMap.set(b.id, b);
      missingForServer.push(b);
    } else if ((b.updatedAt || "") > (r.updatedAt || "")) {
      mergedMap.set(b.id, b);
      missingForServer.push(b);
    }
  }

  const merged = Array.from(mergedMap.values()).sort((a, b) =>
    (b.updatedAt || "").localeCompare(a.updatedAt || "")
  );
  return { merged, missingForServer };
}

function mergeClientOrders(
  remote: MarketplaceOrder[],
  local: MarketplaceOrder[],
  userId: string
): { merged: MarketplaceOrder[]; missingForServer: MarketplaceOrder[] } {
  const remoteById = new Map(remote.map((o) => [o.id, o]));
  const mergedMap = new Map(remote.map((o) => [o.id, o]));
  const missingForServer: MarketplaceOrder[] = [];

  for (const o of local) {
    if (o.isDemo) continue;
    if (o.giverId !== userId && o.doerId !== userId) continue;

    const r = remoteById.get(o.id);
    if (!r) {
      mergedMap.set(o.id, o);
      missingForServer.push(o);
    } else {
      const localRank = ORDER_STATUS_RANK[o.status] ?? 0;
      const remoteRank = ORDER_STATUS_RANK[r.status] ?? 0;
      const localDeliv = o.deliveries?.length ?? 0;
      const remoteDeliv = r.deliveries?.length ?? 0;
      if (localRank > remoteRank || localDeliv > remoteDeliv) {
        mergedMap.set(o.id, o);
        missingForServer.push(o);
      }
    }
  }

  return { merged: Array.from(mergedMap.values()), missingForServer };
}

function mergeClientThreads(
  remote: ConversationThread[],
  local: ConversationThread[],
  userId: string
): { merged: ConversationThread[]; missingForServer: ConversationThread[] } {
  const remoteById = new Map(remote.map((t) => [t.id, t]));
  const mergedMap = new Map(remote.map((t) => [t.id, t]));
  const missingForServer: ConversationThread[] = [];

  for (const t of local) {
    if (t.isDemo) continue;
    const isParticipant = Boolean(
      t.participantIds?.includes(userId) ||
        t.giverId === userId ||
        t.doerId === userId
    );
    if (!isParticipant) continue;

    const r = remoteById.get(t.id);
    if (!r) {
      mergedMap.set(t.id, t);
      missingForServer.push(t);
    } else {
      const remoteMsgIds = new Set(r.messages.map((m) => m.id));
      const extraMsgs = t.messages.filter((m) => !remoteMsgIds.has(m.id));
      let hasNewerOfferState = false;
      const mergedMessages = r.messages.map((rm) => {
        if (!rm.offer) return rm;
        const lm = t.messages.find((m) => m.id === rm.id);
        if (
          lm?.offer &&
          (lm.offer.status === "accepted" || lm.offer.status === "declined") &&
          lm.offer.status !== rm.offer.status
        ) {
          hasNewerOfferState = true;
          return { ...rm, offer: { ...rm.offer, ...lm.offer } };
        }
        return rm;
      });
      if (extraMsgs.length > 0 || hasNewerOfferState) {
        const unioned: ConversationThread = {
          ...r,
          orderId: r.orderId ?? t.orderId,
          briefId: r.briefId ?? t.briefId,
          participantIds: Array.from(
            new Set([...(r.participantIds ?? []), ...(t.participantIds ?? [])])
          ),
          messages: [...mergedMessages, ...extraMsgs],
        };
        mergedMap.set(t.id, unioned);
        missingForServer.push(unioned);
      }
    }
  }

  return { merged: Array.from(mergedMap.values()), missingForServer };
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [session, setSessionState] = useState<UserSession | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [settings, setSettingsState] = useState<AppSettings>({ theme: "dark" });
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const [briefs, setBriefs] = useState<Brief[]>([]);
  const [services, setServices] = useState<ServiceItem[]>(SEED_SERVICES);
  const [orders, setOrders] = useState<MarketplaceOrder[]>([]);
  const [threads, setThreads] = useState<ConversationThread[]>([]);
  const [bookmarks, setBookmarks] = useState<string[]>([]);
  const [commandOpen, setCommandOpen] = useState(false);

  const sessionRef = useRef<UserSession | null>(null);
  const tokenRef = useRef<string | null>(null);
  const authEpochRef = useRef(0);
  const lastRevRef = useRef<number>(-1);
  const pollInFlightRef = useRef(false);
  const lastFocusSyncRef = useRef(0);
  const pendingMutationsRef = useRef(0);
  const lastMutationAtRef = useRef(0);
  const deletedBriefIdsRef = useRef<Set<string>>(new Set());
  const lastHydrateFpRef = useRef("");

  const briefsFpRef = useRef("");
  const ordersFpRef = useRef("");
  const threadsFpRef = useRef("");
  const threadsRef = useRef<ConversationThread[]>([]);
  const briefsRef = useRef<Brief[]>([]);
  const ordersRef = useRef<MarketplaceOrder[]>([]);

  const role: UserRole = session?.role ?? "doer";

  const authHeaders = useCallback((extra?: Record<string, string>): HeadersInit => {
    const h: Record<string, string> = { ...(extra ?? {}) };
    if (tokenRef.current) {
      h.Authorization = `Bearer ${tokenRef.current}`;
    }
    return h;
  }, []);

  const markMutationStart = useCallback(() => {
    pendingMutationsRef.current += 1;
    lastMutationAtRef.current = Date.now();
  }, []);

  const markMutationEnd = useCallback(() => {
    pendingMutationsRef.current = Math.max(0, pendingMutationsRef.current - 1);
    lastMutationAtRef.current = Date.now();
  }, []);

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

  const applyBriefsIfChanged = useCallback((next: Brief[], userId?: string) => {
    const fp = briefsFingerprint(next);
    if (fp === briefsFpRef.current) return;
    briefsFpRef.current = fp;
    briefsRef.current = next;
    setBriefs(next);
    const uid = userId ?? sessionRef.current?.id;
    if (uid) writeLocalJson(userKey(uid, "briefs"), next);
  }, []);

  const applyOrdersIfChanged = useCallback(
    (next: MarketplaceOrder[], userId?: string) => {
      const fp = ordersFingerprint(next);
      if (fp === ordersFpRef.current) return;
      ordersFpRef.current = fp;
      ordersRef.current = next;
      setOrders(next);
      const uid = userId ?? sessionRef.current?.id;
      if (uid) writeLocalJson(userKey(uid, "orders"), next);
    },
    []
  );

  const applyThreadsIfChanged = useCallback(
    (next: ConversationThread[], userId?: string) => {
      const fp = threadsFingerprint(next);
      if (fp === threadsFpRef.current) return;
      threadsFpRef.current = fp;
      threadsRef.current = next;
      setThreads(next);
      const uid = userId ?? sessionRef.current?.id;
      if (uid) writeLocalJson(userKey(uid, "threads"), next);
    },
    []
  );

  const clearInMemoryUserData = useCallback(() => {
    lastRevRef.current = -1;
    lastHydrateFpRef.current = "";
    briefsFpRef.current = "";
    ordersFpRef.current = "";
    threadsFpRef.current = "";
    briefsRef.current = [];
    ordersRef.current = [];
    threadsRef.current = [];
    setBriefs([]);
    setOrders([]);
    setThreads([]);
    setBookmarks([]);
  }, []);

  const loadUserCache = useCallback((userId: string) => {
    const cachedBriefs = readLocalJson<Brief[]>(userKey(userId, "briefs"), []);
    const cachedOrders = readLocalJson<MarketplaceOrder[]>(
      userKey(userId, "orders"),
      []
    );
    const cachedThreads = readLocalJson<ConversationThread[]>(
      userKey(userId, "threads"),
      []
    );
    const cachedBookmarks = readLocalJson<string[]>(
      userKey(userId, "bookmarks"),
      []
    );
    briefsFpRef.current = briefsFingerprint(cachedBriefs);
    ordersFpRef.current = ordersFingerprint(cachedOrders);
    threadsFpRef.current = threadsFingerprint(cachedThreads);
    briefsRef.current = cachedBriefs;
    ordersRef.current = cachedOrders;
    threadsRef.current = cachedThreads;
    setBriefs(cachedBriefs);
    setOrders(cachedOrders);
    setThreads(cachedThreads);
    setBookmarks(cachedBookmarks);
  }, []);

  const applyAuthenticatedSession = useCallback(
    (nextSession: UserSession, token?: string) => {
      const effectiveToken = token ?? nextSession.token ?? tokenRef.current;
      const cleanSession: UserSession = {
        id: nextSession.id,
        email: nextSession.email,
        name: nextSession.name,
        role: nextSession.role,
        isGuest: nextSession.isGuest,
        token: effectiveToken ?? undefined,
        signedInAt: nextSession.signedInAt,
      };
      const prevUserId = sessionRef.current?.id;
      sessionRef.current = cleanSession;
      if (effectiveToken) {
        tokenRef.current = effectiveToken;
        writeLocalJson(AUTH_KEY, {
          session: cleanSession,
          token: effectiveToken,
        } satisfies StoredAuth);
      }
      setSessionState(cleanSession);

      if (prevUserId !== cleanSession.id) {
        lastRevRef.current = -1;
        loadUserCache(cleanSession.id);
      }
    },
    [loadUserCache]
  );

  const syncNow = useCallback(
    async (force = false) => {
      if (!sessionRef.current || !tokenRef.current) return;
      if (pollInFlightRef.current) return;
      if (
        !force &&
        (pendingMutationsRef.current > 0 ||
          Date.now() - lastMutationAtRef.current < MUTATION_GRACE_MS)
      ) {
        return;
      }

      pollInFlightRef.current = true;
      const targetUserId = sessionRef.current.id;
      try {
        const revParam = force ? -1 : lastRevRef.current;
        const res = await fetch(`/api/sync?rev=${encodeURIComponent(String(revParam))}`, {
          cache: "no-store",
          headers: authHeaders(),
        });
        // Never forcibly sign out an active user from a background poll
        if (!res.ok) return;
        const data = (await res.json()) as {
          unchanged?: boolean;
          rev?: number;
          briefs?: Brief[];
          orders?: MarketplaceOrder[];
          threads?: ConversationThread[];
        };
        if (sessionRef.current?.id !== targetUserId) return;
        if (pendingMutationsRef.current > 0 && !force) return;

        if (typeof data.rev === "number") {
          lastRevRef.current = data.rev;
        }
        if (data.unchanged) return;

        const missingBriefs: Brief[] = [];
        const missingOrders: MarketplaceOrder[] = [];
        const missingThreads: ConversationThread[] = [];

        if (Array.isArray(data.briefs)) {
          const { merged, missingForServer } = mergeClientBriefs(
            data.briefs,
            briefsRef.current,
            targetUserId,
            deletedBriefIdsRef.current
          );
          missingBriefs.push(...missingForServer);
          applyBriefsIfChanged(merged, targetUserId);
        }
        if (Array.isArray(data.orders)) {
          const { merged, missingForServer } = mergeClientOrders(
            data.orders,
            ordersRef.current,
            targetUserId
          );
          missingOrders.push(...missingForServer);
          applyOrdersIfChanged(merged, targetUserId);
        }
        if (Array.isArray(data.threads)) {
          const { merged, missingForServer } = mergeClientThreads(
            data.threads,
            threadsRef.current,
            targetUserId
          );
          missingThreads.push(...missingForServer);
          applyThreadsIfChanged(merged, targetUserId);
        }

        // Silently re-hydrate any local briefs, orders, or threads missing on a cold serverless Lambda
        if (
          missingBriefs.length > 0 ||
          missingOrders.length > 0 ||
          missingThreads.length > 0
        ) {
          const hydrateFp = `${briefsFingerprint(missingBriefs)}#${ordersFingerprint(
            missingOrders
          )}#${threadsFingerprint(missingThreads)}`;
          if (hydrateFp !== lastHydrateFpRef.current) {
            lastHydrateFpRef.current = hydrateFp;
            void fetch("/api/sync", {
              method: "POST",
              headers: authHeaders({ "Content-Type": "application/json" }),
              body: JSON.stringify({
                briefs: missingBriefs,
                orders: missingOrders,
                threads: missingThreads,
              }),
            })
              .then(async (r) => {
                if (!r.ok) return;
                const hydrated = (await r.json()) as {
                  rev?: number;
                  briefs?: Brief[];
                  orders?: MarketplaceOrder[];
                  threads?: ConversationThread[];
                };
                if (
                  sessionRef.current?.id !== targetUserId ||
                  pendingMutationsRef.current > 0
                ) {
                  return;
                }
                if (typeof hydrated.rev === "number") {
                  lastRevRef.current = hydrated.rev;
                }
                if (Array.isArray(hydrated.briefs)) {
                  const res = mergeClientBriefs(
                    hydrated.briefs,
                    briefsRef.current,
                    targetUserId,
                    deletedBriefIdsRef.current
                  );
                  applyBriefsIfChanged(res.merged, targetUserId);
                }
                if (Array.isArray(hydrated.orders)) {
                  const res = mergeClientOrders(
                    hydrated.orders,
                    ordersRef.current,
                    targetUserId
                  );
                  applyOrdersIfChanged(res.merged, targetUserId);
                }
                if (Array.isArray(hydrated.threads)) {
                  const res = mergeClientThreads(
                    hydrated.threads,
                    threadsRef.current,
                    targetUserId
                  );
                  applyThreadsIfChanged(res.merged, targetUserId);
                }
              })
              .catch(() => {
                lastHydrateFpRef.current = "";
              });
          }
        }
      } catch {
        // Silent transient network failure
      } finally {
        pollInFlightRef.current = false;
      }
    },
    [
      authHeaders,
      applyBriefsIfChanged,
      applyOrdersIfChanged,
      applyThreadsIfChanged,
    ]
  );

  const refreshData = useCallback(async () => {
    try {
      const sRes = await fetch("/api/services", { cache: "no-store" });
      if (sRes.ok) {
        const data = (await sRes.json()) as { services?: ServiceItem[] };
        if (Array.isArray(data.services)) setServices(data.services);
      }
    } catch {
      // Seed services already loaded
    }
    if (sessionRef.current && tokenRef.current) {
      await syncNow(true);
    }
  }, [syncNow]);

  // Initial bootstrap: restore settings and local session instantly, verify quietly in background
  useEffect(() => {
    const initialSettings = loadSettings();
    applyThemeToDom(initialSettings.theme);

    const storedAuth = readLocalJson<StoredAuth | null>(AUTH_KEY, null);
    const mountEpoch = authEpochRef.current;

    let cancelled = false;
    const frame = window.requestAnimationFrame(() => {
      if (cancelled || mountEpoch !== authEpochRef.current) return;
      setSettingsState(initialSettings);

      if (storedAuth?.session && storedAuth.token) {
        const hydratedSession: UserSession = {
          ...storedAuth.session,
          token: storedAuth.token,
        };
        sessionRef.current = hydratedSession;
        tokenRef.current = storedAuth.token;
        setSessionState(hydratedSession);
        loadUserCache(hydratedSession.id);
      }
      // Mark authReady immediately so returning users never wait on network or flicker
      setAuthReady(true);

      const headers: Record<string, string> = {};
      if (storedAuth?.token) {
        headers.Authorization = `Bearer ${storedAuth.token}`;
      }

      void fetch("/api/services", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((svcData) => {
          if (cancelled) return;
          if (svcData && Array.isArray(svcData.services)) {
            setServices(svcData.services);
          }
        })
        .catch(() => {});

      if (storedAuth?.token) {
        void fetch("/api/auth/me", { cache: "no-store", headers })
          .then((r) => (r.ok ? r.json() : null))
          .then((meData) => {
            if (cancelled || mountEpoch !== authEpochRef.current) return;
            if (meData && meData.session) {
              applyAuthenticatedSession(meData.session, meData.session.token);
              void syncNow(true);
            }
            // Never wipe storedAuth on transient/cold-start responses; user explicitly signs out
          })
          .catch(() => {});
      }
    });

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(frame);
    };
  }, [applyAuthenticatedSession, loadUserCache, syncNow]);

  // Revision-gated background sync (ONLY when signed in & tab visible)
  useEffect(() => {
    if (!session) return;
    const onFocus = () => {
      if (Date.now() - lastFocusSyncRef.current < FOCUS_DEBOUNCE_MS) return;
      lastFocusSyncRef.current = Date.now();
      void syncNow(false);
    };
    window.addEventListener("focus", onFocus);
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void syncNow(false);
      }
    }, POLL_INTERVAL_MS);
    return () => {
      window.removeEventListener("focus", onFocus);
      window.clearInterval(interval);
    };
  }, [session, syncNow]);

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

  const setSession = useCallback(
    (next: UserSession | null) => {
      authEpochRef.current += 1;
      if (!next) {
        sessionRef.current = null;
        tokenRef.current = null;
        removeLocalKey(AUTH_KEY);
        setSessionState(null);
        clearInMemoryUserData();
        return;
      }
      applyAuthenticatedSession(next, next.token);
      void syncNow(true);
    },
    [applyAuthenticatedSession, clearInMemoryUserData, syncNow]
  );

  const signIn = useCallback(
    async (
      email: string,
      password: string
    ): Promise<
      | { ok: true; session: UserSession }
      | { ok: false; error: string; code?: string }
    > => {
      const cleanEmail = email.trim().toLowerCase();
      const accountCert = readAccountCert(cleanEmail);
      try {
        const res = await fetch("/api/auth/signin", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: cleanEmail, password, accountCert }),
        });
        const data = (await res.json()) as {
          session?: UserSession;
          token?: string;
          accountCert?: string;
          error?: string;
          code?: string;
        };

        if (res.ok && data.session && data.token) {
          authEpochRef.current += 1;
          saveAccountCert(cleanEmail, data.accountCert);
          saveLastEmail(cleanEmail);
          clearInMemoryUserData();
          applyAuthenticatedSession(data.session, data.token);
          await syncNow(true);
          return { ok: true, session: data.session };
        }

        // Seamless migration for legacy local-only browser accounts
        if (data.code === "USER_NOT_FOUND") {
          const legacy = await signInLocalAccount(cleanEmail, password);
          if (legacy.ok) {
            const migrateRes = await fetch("/api/auth/signup", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                name: legacy.session.name,
                email: cleanEmail,
                password,
                role: legacy.session.role,
              }),
            });
            const migrated = (await migrateRes.json()) as {
              session?: UserSession;
              token?: string;
              accountCert?: string;
            };
            if (migrateRes.ok && migrated.session && migrated.token) {
              authEpochRef.current += 1;
              saveAccountCert(cleanEmail, migrated.accountCert);
              saveLastEmail(cleanEmail);
              clearInMemoryUserData();
              applyAuthenticatedSession(migrated.session, migrated.token);
              await syncNow(true);
              return { ok: true, session: migrated.session };
            }
          }
        }

        return {
          ok: false,
          error: data.error ?? "Incorrect email or password.",
          code: data.code,
        };
      } catch {
        return { ok: false, error: "Network error. Please try again." };
      }
    },
    [applyAuthenticatedSession, clearInMemoryUserData, syncNow]
  );

  const signUp = useCallback(
    async (
      name: string,
      email: string,
      password: string,
      nextRole: UserRole
    ): Promise<{ ok: true; session: UserSession } | { ok: false; error: string }> => {
      const cleanEmail = email.trim().toLowerCase();
      try {
        const res = await fetch("/api/auth/signup", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name, email: cleanEmail, password, role: nextRole }),
        });
        const data = (await res.json()) as {
          session?: UserSession;
          token?: string;
          accountCert?: string;
          error?: string;
        };
        if (!res.ok || !data.session || !data.token) {
          return { ok: false, error: data.error ?? "Could not create account." };
        }
        authEpochRef.current += 1;
        saveAccountCert(cleanEmail, data.accountCert);
        saveLastEmail(cleanEmail);
        clearInMemoryUserData();
        applyAuthenticatedSession(data.session, data.token);
        await syncNow(true);
        return { ok: true, session: data.session };
      } catch {
        return { ok: false, error: "Network error. Please try again." };
      }
    },
    [applyAuthenticatedSession, clearInMemoryUserData, syncNow]
  );

  const continueAsGuest = useCallback(
    async (nextRole: UserRole = "doer"): Promise<UserSession> => {
      const existingGuestId =
        sessionRef.current?.isGuest ? sessionRef.current.id : undefined;
      try {
        const res = await fetch("/api/auth/guest", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ role: nextRole, existingGuestId }),
        });
        if (res.ok) {
          const data = (await res.json()) as {
            session: UserSession;
            token: string;
          };
          authEpochRef.current += 1;
          clearInMemoryUserData();
          applyAuthenticatedSession(data.session, data.token);
          await syncNow(true);
          return data.session;
        }
      } catch {
        // Fallback below
      }
      authEpochRef.current += 1;
      const fallback: UserSession = {
        id: existingGuestId ?? `guest-${Date.now().toString(36)}`,
        email: "guest@local",
        name: "Guest",
        role: nextRole,
        isGuest: true,
        signedInAt: new Date().toISOString(),
      };
      setSessionState(fallback);
      sessionRef.current = fallback;
      return fallback;
    },
    [applyAuthenticatedSession, clearInMemoryUserData, syncNow]
  );

  // Registered accounts keep a fixed role; only guests can toggle role
  const setRole = useCallback(
    (nextRole: UserRole) => {
      if (!sessionRef.current?.isGuest) {
        return;
      }
      void continueAsGuest(nextRole);
    },
    [continueAsGuest]
  );

  const signOut = useCallback(async () => {
    authEpochRef.current += 1;
    try {
      await fetch("/api/auth/signout", { method: "POST" });
    } catch {
      // Ignore network errors on sign out
    }
    sessionRef.current = null;
    tokenRef.current = null;
    removeLocalKey(AUTH_KEY);
    setSessionState(null);
    clearInMemoryUserData();
  }, [clearInMemoryUserData]);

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

  const syncBrief = useCallback(
    async (brief: Brief): Promise<boolean> => {
      if (!sessionRef.current) return false;
      deletedBriefIdsRef.current.delete(brief.id);
      const stamped: Brief = {
        ...brief,
        ownerId: brief.ownerId ?? sessionRef.current.id,
        ownerRole: brief.ownerRole ?? brief.roleOrigin ?? sessionRef.current.role,
        giverId:
          brief.giverId ??
          ((brief.ownerRole ?? brief.roleOrigin ?? sessionRef.current.role) === "giver"
            ? brief.ownerId ?? sessionRef.current.id
            : undefined),
        updatedAt: new Date().toISOString(),
      };

      const prevBriefs = briefsRef.current;
      const idx = prevBriefs.findIndex((b) => b.id === stamped.id);
      const optimistic =
        idx >= 0
          ? prevBriefs.map((b, i) => (i === idx ? stamped : b))
          : [stamped, ...prevBriefs];
      applyBriefsIfChanged(optimistic);

      markMutationStart();
      try {
        const res = await fetch(`/api/briefs/${encodeURIComponent(stamped.id)}`, {
          method: "PUT",
          headers: authHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify(stamped),
        });
        if (!res.ok) {
          const data = (await res.json().catch(() => ({}))) as { error?: string };
          applyBriefsIfChanged(prevBriefs);
          showToast(data.error ?? "Could not save brief", "warning");
          return false;
        }
        const data = (await res.json()) as { brief: Brief; rev?: number };
        if (typeof data.rev === "number") lastRevRef.current = data.rev;
        const latest = briefsRef.current;
        const nextList = latest.some((b) => b.id === data.brief.id)
          ? latest.map((b) => (b.id === data.brief.id ? data.brief : b))
          : [data.brief, ...latest];
        applyBriefsIfChanged(nextList);
        return true;
      } catch {
        return false;
      } finally {
        markMutationEnd();
      }
    },
    [authHeaders, applyBriefsIfChanged, markMutationStart, markMutationEnd, showToast]
  );

  const removeBrief = useCallback(
    async (id: string): Promise<boolean> => {
      deletedBriefIdsRef.current.add(id);
      const prevBriefs = briefsRef.current;
      applyBriefsIfChanged(prevBriefs.filter((b) => b.id !== id));

      markMutationStart();
      try {
        const res = await fetch(`/api/briefs/${encodeURIComponent(id)}`, {
          method: "DELETE",
          headers: authHeaders(),
        });
        if (!res.ok) {
          const data = (await res.json().catch(() => ({}))) as { error?: string };
          applyBriefsIfChanged(prevBriefs);
          showToast(data.error ?? "Could not delete brief", "warning");
          return false;
        }
        const data = (await res.json().catch(() => ({}))) as { rev?: number };
        if (typeof data.rev === "number") lastRevRef.current = data.rev;
        return true;
      } catch {
        applyBriefsIfChanged(prevBriefs);
        return false;
      } finally {
        markMutationEnd();
      }
    },
    [authHeaders, applyBriefsIfChanged, markMutationStart, markMutationEnd, showToast]
  );

  const restoreBrief = useCallback(
    async (brief: Brief) => {
      await syncBrief(brief);
    },
    [syncBrief]
  );

  const toggleBookmark = useCallback((serviceId: string) => {
    setBookmarks((prev) => {
      const next = prev.includes(serviceId)
        ? prev.filter((id) => id !== serviceId)
        : [...prev, serviceId];
      if (sessionRef.current) {
        writeLocalJson(userKey(sessionRef.current.id, "bookmarks"), next);
      }
      return next;
    });
  }, []);

  const mergeThread = useCallback(
    (thread: ConversationThread) => {
      const cur = threadsRef.current;
      const idx = cur.findIndex((t) => t.id === thread.id);
      const next =
        idx >= 0 ? cur.map((t, i) => (i === idx ? thread : t)) : [thread, ...cur];
      applyThreadsIfChanged(next);
    },
    [applyThreadsIfChanged]
  );

  const mergeBrief = useCallback(
    (brief: Brief) => {
      const cur = briefsRef.current;
      const idx = cur.findIndex((b) => b.id === brief.id);
      const next =
        idx >= 0 ? cur.map((b, i) => (i === idx ? brief : b)) : [brief, ...cur];
      applyBriefsIfChanged(next);
    },
    [applyBriefsIfChanged]
  );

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
      markMutationStart();
      try {
        const res = await fetch("/api/orders", {
          method: "POST",
          headers: authHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify({
            mode: "checkout",
            clientName: session?.name || "Client",
            ...input,
          }),
        });
        const data = (await res.json()) as {
          order?: MarketplaceOrder;
          thread?: ConversationThread;
          brief?: Brief;
          rev?: number;
          error?: string;
        };
        if (!res.ok || !data.order) {
          showToast(data.error ?? "Could not create order", "warning");
          return null;
        }
        if (typeof data.rev === "number") lastRevRef.current = data.rev;
        applyOrdersIfChanged([data.order, ...ordersRef.current.filter((o) => o.id !== data.order!.id)]);
        if (data.thread) mergeThread(data.thread);
        if (data.brief) mergeBrief(data.brief);
        return data.order;
      } catch {
        return null;
      } finally {
        markMutationEnd();
      }
    },
    [
      session,
      authHeaders,
      applyOrdersIfChanged,
      mergeThread,
      mergeBrief,
      markMutationStart,
      markMutationEnd,
      showToast,
    ]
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
        (session?.isGuest ? "Task Doer" : session?.name || "Task Doer");
      const clientName =
        input.clientName?.trim() || currentBrief?.clientName || "Client";

      markMutationStart();
      try {
        const res = await fetch("/api/orders", {
          method: "POST",
          headers: authHeaders({ "Content-Type": "application/json" }),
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
        const data = (await res.json()) as {
          order?: MarketplaceOrder;
          thread?: ConversationThread;
          brief?: Brief;
          rev?: number;
          error?: string;
        };
        if (!res.ok || !data.order) {
          showToast(data.error ?? "Could not start project", "warning");
          return null;
        }
        if (typeof data.rev === "number") lastRevRef.current = data.rev;
        applyOrdersIfChanged([
          data.order,
          ...ordersRef.current.filter((o) => o.id !== data.order!.id),
        ]);
        if (data.thread) mergeThread(data.thread);
        if (data.brief) mergeBrief(data.brief);
        return { order: data.order, thread: data.thread, brief: data.brief };
      } catch {
        showToast("Network error — try again", "error");
        return null;
      } finally {
        markMutationEnd();
      }
    },
    [
      session,
      authHeaders,
      applyOrdersIfChanged,
      mergeThread,
      mergeBrief,
      markMutationStart,
      markMutationEnd,
      showToast,
    ]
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
      markMutationStart();
      const orderSnapshot = ordersRef.current.find((o) => o.id === orderId);
      const briefSnapshot = orderSnapshot?.briefId
        ? briefsRef.current.find((b) => b.id === orderSnapshot.briefId)
        : undefined;
      try {
        const res = await fetch(`/api/orders/${encodeURIComponent(orderId)}`, {
          method: "PATCH",
          headers: authHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify({
            action,
            ...patch,
            orderSnapshot,
            briefSnapshot,
          }),
        });
        const data = (await res.json()) as {
          order?: MarketplaceOrder;
          threads?: ConversationThread[];
          brief?: Brief;
          rev?: number;
          error?: string;
        };
        if (!res.ok || !data.order) {
          showToast(data.error ?? "Action not permitted", "warning");
          return null;
        }
        if (typeof data.rev === "number") lastRevRef.current = data.rev;
        const existsLocally = ordersRef.current.some(
          (o) => o.id === data.order!.id
        );
        applyOrdersIfChanged(
          existsLocally
            ? ordersRef.current.map((o) =>
                o.id === data.order!.id ? data.order! : o
              )
            : [data.order!, ...ordersRef.current]
        );
        if (Array.isArray(data.threads)) {
          applyThreadsIfChanged(data.threads);
        }
        if (data.brief) {
          mergeBrief(data.brief);
        }
        return data.order;
      } catch {
        return null;
      } finally {
        markMutationEnd();
      }
    },
    [
      authHeaders,
      applyOrdersIfChanged,
      applyThreadsIfChanged,
      mergeBrief,
      markMutationStart,
      markMutationEnd,
      showToast,
    ]
  );

  const acceptBriefProposal = useCallback(
    async (
      brief: Brief
    ): Promise<{
      order: MarketplaceOrder;
      thread?: ConversationThread;
      brief: Brief;
    } | null> => {
      const proposal = brief.proposal;
      if (!proposal) return null;

      const existingOrder = proposal.orderId
        ? ordersRef.current.find((o) => o.id === proposal.orderId)
        : ordersRef.current.find(
            (o) => o.briefId === brief.id && o.status === "proposed"
          );

      if (existingOrder) {
        const updated = await updateOrderStatus(existingOrder.id, "accept_proposal");
        if (!updated) return null;
        const thread = threadsRef.current.find(
          (t) => t.orderId === updated.id || t.briefId === brief.id
        );
        const latestBrief =
          briefsRef.current.find((b) => b.id === brief.id) ?? {
            ...brief,
            linkedOrderId: updated.id,
            assignedDoerId: updated.doerId,
            doerName: updated.sellerName,
            proposal: { ...proposal, status: "accepted" as const },
          };
        return { order: updated, thread, brief: latestBrief };
      }

      const clientName =
        brief.clientName ||
        proposal.clientName ||
        (session && !session.isGuest && session.name !== proposal.doerName
          ? session.name
          : "Client");

      const started = await startProjectFromBrief({
        mode: "start_now",
        briefId: brief.id,
        title: proposal.title,
        price: proposal.price,
        deliveryDays: proposal.deliveryDays,
        sellerName: proposal.doerName,
        clientName,
        milestones: proposal.milestones,
        briefOverride: {
          ...brief,
          clientName,
          proposal: { ...proposal, status: "accepted", clientName },
        },
      });
      if (!started) return null;
      return {
        order: started.order,
        thread: started.thread,
        brief: started.brief ?? brief,
      };
    },
    [session, updateOrderStatus, startProjectFromBrief]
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
      const currentUser = sessionRef.current;
      if (!currentUser) return null;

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

      const optimisticMessage: ChatMessage = {
        id: clientMessageId,
        sender: currentUser.role === "giver" ? "me" : "them",
        senderId: currentUser.id,
        senderRole: currentUser.role,
        senderName: currentUser.name,
        text: fallbackText,
        time: formatNowTime(),
        attachment: input.attachment,
        offer: input.offer
          ? {
              id: `offer-${Date.now().toString(36)}`,
              title: input.offer.title,
              price: input.offer.price,
              deliveryDays: input.offer.deliveryDays,
              note: input.offer.note,
              status: "pending",
              accepted: false,
              briefId: input.offer.briefId ?? existingThread?.briefId,
            }
          : undefined,
        linkedBrief: input.linkedBrief,
        delivery: input.delivery,
        questionsCard: input.questionsCard,
      };

      const prevThreads = threadsRef.current;
      if (existingThread) {
        mergeThread({
          ...existingThread,
          messages: [...existingThread.messages, optimisticMessage],
          preview: fallbackText.slice(0, 64),
          lastTimestamp: "Just now",
          unread: false,
          unreadBy: null,
        });
      }

      markMutationStart();
      try {
        const res = await fetch(
          `/api/threads/${encodeURIComponent(threadId)}/messages`,
          {
            method: "POST",
            headers: authHeaders({ "Content-Type": "application/json" }),
            body: JSON.stringify({
              ...input,
              clientMessageId,
              text: fallbackText,
              fullThreadSnapshot: existingThread,
            }),
          }
        );
        const data = (await res.json()) as {
          thread?: ConversationThread;
          rev?: number;
          error?: string;
        };
        if (!res.ok || !data.thread) {
          applyThreadsIfChanged(prevThreads);
          showToast(data.error ?? "Could not send message", "warning");
          return null;
        }
        if (typeof data.rev === "number") lastRevRef.current = data.rev;
        mergeThread(data.thread);
        return data.thread;
      } catch {
        applyThreadsIfChanged(prevThreads);
        return null;
      } finally {
        markMutationEnd();
      }
    },
    [authHeaders, applyThreadsIfChanged, mergeThread, markMutationStart, markMutationEnd, showToast]
  );

  const markThreadRead = useCallback(
    async (threadId: string) => {
      const target = threadsRef.current.find((t) => t.id === threadId);
      if (!target || !target.unread) return;
      mergeThread({ ...target, unread: false, unreadBy: null });
      try {
        const res = await fetch(
          `/api/threads/${encodeURIComponent(threadId)}/messages`,
          { method: "PATCH", headers: authHeaders() }
        );
        if (res.ok) {
          const data = (await res.json()) as { rev?: number };
          if (typeof data.rev === "number") lastRevRef.current = data.rev;
        }
      } catch {
        // ignore
      }
    },
    [authHeaders, mergeThread]
  );

  const respondToOffer = useCallback(
    async (
      threadId: string,
      messageId: string,
      action: "accept" | "decline"
    ): Promise<{ thread: ConversationThread; order?: MarketplaceOrder } | null> => {
      markMutationStart();
      const fullThreadSnapshot = threadsRef.current.find(
        (t) => t.id === threadId
      );
      try {
        const res = await fetch(
          `/api/threads/${encodeURIComponent(threadId)}/accept-offer`,
          {
            method: "POST",
            headers: authHeaders({ "Content-Type": "application/json" }),
            body: JSON.stringify({ messageId, action, fullThreadSnapshot }),
          }
        );
        const data = (await res.json()) as {
          thread?: ConversationThread;
          order?: MarketplaceOrder;
          brief?: Brief;
          rev?: number;
          error?: string;
        };
        if (!res.ok || !data.thread) {
          showToast(data.error ?? "Could not respond to offer", "warning");
          return null;
        }
        if (typeof data.rev === "number") lastRevRef.current = data.rev;
        mergeThread(data.thread);
        if (data.order) {
          applyOrdersIfChanged([
            data.order,
            ...ordersRef.current.filter((o) => o.id !== data.order!.id),
          ]);
        }
        if (data.brief) mergeBrief(data.brief);
        return { thread: data.thread, order: data.order };
      } catch {
        return null;
      } finally {
        markMutationEnd();
      }
    },
    [
      authHeaders,
      applyOrdersIfChanged,
      mergeThread,
      mergeBrief,
      markMutationStart,
      markMutationEnd,
      showToast,
    ]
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
    async (threadId: string): Promise<ConversationThread | null> => {
      const current = threadsRef.current.find((t) => t.id === threadId);
      // Never auto-reply in direct human-to-human chats
      if (!current || !current.isSpecialist) return null;

      try {
        const extra: Record<string, string> = { "Content-Type": "application/json" };
        if (settings.geminiApiKey?.trim()) {
          extra["x-gemini-key"] = settings.geminiApiKey.trim();
        }
        const res = await fetch(
          `/api/threads/${encodeURIComponent(threadId)}/reply`,
          {
            method: "POST",
            headers: authHeaders(extra),
            body: JSON.stringify({ fullThreadSnapshot: current }),
          }
        );
        if (!res.ok) return null;
        const data = (await res.json()) as {
          thread?: ConversationThread;
          skipped?: boolean;
          rev?: number;
        };
        if (data.skipped || !data.thread) return null;
        if (typeof data.rev === "number") lastRevRef.current = data.rev;
        mergeThread(data.thread);
        return data.thread;
      } catch {
        return null;
      }
    },
    [authHeaders, settings, mergeThread]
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
      if (!sessionRef.current) return null;
      markMutationStart();
      try {
        const res = await fetch("/api/threads", {
          method: "POST",
          headers: authHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify(input),
        });
        const data = (await res.json()) as {
          thread?: ConversationThread;
          brief?: Brief;
          rev?: number;
          error?: string;
        };
        if (!res.ok || !data.thread) {
          showToast(data.error ?? "Could not open chat", "warning");
          return null;
        }
        if (typeof data.rev === "number") lastRevRef.current = data.rev;
        mergeThread(data.thread);
        if (data.brief) mergeBrief(data.brief);
        return data.thread;
      } catch {
        return null;
      } finally {
        markMutationEnd();
      }
    },
    [authHeaders, mergeThread, mergeBrief, markMutationStart, markMutationEnd, showToast]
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
          : "Client");

      return openSellerChat({
        sellerName: resolvedSeller,
        clientName: resolvedClient,
        briefId: brief.id,
        isSpecialist: false,
        initialMessage,
      });
    },
    [openSellerChat, role, session]
  );

  const resetEverything = useCallback(async () => {
    const uid = sessionRef.current?.id;
    markMutationStart();
    try {
      const res = await fetch("/api/reset", {
        method: "POST",
        headers: authHeaders(),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          briefs: Brief[];
          services: ServiceItem[];
          orders: MarketplaceOrder[];
          threads: ConversationThread[];
          rev?: number;
        };
        if (typeof data.rev === "number") lastRevRef.current = data.rev;
        applyBriefsIfChanged(data.briefs, uid);
        applyOrdersIfChanged(data.orders, uid);
        applyThreadsIfChanged(data.threads, uid);
        setServices(data.services);
      }
    } catch {
      // ignore
    } finally {
      markMutationEnd();
    }
    if (uid) {
      removeLocalKey(userKey(uid, "bookmarks"));
    }
    setBookmarks([]);
  }, [
    authHeaders,
    applyBriefsIfChanged,
    applyOrdersIfChanged,
    applyThreadsIfChanged,
    markMutationStart,
    markMutationEnd,
  ]);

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
      signIn,
      signUp,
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
      signIn,
      signUp,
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
