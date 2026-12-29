import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { createSeedBriefs } from "./seed";
import { SEED_ORDERS, SEED_SERVICES, SEED_THREADS } from "./marketplaceSeed";
import { ASSETS } from "./assets";
import {
  buildMilestonesFromBrief,
  countBlockingOpen,
  type Brief,
  type ChatAttachment,
  type ChatDeliveryCard,
  type ChatLinkedBrief,
  type ChatQuestionsCard,
  type ConversationThread,
  type MarketplaceOrder,
  type OrderMilestone,
  type ServiceItem,
  type SharePayload,
  type TierKey,
  type UserRole,
} from "./types";

interface DatabaseState {
  version: 2;
  briefs: Brief[];
  services: ServiceItem[];
  orders: MarketplaceOrder[];
  threads: ConversationThread[];
  shares: Record<string, SharePayload>;
}

export interface ThreadSnapshotInput {
  id: string;
  name?: string;
  avatar?: string;
  clientName?: string;
  clientAvatar?: string;
  statusText?: string;
  isSpecialist?: boolean;
  orderId?: string;
  serviceId?: string;
  briefId?: string;
}

const globalForDb = globalThis as unknown as {
  __briefReadyDbV2?: DatabaseState;
  __briefReadyDbPath?: string;
};

function createInitialDb(): DatabaseState {
  return {
    version: 2,
    briefs: createSeedBriefs(),
    services: SEED_SERVICES,
    orders: SEED_ORDERS,
    threads: SEED_THREADS,
    shares: {},
  };
}

function resolveWritableDbPath(): string | null {
  if (globalForDb.__briefReadyDbPath) {
    return globalForDb.__briefReadyDbPath;
  }

  const candidates = [
    path.join(process.cwd(), ".data", "db.json"),
    path.join(os.tmpdir(), "briefready-db-v2.json"),
  ];

  for (const candidate of candidates) {
    try {
      const dir = path.dirname(candidate);
      fs.mkdirSync(dir, { recursive: true });
      fs.accessSync(dir, fs.constants.W_OK);
      globalForDb.__briefReadyDbPath = candidate;
      return candidate;
    } catch {
      // Try next writable location (e.g. /tmp on read-only serverless FS)
    }
  }
  return null;
}

function readDb(): DatabaseState {
  const dbPath = resolveWritableDbPath();

  if (dbPath) {
    try {
      if (fs.existsSync(/*turbopackIgnore: true*/ dbPath)) {
        const raw = fs.readFileSync(/*turbopackIgnore: true*/ dbPath, "utf-8");
        const parsed = JSON.parse(raw) as Partial<DatabaseState>;
        if (
          parsed &&
          typeof parsed === "object" &&
          parsed.version === 2 &&
          Array.isArray(parsed.briefs)
        ) {
          const state: DatabaseState = {
            version: 2,
            briefs: parsed.briefs,
            services: Array.isArray(parsed.services)
              ? parsed.services
              : SEED_SERVICES,
            orders: Array.isArray(parsed.orders) ? parsed.orders : SEED_ORDERS,
            threads: Array.isArray(parsed.threads)
              ? parsed.threads
              : SEED_THREADS,
            shares:
              parsed.shares && typeof parsed.shares === "object"
                ? parsed.shares
                : {},
          };
          globalForDb.__briefReadyDbV2 = state;
          return state;
        }
      }
    } catch {
      // Fall back to in-memory cache or initial seed below
    }
  }

  if (globalForDb.__briefReadyDbV2) {
    return globalForDb.__briefReadyDbV2;
  }

  const initial = createInitialDb();
  globalForDb.__briefReadyDbV2 = initial;
  writeDb(initial);
  return initial;
}

function writeDb(state: DatabaseState): void {
  globalForDb.__briefReadyDbV2 = state;
  const dbPath = resolveWritableDbPath();
  if (!dbPath) return;

  try {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    const tmpPath = `${dbPath}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(state, null, 2), "utf-8");
    fs.renameSync(tmpPath, dbPath);
  } catch {
    // Keep live state in globalThis.__briefReadyDbV2 if filesystem is read-only
  }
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

function findOrCreateThread(
  db: DatabaseState,
  opts: {
    briefId?: string;
    orderId?: string;
    serviceId?: string;
    sellerName: string;
    sellerAvatar?: string;
    clientName?: string;
    clientAvatar?: string;
    isSpecialist?: boolean;
  }
): ConversationThread {
  let thread: ConversationThread | undefined;

  if (opts.briefId) {
    thread = db.threads.find((t) => t.briefId === opts.briefId);
  }
  if (!thread && opts.orderId) {
    thread = db.threads.find((t) => t.orderId === opts.orderId);
  }
  if (!thread && opts.isSpecialist !== false) {
    thread = db.threads.find(
      (t) =>
        t.isSpecialist !== false &&
        t.name.toLowerCase() === opts.sellerName.toLowerCase()
    );
  }

  if (thread) {
    if (opts.orderId) thread.orderId = opts.orderId;
    if (opts.briefId && !thread.briefId) thread.briefId = opts.briefId;
    if (opts.serviceId && !thread.serviceId) thread.serviceId = opts.serviceId;
    if (opts.clientName && !thread.clientName) thread.clientName = opts.clientName;
    return thread;
  }

  const matchedService = opts.serviceId
    ? db.services.find((s) => s.id === opts.serviceId)
    : db.services.find(
        (s) => s.sellerName.toLowerCase() === opts.sellerName.toLowerCase()
      );

  const created: ConversationThread = {
    id: `thread-${(opts.briefId || opts.sellerName)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .slice(0, 28)}-${Date.now().toString(36).slice(-4)}`,
    name: opts.sellerName || "Assigned Doer",
    avatar: opts.sellerAvatar || matchedService?.sellerAvatar || ASSETS.avatarLiam,
    clientName: opts.clientName || "Client",
    clientAvatar: opts.clientAvatar || ASSETS.avatarClient,
    statusText: matchedService
      ? `Online · Typically replies in ${matchedService.sellerResponseTime}`
      : "Brief project thread",
    lastTimestamp: "Just now",
    preview: "New conversation",
    unread: false,
    unreadBy: null,
    isSpecialist: opts.isSpecialist ?? Boolean(matchedService),
    orderId: opts.orderId,
    serviceId: matchedService?.id ?? opts.serviceId,
    briefId: opts.briefId,
    messages: [],
  };

  db.threads.unshift(created);
  return created;
}

function ensureThreadExists(
  db: DatabaseState,
  threadId: string,
  snapshot?: ThreadSnapshotInput
): ConversationThread {
  const existing = db.threads.find((t) => t.id === threadId);
  if (existing) return existing;

  const created: ConversationThread = {
    id: threadId,
    name: snapshot?.name?.trim() || "Assigned Doer",
    avatar: snapshot?.avatar || ASSETS.avatarMaya,
    clientName: snapshot?.clientName?.trim() || "Client",
    clientAvatar: snapshot?.clientAvatar || ASSETS.avatarClient,
    statusText: snapshot?.statusText || "Online",
    lastTimestamp: "Just now",
    preview: "New conversation",
    unread: false,
    unreadBy: null,
    isSpecialist: snapshot?.isSpecialist ?? true,
    orderId: snapshot?.orderId,
    serviceId: snapshot?.serviceId,
    briefId: snapshot?.briefId,
    messages: [],
  };

  db.threads.unshift(created);
  return created;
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
  const existing = idx >= 0 ? db.briefs[idx] : undefined;
  const next: Brief = {
    ...brief,
    linkedOrderId: brief.linkedOrderId ?? existing?.linkedOrderId,
    linkedThreadId: brief.linkedThreadId ?? existing?.linkedThreadId,
    clientName: brief.clientName ?? existing?.clientName,
    doerName: brief.doerName ?? existing?.doerName,
    isPublished: brief.isPublished ?? existing?.isPublished,
    proposal:
      brief.proposal && existing?.proposal
        ? brief.proposal.status !== "pending" &&
          existing.proposal.status === "pending"
          ? brief.proposal
          : brief.proposal.createdAt >= existing.proposal.createdAt
            ? brief.proposal
            : existing.proposal
        : brief.proposal ?? existing?.proposal,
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

function pickServiceForBrief(db: DatabaseState, brief?: Brief): ServiceItem {
  if (brief) {
    if (brief.category === "Website") {
      return db.services.find((s) => s.id === "nextjs-stripe-saas") ?? db.services[0];
    }
    if (brief.category === "App" || brief.category === "Design") {
      return db.services.find((s) => s.id === "ios-saas-ui-system") ?? db.services[0];
    }
    if (brief.category === "Content") {
      return db.services.find((s) => s.id === "b2b-saas-copywriting") ?? db.services[0];
    }
  }
  return db.services[0];
}

export function dbCreateOrder(input: {
  mode?: "checkout" | "start_now" | "send_proposal";
  serviceId?: string;
  tierKey?: TierKey;
  title: string;
  price?: number;
  deliveryDays?: number;
  proposalNote?: string;
  sellerName?: string;
  clientName?: string;
  briefId?: string;
  briefTitle?: string;
  briefGoals?: string;
  briefSnapshot?: Brief;
  milestones?: OrderMilestone[];
  attachments?: string[];
  asDraft?: boolean;
}): {
  order: MarketplaceOrder;
  thread?: ConversationThread;
  brief?: Brief;
} | null {
  const db = readDb();
  const mode = input.mode ?? "checkout";
  let brief = input.briefId
    ? db.briefs.find((b) => b.id === input.briefId)
    : undefined;

  if (!brief && input.briefSnapshot) {
    brief = { ...input.briefSnapshot };
    db.briefs.unshift(brief);
  }

  const service = input.serviceId
    ? db.services.find((s) => s.id === input.serviceId)
    : pickServiceForBrief(db, brief);

  if (mode === "checkout" && !service) return null;
  const baseService = service ?? db.services[0];
  const tier = baseService.tiers[input.tierKey ?? "standard"] ?? baseService.tiers.standard;

  const suffix = Math.floor(4100 + Math.random() * 890);
  const id = `ord-${Date.now().toString(36)}-${suffix}`;
  const isProposal = mode === "send_proposal";
  const isStartNow = mode === "start_now";

  const price =
    typeof input.price === "number" && input.price > 0 ? Math.round(input.price) : tier.price;
  const deliveryDays =
    typeof input.deliveryDays === "number" && input.deliveryDays > 0
      ? Math.round(input.deliveryDays)
      : tier.deliveryDays;

  const sellerName =
    input.sellerName?.trim() || (isStartNow || isProposal ? "Assigned Doer" : baseService.sellerName);
  const clientName = input.clientName?.trim() || brief?.clientName || "Client";

  const milestones: OrderMilestone[] =
    input.milestones && input.milestones.length > 0
      ? input.milestones
      : brief
        ? buildMilestonesFromBrief(brief)
        : tier.items.map((item, idx) => ({
            id: `ms-${id}-${idx + 1}`,
            title: item,
            done: false,
          }));

  const status = input.asDraft ? "draft" : isProposal ? "proposed" : "active";
  const statusLabel =
    status === "draft"
      ? "Draft"
      : status === "proposed"
        ? "Proposal Sent"
        : "In Progress";

  const order: MarketplaceOrder = {
    id,
    code: `#BR-${suffix}`,
    serviceId: baseService.id,
    title: input.title,
    sellerName,
    sellerAvatar:
      isStartNow || isProposal ? ASSETS.avatarClient : baseService.sellerAvatar,
    clientName,
    clientAvatar: ASSETS.avatarClient,
    image: baseService.image,
    tierLabel: input.asDraft
      ? "Draft Brief"
      : isProposal
        ? "Proposal"
        : isStartNow
          ? "Direct Brief"
          : `${tier.label} Package`,
    status,
    statusLabel,
    dueLabel: input.asDraft ? "Unsent" : formatDueDate(deliveryDays),
    price,
    revisionsLeft:
      tier.revisions === "Unlimited revisions" ? "Unlimited" : tier.revisions,
    briefId: brief?.id ?? input.briefId,
    briefTitle: brief?.title ?? input.briefTitle,
    briefGoals: input.briefGoals,
    attachments: input.attachments,
    milestones,
    deliveries: [],
    createdAt: new Date().toISOString(),
  };

  db.orders.unshift(order);

  let updatedThread: ConversationThread | undefined;
  let updatedBrief: Brief | undefined;

  if (!input.asDraft) {
    const thread = findOrCreateThread(db, {
      briefId: order.briefId,
      orderId: order.id,
      serviceId: isStartNow || isProposal ? undefined : baseService.id,
      sellerName,
      sellerAvatar: order.sellerAvatar,
      clientName,
      isSpecialist: mode === "checkout",
    });

    if (isProposal) {
      const noteText = input.proposalNote?.trim();
      const msgText = `Sent proposal for "${order.title}" ($${price}, ${deliveryDays} days).${
        noteText ? `\n\n${noteText}` : ""
      }`;
      thread.messages.push({
        id: `m-${Date.now().toString(36)}`,
        sender: "them",
        senderRole: "doer",
        senderName: sellerName,
        text: msgText,
        time: formatNowTime(),
        offer: {
          id: `offer-${Date.now().toString(36)}`,
          title: order.title,
          price,
          deliveryDays,
          note: noteText || undefined,
          status: "pending",
          accepted: false,
          orderId: order.id,
          briefId: order.briefId,
        },
        linkedBrief: brief
          ? {
              id: brief.id,
              title: brief.title,
              openCount: countBlockingOpen(brief.items),
            }
          : undefined,
      });
      thread.preview = `Proposal: $${price} · ${deliveryDays}d`;
      thread.unread = true;
      thread.unreadBy = "giver";
    } else if (isStartNow) {
      const msgText = `Started working on "${order.title}" (${order.code}) — ${milestones.length} deliverables queued.`;
      thread.messages.push({
        id: `m-${Date.now().toString(36)}`,
        sender: "them",
        senderRole: "doer",
        senderName: sellerName,
        text: msgText,
        time: formatNowTime(),
        linkedBrief: brief
          ? {
              id: brief.id,
              title: brief.title,
              openCount: countBlockingOpen(brief.items),
            }
          : undefined,
      });
      thread.preview = msgText.slice(0, 64);
      thread.unread = true;
      thread.unreadBy = "giver";
    } else {
      const msgText = order.briefTitle
        ? `Started ${order.code} (${tier.label} Package) with brief "${order.briefTitle}".`
        : `Started ${order.code} (${tier.label} Package): ${order.title}.`;
      thread.messages.push({
        id: `m-${Date.now().toString(36)}`,
        sender: "me",
        senderRole: "giver",
        senderName: clientName,
        text: msgText,
        time: formatNowTime(),
        linkedBrief:
          order.briefId && order.briefTitle
            ? {
                id: order.briefId,
                title: order.briefTitle,
                openCount: brief ? countBlockingOpen(brief.items) : 0,
              }
            : undefined,
      });
      thread.preview = msgText.slice(0, 64);
      thread.unread = true;
      thread.unreadBy = "doer";
    }

    thread.lastTimestamp = "Just now";
    updatedThread = thread;

    if (brief) {
      brief.linkedOrderId = order.id;
      brief.linkedThreadId = thread.id;
      brief.doerName = sellerName;
      brief.clientName = clientName;
      if (isProposal) {
        brief.proposal = {
          id: `prop-${order.id}`,
          orderId: order.id,
          code: order.code,
          title: order.title,
          price,
          deliveryDays,
          note: input.proposalNote?.trim() || undefined,
          doerName: sellerName,
          clientName,
          milestones,
          status: "pending",
          createdAt: order.createdAt || new Date().toISOString(),
        };
      } else if (isStartNow && brief.proposal) {
        brief.proposal = {
          ...brief.proposal,
          orderId: order.id,
          status: "accepted",
        };
      }
      if (isStartNow && brief.handoffStage !== "aligned") {
        brief.handoffStage =
          countBlockingOpen(brief.items) === 0 ? "aligned" : brief.handoffStage;
      }
      brief.updatedAt = new Date().toISOString();
      updatedBrief = brief;
    }
  }

  writeDb(db);
  return { order, thread: updatedThread, brief: updatedBrief };
}

export function dbUpdateOrder(
  id: string,
  patch: {
    action:
      | "accept_proposal"
      | "toggle_milestone"
      | "add_milestone"
      | "remove_milestone"
      | "submit_delivery"
      | "approve"
      | "request_revision"
      | "update_draft";
    milestoneId?: string;
    milestoneTitle?: string;
    note?: string;
    title?: string;
    briefGoals?: string;
    deliveryAttachments?: ChatAttachment[];
  }
): { order: MarketplaceOrder; threads: ConversationThread[] } | null {
  const db = readDb();
  const order = db.orders.find((o) => o.id === id);
  if (!order) return null;

  const findThread = () =>
    db.threads.find(
      (t) =>
        t.orderId === order.id ||
        (order.briefId && t.briefId === order.briefId) ||
        t.name.toLowerCase() === order.sellerName.toLowerCase()
    );

  if (patch.action === "accept_proposal") {
    order.status = "active";
    order.statusLabel = "In Progress";
    if (order.briefId) {
      const brief = db.briefs.find((b) => b.id === order.briefId);
      if (brief && brief.proposal) {
        brief.proposal = { ...brief.proposal, status: "accepted" };
        brief.updatedAt = new Date().toISOString();
      }
    }
    const thread = findThread();
    if (thread) {
      for (const m of thread.messages) {
        if (m.offer && (m.offer.orderId === order.id || m.offer.title === order.title)) {
          m.offer.accepted = true;
          m.offer.status = "accepted";
          m.offer.orderId = order.id;
        }
      }
      const msgText = `Accepted proposal for ${order.code} ($${order.price}). Ready to begin.`;
      thread.messages.push({
        id: `m-${Date.now().toString(36)}`,
        sender: "me",
        senderRole: "giver",
        senderName: order.clientName || "Client",
        text: msgText,
        time: formatNowTime(),
      });
      thread.lastTimestamp = "Just now";
      thread.preview = msgText.slice(0, 64);
      thread.unread = true;
      thread.unreadBy = "doer";
    }
  } else if (patch.action === "toggle_milestone" && patch.milestoneId) {
    order.milestones = (order.milestones ?? []).map((ms) =>
      ms.id === patch.milestoneId ? { ...ms, done: !ms.done } : ms
    );
  } else if (patch.action === "add_milestone" && patch.milestoneTitle?.trim()) {
    order.milestones = [
      ...(order.milestones ?? []),
      {
        id: `ms-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
        title: patch.milestoneTitle.trim(),
        done: false,
      },
    ];
  } else if (patch.action === "remove_milestone" && patch.milestoneId) {
    order.milestones = (order.milestones ?? []).filter(
      (ms) => ms.id !== patch.milestoneId
    );
  } else if (patch.action === "submit_delivery") {
    const attachments = patch.deliveryAttachments ?? [];
    const note = patch.note?.trim() || "Submitted deliverables for review.";
    const deliveryId = `del-${Date.now().toString(36)}`;
    order.status = "review";
    order.statusLabel = "In Review";
    order.revisionNote = undefined;
    order.deliveries = [
      ...(order.deliveries ?? []),
      {
        id: deliveryId,
        note,
        attachments,
        submittedAt: new Date().toISOString(),
      },
    ];

    const thread =
      findThread() ??
      findOrCreateThread(db, {
        briefId: order.briefId,
        orderId: order.id,
        sellerName: order.sellerName,
        sellerAvatar: order.sellerAvatar,
        clientName: order.clientName,
        isSpecialist: false,
      });

    const card: ChatDeliveryCard = {
      id: deliveryId,
      orderId: order.id,
      orderCode: order.code,
      note,
      attachments,
    };

    thread.orderId = order.id;
    thread.messages.push({
      id: `m-${Date.now().toString(36)}`,
      sender: "them",
      senderRole: "doer",
      senderName: order.sellerName,
      text: `Submitted delivery for ${order.code}.`,
      time: formatNowTime(),
      delivery: card,
    });
    thread.lastTimestamp = "Just now";
    thread.preview = `Delivery submitted · ${order.code}`;
    thread.unread = true;
    thread.unreadBy = "giver";
  } else if (patch.action === "approve") {
    order.status = "completed";
    order.statusLabel = "Completed";
    order.revisionNote = undefined;
    order.dueLabel = new Date().toLocaleDateString([], {
      month: "short",
      day: "numeric",
    });
    order.milestones = (order.milestones ?? []).map((ms) => ({ ...ms, done: true }));
    const thread = findThread();
    if (thread) {
      const msgText = `Approved delivery for ${order.code}. Order completed.`;
      thread.messages.push({
        id: `m-${Date.now().toString(36)}`,
        sender: "me",
        senderRole: "giver",
        senderName: order.clientName || "Client",
        text: msgText,
        time: formatNowTime(),
      });
      thread.lastTimestamp = "Just now";
      thread.preview = msgText.slice(0, 64);
      thread.unread = true;
      thread.unreadBy = "doer";
    }
  } else if (patch.action === "request_revision") {
    order.status = "active";
    order.statusLabel = "In Progress";
    order.revisionNote = patch.note?.trim() || "Revision requested.";
    const thread = findThread();
    if (thread) {
      const noteText = patch.note?.trim()
        ? `Requested a revision on ${order.code}: ${patch.note.trim()}`
        : `Requested a revision on ${order.code}.`;
      thread.messages.push({
        id: `m-${Date.now().toString(36)}`,
        sender: "me",
        senderRole: "giver",
        senderName: order.clientName || "Client",
        text: noteText,
        time: formatNowTime(),
      });
      thread.lastTimestamp = "Just now";
      thread.preview = noteText.slice(0, 64);
      thread.unread = true;
      thread.unreadBy = "doer";
    }
  } else if (patch.action === "update_draft") {
    if (patch.title) order.title = patch.title;
    if (patch.briefGoals !== undefined) order.briefGoals = patch.briefGoals;
  }

  writeDb(db);
  return { order, threads: db.threads };
}

// --- Threads & Messages ---

export function dbListThreads(): ConversationThread[] {
  const db = readDb();
  return db.threads;
}

export function dbGetThread(
  id: string,
  snapshot?: ThreadSnapshotInput
): ConversationThread | null {
  const db = readDb();
  const existing = db.threads.find((t) => t.id === id);
  if (existing) return existing;
  if (snapshot) return ensureThreadExists(db, id, snapshot);
  return null;
}

export function dbEnsureThreadForSeller(input: {
  sellerName?: string;
  sellerAvatar?: string;
  clientName?: string;
  serviceId?: string;
  briefId?: string;
  isSpecialist?: boolean;
  senderRole?: UserRole;
  initialMessage?: string;
}): ConversationThread {
  const db = readDb();
  const thread = findOrCreateThread(db, {
    briefId: input.briefId,
    serviceId: input.serviceId,
    sellerName: input.sellerName?.trim() || "Assigned Doer",
    sellerAvatar: input.sellerAvatar,
    clientName: input.clientName,
    isSpecialist: input.isSpecialist,
  });

  if (input.initialMessage?.trim()) {
    const senderRole = input.senderRole ?? "giver";
    thread.messages.push({
      id: `m-${Date.now().toString(36)}`,
      sender: senderRole === "giver" ? "me" : "them",
      senderRole,
      senderName: senderRole === "giver" ? thread.clientName || "Client" : thread.name,
      text: input.initialMessage.trim(),
      time: formatNowTime(),
    });
    thread.preview = input.initialMessage.trim().slice(0, 64);
    thread.lastTimestamp = "Just now";
    thread.unread = true;
    thread.unreadBy = senderRole === "giver" ? "doer" : "giver";
  }

  if (input.briefId) {
    const brief = db.briefs.find((b) => b.id === input.briefId);
    if (brief) {
      brief.linkedThreadId = thread.id;
      brief.updatedAt = new Date().toISOString();
    }
  }

  writeDb(db);
  return thread;
}

export function dbAppendMessage(
  threadId: string,
  input: {
    clientMessageId?: string;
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
    threadSnapshot?: ThreadSnapshotInput;
  }
): ConversationThread | null {
  const db = readDb();
  const thread = ensureThreadExists(db, threadId, input.threadSnapshot);

  // Deduplicate retries / optimistic IDs
  if (
    input.clientMessageId &&
    thread.messages.some((m) => m.id === input.clientMessageId)
  ) {
    return thread;
  }

  const senderRole: UserRole = input.senderRole ?? "giver";
  const text =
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

  if (!text) return null;

  if (input.linkedBrief && !thread.briefId) {
    thread.briefId = input.linkedBrief.id;
    const b = db.briefs.find((item) => item.id === input.linkedBrief!.id);
    if (b) {
      b.linkedThreadId = thread.id;
      b.updatedAt = new Date().toISOString();
    }
  }

  const message = {
    id:
      input.clientMessageId ||
      `m-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
    sender: (senderRole === "giver" ? "me" : "them") as "me" | "them",
    senderRole,
    senderName:
      input.senderName?.trim() ||
      (senderRole === "giver" ? thread.clientName || "Client" : thread.name),
    text,
    time: formatNowTime(),
    attachment: input.attachment,
    offer: input.offer
      ? {
          id: `offer-${Date.now().toString(36)}`,
          title: input.offer.title,
          price: input.offer.price,
          deliveryDays: input.offer.deliveryDays,
          note: input.offer.note,
          status: "pending" as const,
          accepted: false,
          briefId: input.offer.briefId ?? thread.briefId,
        }
      : undefined,
    linkedBrief: input.linkedBrief,
    delivery: input.delivery,
    questionsCard: input.questionsCard,
  };

  thread.messages.push(message);
  thread.lastTimestamp = "Just now";
  thread.preview = input.offer
    ? `Custom offer: $${input.offer.price}`
    : input.questionsCard
      ? `${input.questionsCard.openCount} questions sent`
      : input.linkedBrief
        ? `Brief: ${input.linkedBrief.title}`
        : input.delivery
          ? `Delivery · ${input.delivery.orderCode}`
          : text.slice(0, 64);
  thread.unread = true;
  thread.unreadBy = senderRole === "giver" ? "doer" : "giver";

  writeDb(db);
  return thread;
}

export function dbAppendCounterpartyReply(
  threadId: string,
  reply: {
    text: string;
    offer?: { title: string; price: number; deliveryDays: number };
  },
  responderRole: UserRole = "doer",
  snapshot?: ThreadSnapshotInput
): ConversationThread {
  const db = readDb();
  const thread = ensureThreadExists(db, threadId, snapshot);

  const isDoer = responderRole === "doer";
  thread.messages.push({
    id: `m-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
    sender: isDoer ? "them" : "me",
    senderRole: responderRole,
    senderName: isDoer ? thread.name : thread.clientName || "Claire",
    text: reply.text,
    time: formatNowTime(),
    offer:
      isDoer && reply.offer
        ? {
            id: `offer-${Date.now().toString(36)}`,
            title: reply.offer.title,
            price: reply.offer.price,
            deliveryDays: reply.offer.deliveryDays,
            status: "pending",
            accepted: false,
            briefId: thread.briefId,
          }
        : undefined,
  });
  thread.lastTimestamp = "Just now";
  thread.preview =
    isDoer && reply.offer
      ? `Offer: $${reply.offer.price} · ${reply.text.slice(0, 38)}`
      : reply.text.slice(0, 64);
  thread.unread = false;
  thread.unreadBy = null;

  writeDb(db);
  return thread;
}

export function dbAppendSpecialistReply(
  threadId: string,
  reply: {
    text: string;
    offer?: { title: string; price: number; deliveryDays: number };
  }
): ConversationThread {
  return dbAppendCounterpartyReply(threadId, reply, "doer");
}

export function dbMarkThreadRead(
  threadId: string,
  readerRole?: UserRole
): ConversationThread | null {
  const db = readDb();
  const thread = db.threads.find((t) => t.id === threadId);
  if (!thread) return null;
  if (
    !readerRole ||
    !thread.unreadBy ||
    thread.unreadBy === readerRole ||
    thread.unreadBy === "both"
  ) {
    thread.unread = false;
    thread.unreadBy = null;
    writeDb(db);
  }
  return thread;
}

export function dbRespondToOffer(
  threadId: string,
  messageId: string,
  action: "accept" | "decline" = "accept",
  responderRole: UserRole = "giver",
  snapshot?: ThreadSnapshotInput
): { thread: ConversationThread; order?: MarketplaceOrder; brief?: Brief } | null {
  const db = readDb();
  const thread = ensureThreadExists(db, threadId, snapshot);

  const msg = thread.messages.find((m) => m.id === messageId);
  if (!msg || !msg.offer) return null;

  if (action === "decline") {
    msg.offer.accepted = false;
    msg.offer.status = "declined";
    if (msg.offer.orderId) {
      const existing = db.orders.find((o) => o.id === msg.offer!.orderId);
      if (existing && existing.status === "proposed") {
        existing.status = "draft";
        existing.statusLabel = "Draft";
      }
    }
    thread.lastTimestamp = "Just now";
    thread.preview = `Offer declined · ${msg.offer.title}`;
    thread.messages.push({
      id: `m-${Date.now().toString(36)}-dec`,
      sender: responderRole === "giver" ? "me" : "them",
      senderRole: responderRole,
      senderName:
        responderRole === "giver" ? thread.clientName || "Client" : thread.name,
      text: `Declined offer "${msg.offer.title}" ($${msg.offer.price}).`,
      time: formatNowTime(),
    });
    writeDb(db);
    return { thread };
  }

  let order: MarketplaceOrder | undefined;
  const linkedBriefId = msg.offer.briefId ?? thread.briefId;
  const brief = linkedBriefId
    ? db.briefs.find((b) => b.id === linkedBriefId)
    : undefined;

  if (msg.offer.orderId) {
    order = db.orders.find((o) => o.id === msg.offer!.orderId);
    if (order) {
      order.status = "active";
      order.statusLabel = "In Progress";
    }
  }

  if (!order) {
    const matchedService =
      (thread.serviceId
        ? db.services.find((s) => s.id === thread.serviceId)
        : undefined) ??
      db.services.find(
        (s) => s.sellerName.toLowerCase() === thread.name.toLowerCase()
      ) ??
      pickServiceForBrief(db, brief);

    const suffix = Math.floor(4200 + Math.random() * 790);
    order = {
      id: `ord-${Date.now().toString(36)}-${suffix}`,
      code: `#BR-${suffix}`,
      serviceId: matchedService.id,
      title: msg.offer.title,
      sellerName: thread.name,
      sellerAvatar: thread.avatar,
      clientName: thread.clientName || "Client",
      clientAvatar: thread.clientAvatar || ASSETS.avatarClient,
      image: matchedService.image,
      tierLabel: "Custom Offer",
      status: "active",
      statusLabel: "In Progress",
      dueLabel: formatDueDate(msg.offer.deliveryDays),
      price: msg.offer.price,
      revisionsLeft: "3 of 3",
      briefId: brief?.id,
      briefTitle: brief?.title,
      milestones: brief
        ? buildMilestonesFromBrief(brief)
        : [
            { id: `ms-${suffix}-1`, title: `Deliver ${msg.offer.title}`, done: false },
            { id: `ms-${suffix}-2`, title: "Final QA & handoff", done: false },
          ],
      deliveries: [],
      createdAt: new Date().toISOString(),
    };
    db.orders.unshift(order);
  }

  msg.offer.accepted = true;
  msg.offer.status = "accepted";
  msg.offer.orderId = order.id;

  thread.orderId = order.id;
  if (brief) {
    brief.linkedOrderId = order.id;
    brief.linkedThreadId = thread.id;
    if (brief.proposal) {
      brief.proposal = { ...brief.proposal, orderId: order.id, status: "accepted" };
    }
    brief.updatedAt = new Date().toISOString();
  }

  thread.lastTimestamp = "Just now";
  thread.preview = `Offer accepted · ${order.code}`;
  thread.unread = true;
  thread.unreadBy = responderRole === "giver" ? "doer" : "giver";
  thread.messages.push({
    id: `m-${Date.now().toString(36)}-ok`,
    sender: responderRole === "giver" ? "me" : "them",
    senderRole: responderRole,
    senderName:
      responderRole === "giver" ? thread.clientName || "Client" : thread.name,
    text: `Accepted offer "${msg.offer.title}" ($${msg.offer.price}). Order ${order.code} is now in progress.`,
    time: formatNowTime(),
  });

  writeDb(db);
  return { thread, order, brief };
}

export function dbAcceptOffer(
  threadId: string,
  messageId: string
): { thread: ConversationThread; order: MarketplaceOrder } | null {
  const res = dbRespondToOffer(threadId, messageId, "accept", "giver");
  if (!res || !res.order) return null;
  return { thread: res.thread, order: res.order };
}

export function dbResetAll(): DatabaseState {
  const fresh = createInitialDb();
  writeDb(fresh);
  return fresh;
}
