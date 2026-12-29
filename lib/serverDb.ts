import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { createSeedBriefs } from "./seed";
import { SEED_ORDERS, SEED_SERVICES, SEED_THREADS } from "./marketplaceSeed";
import { ASSETS } from "./assets";
import type {
  Brief,
  ChatLinkedBrief,
  ConversationThread,
  MarketplaceOrder,
  ServiceItem,
  SharePayload,
  TierKey,
} from "./types";

interface DatabaseState {
  version: 1;
  briefs: Brief[];
  services: ServiceItem[];
  orders: MarketplaceOrder[];
  threads: ConversationThread[];
  shares: Record<string, SharePayload>;
}

const DATA_DIR = path.join(process.cwd(), ".data");
const DB_PATH = path.join(DATA_DIR, "db.json");

function createInitialDb(): DatabaseState {
  return {
    version: 1,
    briefs: createSeedBriefs(),
    services: SEED_SERVICES,
    orders: SEED_ORDERS,
    threads: SEED_THREADS,
    shares: {},
  };
}

function readDb(): DatabaseState {
  try {
    if (!fs.existsSync(DB_PATH)) {
      const initial = createInitialDb();
      writeDb(initial);
      return initial;
    }
    const raw = fs.readFileSync(DB_PATH, "utf-8");
    const parsed = JSON.parse(raw) as Partial<DatabaseState>;
    if (!parsed || typeof parsed !== "object" || !Array.isArray(parsed.briefs)) {
      const initial = createInitialDb();
      writeDb(initial);
      return initial;
    }
    return {
      version: 1,
      briefs: parsed.briefs,
      services: Array.isArray(parsed.services) ? parsed.services : SEED_SERVICES,
      orders: Array.isArray(parsed.orders) ? parsed.orders : SEED_ORDERS,
      threads: Array.isArray(parsed.threads) ? parsed.threads : SEED_THREADS,
      shares: parsed.shares && typeof parsed.shares === "object" ? parsed.shares : {},
    };
  } catch {
    const initial = createInitialDb();
    writeDb(initial);
    return initial;
  }
}

function writeDb(state: DatabaseState): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmpPath = `${DB_PATH}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(state, null, 2), "utf-8");
  fs.renameSync(tmpPath, DB_PATH);
}

function formatNowTime(): string {
  return new Date().toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit",
  });
}

function formatDueDate(daysFromNow: number): string {
  const dt = new Date(Date.now() + daysFromNow * 24 * 60 * 60 * 1000);
  return `Due ${dt.toLocaleDateString([], { month: "short", day: "numeric" })}`;
}

function genShareCode(): string {
  return `br_${crypto.randomBytes(5).toString("hex").slice(0, 8)}`;
}

// --- Briefs ---

export function dbListBriefs(): Brief[] {
  const db = readDb();
  return [...db.briefs].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export function dbGetBrief(id: string): Brief | null {
  const db = readDb();
  return db.briefs.find((b) => b.id === id) ?? null;
}

export function dbUpsertBrief(brief: Brief): Brief {
  const db = readDb();
  const idx = db.briefs.findIndex((b) => b.id === brief.id);
  const next: Brief = {
    ...brief,
    updatedAt: brief.updatedAt || new Date().toISOString(),
  };
  if (idx >= 0) {
    db.briefs[idx] = next;
  } else {
    db.briefs.unshift(next);
  }
  writeDb(db);
  return next;
}

export function dbDeleteBrief(id: string): boolean {
  const db = readDb();
  const before = db.briefs.length;
  db.briefs = db.briefs.filter((b) => b.id !== id);
  if (db.briefs.length === before) return false;
  writeDb(db);
  return true;
}

// --- Shares ---

export function dbSaveShare(payload: SharePayload): string {
  const db = readDb();
  let code = genShareCode();
  while (db.shares[code]) {
    code = genShareCode();
  }
  db.shares[code] = payload;
  writeDb(db);
  return code;
}

export function dbGetShare(code: string): SharePayload | null {
  const db = readDb();
  return db.shares[code] ?? null;
}

// --- Services ---

export interface ServiceQuery {
  q?: string;
  category?: string;
  maxPrice?: number;
  maxDays?: number;
  topRated?: boolean;
  sort?: "recommended" | "rating" | "price_asc" | "price_desc" | "delivery";
}

export function dbListServices(query: ServiceQuery = {}): ServiceItem[] {
  const db = readDb();
  let list = [...db.services];

  if (query.category && query.category !== "All") {
    const cat = query.category.toLowerCase();
    list = list.filter((s) => s.category.toLowerCase() === cat);
  }

  if (query.q && query.q.trim()) {
    const q = query.q.trim().toLowerCase();
    list = list.filter(
      (s) =>
        s.title.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q) ||
        s.sellerName.toLowerCase().includes(q) ||
        s.about.toLowerCase().includes(q) ||
        s.tags.some((t) => t.toLowerCase().includes(q))
    );
  }

  if (typeof query.maxPrice === "number" && Number.isFinite(query.maxPrice)) {
    list = list.filter((s) => s.startingPrice <= query.maxPrice!);
  }

  if (typeof query.maxDays === "number" && Number.isFinite(query.maxDays)) {
    list = list.filter((s) => s.deliveryDays <= query.maxDays!);
  }

  if (query.topRated) {
    list = list.filter((s) => s.rating >= 4.9);
  }

  switch (query.sort) {
    case "rating":
      list.sort((a, b) => b.rating - a.rating || b.reviewCount - a.reviewCount);
      break;
    case "price_asc":
      list.sort((a, b) => a.startingPrice - b.startingPrice);
      break;
    case "price_desc":
      list.sort((a, b) => b.startingPrice - a.startingPrice);
      break;
    case "delivery":
      list.sort((a, b) => a.deliveryDays - b.deliveryDays);
      break;
    default:
      break;
  }

  return list;
}

export function dbGetService(id: string): ServiceItem | null {
  const db = readDb();
  return db.services.find((s) => s.id === id) ?? null;
}

// --- Orders ---

export function dbListOrders(): MarketplaceOrder[] {
  const db = readDb();
  return db.orders;
}

export function dbGetOrder(id: string): MarketplaceOrder | null {
  const db = readDb();
  return db.orders.find((o) => o.id === id) ?? null;
}

export function dbCreateOrder(input: {
  serviceId: string;
  tierKey: TierKey;
  title: string;
  briefId?: string;
  briefTitle?: string;
  briefGoals?: string;
  attachments?: string[];
  asDraft?: boolean;
}): { order: MarketplaceOrder; thread?: ConversationThread } | null {
  const db = readDb();
  const service = db.services.find((s) => s.id === input.serviceId);
  if (!service) return null;

  const tier = service.tiers[input.tierKey] ?? service.tiers.standard;
  const suffix = Math.floor(4100 + Math.random() * 890);
  const id = `ord-${Date.now().toString(36)}-${suffix}`;
  const order: MarketplaceOrder = {
    id,
    code: `#BR-${suffix}`,
    serviceId: service.id,
    title: input.title,
    sellerName: service.sellerName,
    sellerAvatar: service.sellerAvatar,
    image: service.image,
    tierLabel: input.asDraft ? "Draft Brief" : `${tier.label} Package`,
    status: input.asDraft ? "draft" : "active",
    statusLabel: input.asDraft ? "Draft" : "In Progress",
    dueLabel: input.asDraft ? "Unsent" : formatDueDate(tier.deliveryDays),
    price: tier.price,
    revisionsLeft:
      tier.revisions === "Unlimited revisions" ? "Unlimited" : `${tier.revisions}`,
    briefId: input.briefId,
    briefTitle: input.briefTitle,
    briefGoals: input.briefGoals,
    attachments: input.attachments,
    createdAt: new Date().toISOString(),
  };

  db.orders.unshift(order);

  let updatedThread: ConversationThread | undefined;
  if (!input.asDraft) {
    let thread = db.threads.find(
      (t) => t.name.toLowerCase() === service.sellerName.toLowerCase()
    );
    if (!thread) {
      thread = {
        id: `thread-${service.sellerName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
        name: service.sellerName,
        avatar: service.sellerAvatar,
        statusText: `Online · Typically replies in ${service.sellerResponseTime}`,
        lastTimestamp: "Just now",
        preview: "",
        unread: false,
        orderId: order.id,
        serviceId: service.id,
        messages: [],
      };
      db.threads.unshift(thread);
    } else {
      thread.orderId = order.id;
    }

    const msgText = input.briefTitle
      ? `Started ${order.code} (${tier.label} Package) with attached brief "${input.briefTitle}".`
      : `Started ${order.code} (${tier.label} Package): ${order.title}.`;

    thread.messages.push({
      id: `m-${Date.now().toString(36)}`,
      sender: "me",
      text: msgText,
      time: formatNowTime(),
      linkedBrief: input.briefId && input.briefTitle
        ? { id: input.briefId, title: input.briefTitle, openCount: 0 }
        : undefined,
    });
    thread.lastTimestamp = "Just now";
    thread.preview = msgText.slice(0, 64);
    thread.unread = false;
    updatedThread = thread;
  }

  writeDb(db);
  return { order, thread: updatedThread };
}

export function dbUpdateOrder(
  id: string,
  patch: {
    action: "approve" | "request_revision" | "update_draft";
    note?: string;
    title?: string;
    briefGoals?: string;
  }
): MarketplaceOrder | null {
  const db = readDb();
  const order = db.orders.find((o) => o.id === id);
  if (!order) return null;

  if (patch.action === "approve") {
    order.status = "completed";
    order.statusLabel = "Completed";
    order.dueLabel = new Date().toLocaleDateString([], {
      month: "short",
      day: "numeric",
    });
  } else if (patch.action === "request_revision") {
    order.status = "active";
    order.statusLabel = "In Progress";
    const thread = db.threads.find(
      (t) => t.orderId === order.id || t.name.toLowerCase() === order.sellerName.toLowerCase()
    );
    if (thread) {
      const noteText = patch.note?.trim()
        ? `Requested a revision on ${order.code}: ${patch.note.trim()}`
        : `Requested a revision on ${order.code}.`;
      thread.messages.push({
        id: `m-${Date.now().toString(36)}`,
        sender: "me",
        text: noteText,
        time: formatNowTime(),
      });
      thread.lastTimestamp = "Just now";
      thread.preview = noteText.slice(0, 64);
    }
  } else if (patch.action === "update_draft") {
    if (patch.title) order.title = patch.title;
    if (patch.briefGoals !== undefined) order.briefGoals = patch.briefGoals;
  }

  writeDb(db);
  return order;
}

// --- Threads & Messages ---

export function dbListThreads(): ConversationThread[] {
  const db = readDb();
  return db.threads;
}

export function dbEnsureThreadForSeller(input: {
  sellerName: string;
  sellerAvatar?: string;
  serviceId?: string;
  initialMessage?: string;
}): ConversationThread {
  const db = readDb();
  const existing = db.threads.find(
    (t) => t.name.toLowerCase() === input.sellerName.toLowerCase()
  );
  if (existing) {
    existing.unread = false;
    if (input.initialMessage?.trim()) {
      existing.messages.push({
        id: `m-${Date.now().toString(36)}`,
        sender: "me",
        text: input.initialMessage.trim(),
        time: formatNowTime(),
      });
      existing.preview = input.initialMessage.trim().slice(0, 64);
      existing.lastTimestamp = "Just now";
    }
    writeDb(db);
    return existing;
  }

  const matchedService = input.serviceId
    ? db.services.find((s) => s.id === input.serviceId)
    : db.services.find(
        (s) => s.sellerName.toLowerCase() === input.sellerName.toLowerCase()
      );

  const thread: ConversationThread = {
    id: `thread-${input.sellerName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${Date.now()
      .toString(36)
      .slice(-3)}`,
    name: input.sellerName,
    avatar: input.sellerAvatar || matchedService?.sellerAvatar || ASSETS.avatarMaya,
    statusText: matchedService
      ? `Online · Typically replies in ${matchedService.sellerResponseTime}`
      : "Online",
    lastTimestamp: "Just now",
    preview: input.initialMessage?.trim().slice(0, 64) || "New conversation",
    unread: false,
    serviceId: matchedService?.id ?? input.serviceId,
    messages: input.initialMessage?.trim()
      ? [
          {
            id: `m-${Date.now().toString(36)}`,
            sender: "me",
            text: input.initialMessage.trim(),
            time: formatNowTime(),
          },
        ]
      : [],
  };

  db.threads.unshift(thread);
  writeDb(db);
  return thread;
}

export function dbAppendMessage(
  threadId: string,
  input: {
    text: string;
    attachment?: { name: string; size: string };
    offer?: { title: string; price: number; deliveryDays: number };
    linkedBrief?: ChatLinkedBrief;
  }
): ConversationThread | null {
  const db = readDb();
  const thread = db.threads.find((t) => t.id === threadId);
  if (!thread) return null;

  const message = {
    id: `m-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
    sender: "me" as const,
    text: input.text,
    time: formatNowTime(),
    attachment: input.attachment,
    offer: input.offer
      ? {
          id: `offer-${Date.now().toString(36)}`,
          title: input.offer.title,
          price: input.offer.price,
          deliveryDays: input.offer.deliveryDays,
          accepted: false,
        }
      : undefined,
    linkedBrief: input.linkedBrief,
  };

  thread.messages.push(message);
  thread.lastTimestamp = "Just now";
  thread.preview = input.offer
    ? `Custom offer: $${input.offer.price}`
    : input.linkedBrief
      ? `Shared brief: ${input.linkedBrief.title}`
      : input.text.slice(0, 64);
  thread.unread = false;

  writeDb(db);
  return thread;
}

export function dbMarkThreadRead(threadId: string): ConversationThread | null {
  const db = readDb();
  const thread = db.threads.find((t) => t.id === threadId);
  if (!thread) return null;
  thread.unread = false;
  writeDb(db);
  return thread;
}

export function dbAcceptOffer(
  threadId: string,
  messageId: string
): { thread: ConversationThread; order: MarketplaceOrder } | null {
  const db = readDb();
  const thread = db.threads.find((t) => t.id === threadId);
  if (!thread) return null;

  const msg = thread.messages.find((m) => m.id === messageId);
  if (!msg || !msg.offer) return null;

  if (msg.offer.accepted && msg.offer.orderId) {
    const existingOrder = db.orders.find((o) => o.id === msg.offer!.orderId);
    if (existingOrder) return { thread, order: existingOrder };
  }

  const matchedService =
    (thread.serviceId
      ? db.services.find((s) => s.id === thread.serviceId)
      : undefined) ??
    db.services.find(
      (s) => s.sellerName.toLowerCase() === thread.name.toLowerCase()
    ) ??
    db.services[0];

  const suffix = Math.floor(4200 + Math.random() * 790);
  const order: MarketplaceOrder = {
    id: `ord-${Date.now().toString(36)}-${suffix}`,
    code: `#BR-${suffix}`,
    serviceId: matchedService.id,
    title: msg.offer.title,
    sellerName: thread.name,
    sellerAvatar: thread.avatar,
    image: matchedService.image,
    tierLabel: "Custom Offer",
    status: "active",
    statusLabel: "In Progress",
    dueLabel: formatDueDate(msg.offer.deliveryDays),
    price: msg.offer.price,
    revisionsLeft: "3 of 3",
    createdAt: new Date().toISOString(),
  };

  msg.offer.accepted = true;
  msg.offer.orderId = order.id;
  db.orders.unshift(order);
  thread.orderId = order.id;
  thread.lastTimestamp = "Just now";
  thread.preview = `Offer accepted · ${order.code}`;
  thread.messages.push({
    id: `m-${Date.now().toString(36)}-ok`,
    sender: "me",
    text: `Accepted custom offer "${msg.offer.title}" ($${msg.offer.price}). Order ${order.code} is now in progress.`,
    time: formatNowTime(),
  });

  writeDb(db);
  return { thread, order };
}

export function dbResetAll(): DatabaseState {
  const fresh = createInitialDb();
  writeDb(fresh);
  return fresh;
}
