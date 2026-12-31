import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { createSeedBriefs } from "./seed";
import { SEED_ORDERS, SEED_SERVICES, SEED_THREADS } from "./marketplaceSeed";
import { ASSETS } from "./assets";
import {
  hashPasswordServer,
  verifyPasswordServer,
  type AccountCertificatePayload,
} from "./auth";
import {
  isPostgresConfigured,
  pgCommitStateDiff,
  pgGetRevision,
  pgGetShare,
  pgGetUserByEmail,
  pgGetUserById,
  pgLoadState,
  pgSaveShare,
} from "./pgStore";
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
  type OrderStatus,
  type ServiceItem,
  type SharePayload,
  type TierKey,
  type UserRole,
  type UserSession,
} from "./types";

export interface ServerUserRecord {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  salt: string;
  passwordHash: string;
  createdAt: string;
}

interface DatabaseState {
  version: 3;
  revision: number;
  users: ServerUserRecord[];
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
  giverId?: string;
  doerId?: string;
  participantIds?: string[];
  statusText?: string;
  isSpecialist?: boolean;
  orderId?: string;
  serviceId?: string;
  briefId?: string;
}

const globalForDb = globalThis as unknown as {
  __briefReadyDbV3?: DatabaseState;
  __briefReadyDbPathV3?: string;
  __briefReadyDbMtimeV3?: number;
  __briefReadyWriteSeq?: number;
};

function createDemoBriefs(): Brief[] {
  return createSeedBriefs().map((b) => ({
    ...b,
    isDemo: true,
    ownerId: "demo-system",
    ownerRole: "giver",
    giverId: "demo-system",
    visibility: "shared",
  }));
}

function createInitialDb(): DatabaseState {
  return {
    version: 3,
    revision: 1,
    users: [],
    briefs: createDemoBriefs(),
    services: SEED_SERVICES,
    orders: SEED_ORDERS.map((o) => ({ ...o, isDemo: true })),
    threads: SEED_THREADS.map((t) => ({ ...t, isDemo: true, participantIds: [] })),
    shares: {},
  };
}

function resolveDbPath(): string | null {
  if (globalForDb.__briefReadyDbPathV3) {
    return globalForDb.__briefReadyDbPathV3;
  }

  const candidates: string[] = [];
  if (process.env.BRIEFREADY_DATA_DIR?.trim()) {
    candidates.push(path.join(process.env.BRIEFREADY_DATA_DIR.trim(), "db-v3.json"));
  }
  if (!process.env.VERCEL) {
    try {
      const home = os.homedir();
      if (home && home !== "/") {
        candidates.push(path.join(home, ".briefready-data", "db-v3.json"));
      }
    } catch {
      // ignore homedir lookup errors
    }
  }
  candidates.push(path.join(os.tmpdir(), "briefready-data", "db-v3.json"));

  for (const candidate of candidates) {
    try {
      const dir = path.dirname(candidate);
      fs.mkdirSync(dir, { recursive: true });
      fs.accessSync(dir, fs.constants.W_OK);
      globalForDb.__briefReadyDbPathV3 = candidate;
      return candidate;
    } catch {
      // Try next writable directory (e.g. /tmp on read-only serverless FS)
    }
  }
  return null;
}

function readDb(): DatabaseState {
  const dbPath = resolveDbPath();

  if (dbPath) {
    try {
      if (fs.existsSync(/*turbopackIgnore: true*/ dbPath)) {
        const stat = fs.statSync(/*turbopackIgnore: true*/ dbPath);
        if (
          globalForDb.__briefReadyDbV3 &&
          globalForDb.__briefReadyDbMtimeV3 === stat.mtimeMs
        ) {
          return globalForDb.__briefReadyDbV3;
        }
        const raw = fs.readFileSync(/*turbopackIgnore: true*/ dbPath, "utf-8");
        const parsed = JSON.parse(raw) as Partial<DatabaseState>;
        if (
          parsed &&
          typeof parsed === "object" &&
          parsed.version === 3 &&
          Array.isArray(parsed.briefs)
        ) {
          const state: DatabaseState = {
            version: 3,
            revision: typeof parsed.revision === "number" ? parsed.revision : 1,
            users: Array.isArray(parsed.users) ? parsed.users : [],
            briefs: parsed.briefs,
            services:
              Array.isArray(parsed.services) && parsed.services.length > 0
                ? parsed.services
                : SEED_SERVICES,
            orders: Array.isArray(parsed.orders) ? parsed.orders : [],
            threads: Array.isArray(parsed.threads) ? parsed.threads : [],
            shares:
              parsed.shares && typeof parsed.shares === "object"
                ? parsed.shares
                : {},
          };
          globalForDb.__briefReadyDbV3 = state;
          globalForDb.__briefReadyDbMtimeV3 = stat.mtimeMs;
          return state;
        }
      }
    } catch {
      // Fall back to cached in-memory state
    }
  }

  if (globalForDb.__briefReadyDbV3) {
    return globalForDb.__briefReadyDbV3;
  }

  const initial = createInitialDb();
  globalForDb.__briefReadyDbV3 = initial;
  writeDb(initial);
  return initial;
}

function writeDb(state: DatabaseState): void {
  state.revision = (state.revision || 0) + 1;
  globalForDb.__briefReadyDbV3 = state;

  const dbPath = resolveDbPath();
  if (!dbPath) return;

  try {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    const seq = (globalForDb.__briefReadyWriteSeq ?? 0) + 1;
    globalForDb.__briefReadyWriteSeq = seq;
    const tmpPath = `${dbPath}.${process.pid}.${Date.now()}.${seq}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(state), "utf-8");
    fs.renameSync(tmpPath, dbPath);
    const stat = fs.statSync(/*turbopackIgnore: true*/ dbPath);
    globalForDb.__briefReadyDbMtimeV3 = stat.mtimeMs;
  } catch {
    // Keep live state in globalThis.__briefReadyDbV3 if disk write fails
  }
}

async function loadDb(): Promise<{ db: DatabaseState; snapshot?: DatabaseState }> {
  if (isPostgresConfigured()) {
    const persisted = await pgLoadState(createDemoBriefs);
    const db: DatabaseState = {
      version: 3,
      revision: persisted.revision,
      users: persisted.users,
      briefs: persisted.briefs,
      services: SEED_SERVICES,
      orders: persisted.orders,
      threads: persisted.threads,
      shares: persisted.shares,
    };
    return { db, snapshot: structuredClone(db) };
  }
  return { db: readDb() };
}

async function commitDb(state: DatabaseState, before?: DatabaseState): Promise<number> {
  if (isPostgresConfigured() && before) {
    const rev = await pgCommitStateDiff(before, state);
    state.revision = rev;
    return rev;
  }
  writeDb(state);
  return state.revision;
}

export async function dbGetRevision(): Promise<number> {
  if (isPostgresConfigured()) {
    return pgGetRevision();
  }
  return readDb().revision;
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

// --- Users & Auth ---

export async function dbGetUserById(id: string): Promise<ServerUserRecord | null> {
  if (isPostgresConfigured()) {
    return pgGetUserById(id);
  }
  const db = readDb();
  return db.users.find((u) => u.id === id) ?? null;
}

export async function dbRegisterUser(input: {
  name: string;
  email: string;
  password: string;
  role: UserRole;
}): Promise<
  | { ok: true; session: UserSession; userRecord: ServerUserRecord }
  | { ok: false; status: number; error: string }
> {
  const { db, snapshot } = await loadDb();
  const email = input.email.trim().toLowerCase();
  if (db.users.some((u) => u.email === email)) {
    return {
      ok: false,
      status: 409,
      error: "An account with this email already exists.",
    };
  }
  const { salt, hash } = hashPasswordServer(input.password);
  const record: ServerUserRecord = {
    id: `usr-${crypto.randomBytes(6).toString("hex")}`,
    email,
    name: input.name.trim(),
    role: input.role,
    salt,
    passwordHash: hash,
    createdAt: new Date().toISOString(),
  };
  db.users.push(record);
  await commitDb(db, snapshot);

  return {
    ok: true,
    userRecord: record,
    session: {
      id: record.id,
      email: record.email,
      name: record.name,
      role: record.role,
      isGuest: false,
      signedInAt: record.createdAt,
    },
  };
}

export async function dbRestoreUserFromCertificate(
  cert: AccountCertificatePayload
): Promise<ServerUserRecord> {
  const { db, snapshot } = await loadDb();
  const email = cert.email.trim().toLowerCase();
  const existing = db.users.find((u) => u.email === email || u.id === cert.id);
  if (existing) return existing;

  const record: ServerUserRecord = {
    id: cert.id,
    email,
    name: cert.name,
    role: cert.role,
    salt: cert.salt,
    passwordHash: cert.passwordHash,
    createdAt: cert.createdAt,
  };
  db.users.push(record);
  await commitDb(db, snapshot);
  return record;
}

export async function dbAuthenticateUser(
  emailInput: string,
  password: string
): Promise<
  | { ok: true; session: UserSession; userRecord: ServerUserRecord }
  | {
      ok: false;
      code: "USER_NOT_FOUND" | "WRONG_PASSWORD";
      status: number;
      error: string;
    }
> {
  const email = emailInput.trim().toLowerCase();
  const found = isPostgresConfigured()
    ? await pgGetUserByEmail(email)
    : readDb().users.find((u) => u.email === email) ?? null;
  if (!found) {
    return {
      ok: false,
      code: "USER_NOT_FOUND",
      status: 404,
      error: "No account found for this email. Create an account to get started.",
    };
  }
  if (!verifyPasswordServer(password, found.salt, found.passwordHash)) {
    return {
      ok: false,
      code: "WRONG_PASSWORD",
      status: 401,
      error: "Incorrect password. Check caps lock and try again.",
    };
  }
  return {
    ok: true,
    userRecord: found,
    session: {
      id: found.id,
      email: found.email,
      name: found.name,
      role: found.role,
      isGuest: false,
      signedInAt: new Date().toISOString(),
    },
  };
}

// --- Access Control Helpers ---

export function canUserViewBrief(brief: Brief, user: UserSession): boolean {
  if (
    brief.ownerId === user.id ||
    brief.giverId === user.id ||
    brief.assignedDoerId === user.id
  ) {
    return true;
  }
  if (!brief.isDemo && (brief.visibility === "shared" || brief.isPublished)) {
    return true;
  }
  if (user.isGuest && brief.isDemo) {
    return true;
  }
  return false;
}

export function canUserEditBrief(brief: Brief, user: UserSession): boolean {
  if (brief.isDemo) {
    return user.isGuest;
  }
  if (brief.ownerRole === "giver" || (brief.giverId && brief.ownerId === brief.giverId)) {
    if (brief.giverId === user.id) return true;
    if (brief.assignedDoerId && brief.assignedDoerId === user.id) return true;
    return false;
  }
  // Doer-originated private or shared brief
  if (brief.ownerId === user.id) return true;
  if (brief.giverId && brief.giverId === user.id) return true;
  return false;
}

export function canUserDeleteBrief(brief: Brief, user: UserSession): boolean {
  if (brief.isDemo) return false;
  return brief.ownerId === user.id || brief.giverId === user.id;
}

export function canUserAccessThread(
  thread: ConversationThread,
  user: UserSession
): boolean {
  if (thread.isDemo) return false;
  if (Array.isArray(thread.participantIds) && thread.participantIds.length > 0) {
    return thread.participantIds.includes(user.id);
  }
  return thread.giverId === user.id || thread.doerId === user.id;
}

export function canUserAccessOrder(
  order: MarketplaceOrder,
  user: UserSession
): boolean {
  if (order.isDemo) return false;
  return order.giverId === user.id || order.doerId === user.id;
}

const ORDER_STATUS_RANK: Record<OrderStatus, number> = {
  draft: 0,
  proposed: 1,
  active: 2,
  review: 3,
  completed: 4,
};

function isUserOrderParticipant(
  order: MarketplaceOrder,
  user: UserSession
): boolean {
  return !order.isDemo && (order.giverId === user.id || order.doerId === user.id);
}

function isUserThreadParticipant(
  thread: ConversationThread,
  user: UserSession
): boolean {
  if (thread.isDemo) return false;
  return Boolean(
    thread.participantIds?.includes(user.id) ||
      thread.giverId === user.id ||
      thread.doerId === user.id
  );
}

function mergeThreadRecord(
  target: ConversationThread,
  incoming: ConversationThread
): boolean {
  let changed = false;

  const existingIds = new Set(target.messages.map((m) => m.id));
  const msgById = new Map(target.messages.map((m) => [m.id, m]));
  for (const incMsg of incoming.messages) {
    if (!existingIds.has(incMsg.id)) {
      target.messages.push(incMsg);
      existingIds.add(incMsg.id);
      msgById.set(incMsg.id, incMsg);
      changed = true;
    } else if (incMsg.offer) {
      const cur = msgById.get(incMsg.id);
      if (
        cur?.offer &&
        (incMsg.offer.status === "accepted" || incMsg.offer.status === "declined") &&
        cur.offer.status !== incMsg.offer.status
      ) {
        cur.offer = { ...cur.offer, ...incMsg.offer };
        changed = true;
      }
    }
  }

  const nextParticipants = Array.from(
    new Set([...(target.participantIds ?? []), ...(incoming.participantIds ?? [])])
  );
  if (nextParticipants.length !== (target.participantIds?.length ?? 0)) {
    target.participantIds = nextParticipants;
    changed = true;
  }

  if (!target.orderId && incoming.orderId) {
    target.orderId = incoming.orderId;
    changed = true;
  }
  if (!target.briefId && incoming.briefId) {
    target.briefId = incoming.briefId;
    changed = true;
  }
  if (!target.serviceId && incoming.serviceId) {
    target.serviceId = incoming.serviceId;
    changed = true;
  }
  if (!target.giverId && incoming.giverId) {
    target.giverId = incoming.giverId;
    changed = true;
  }
  if (!target.doerId && incoming.doerId) {
    target.doerId = incoming.doerId;
    changed = true;
  }
  if (changed && incoming.preview) {
    target.preview = incoming.preview;
    target.lastTimestamp = incoming.lastTimestamp || target.lastTimestamp;
  }

  return changed;
}

function restoreOrderSnapshotIfMissing(
  db: DatabaseState,
  orderId: string,
  orderSnapshot: MarketplaceOrder | undefined,
  briefSnapshot: Brief | undefined,
  user: UserSession
): MarketplaceOrder | undefined {
  const existing = db.orders.find((o) => o.id === orderId);
  if (existing) return existing;
  if (
    !orderSnapshot ||
    orderSnapshot.id !== orderId ||
    !isUserOrderParticipant(orderSnapshot, user)
  ) {
    return undefined;
  }
  if (
    briefSnapshot &&
    canUserViewBrief(briefSnapshot, user) &&
    !db.briefs.some((b) => b.id === briefSnapshot.id)
  ) {
    db.briefs.unshift({ ...briefSnapshot, isDemo: false });
  }
  const restored: MarketplaceOrder = { ...orderSnapshot, isDemo: false };
  db.orders.unshift(restored);
  return restored;
}

function restoreThreadSnapshotIfMissing(
  db: DatabaseState,
  threadId: string,
  snapshot: ConversationThread | undefined,
  user: UserSession
): { thread: ConversationThread | undefined; mutated: boolean } {
  const existing = db.threads.find((t) => t.id === threadId);
  if (!existing) {
    if (
      !snapshot ||
      snapshot.id !== threadId ||
      !isUserThreadParticipant(snapshot, user)
    ) {
      return { thread: undefined, mutated: false };
    }
    const restored: ConversationThread = {
      ...snapshot,
      isDemo: false,
      participantIds: Array.from(
        new Set(
          [
            ...(snapshot.participantIds ?? []),
            snapshot.giverId,
            snapshot.doerId,
          ].filter((x): x is string => Boolean(x))
        )
      ),
    };
    db.threads.unshift(restored);
    return { thread: restored, mutated: true };
  }
  if (
    snapshot &&
    snapshot.id === threadId &&
    canUserAccessThread(existing, user)
  ) {
    const mutated = mergeThreadRecord(existing, snapshot);
    return { thread: existing, mutated };
  }
  return { thread: existing, mutated: false };
}

function sanitizeBriefForViewer(
  db: DatabaseState,
  brief: Brief,
  user: UserSession
): Brief {
  let linkedThreadId = brief.linkedThreadId;
  if (linkedThreadId) {
    const t = db.threads.find((item) => item.id === linkedThreadId);
    if (!t || !canUserAccessThread(t, user)) {
      linkedThreadId = undefined;
    }
  }

  let linkedOrderId = brief.linkedOrderId;
  if (linkedOrderId) {
    const o = db.orders.find((item) => item.id === linkedOrderId);
    if (!o || !canUserAccessOrder(o, user)) {
      linkedOrderId = undefined;
    }
  }

  let proposal = brief.proposal;
  if (proposal) {
    const allowedProposal =
      brief.giverId === user.id ||
      brief.ownerId === user.id ||
      proposal.doerId === user.id;
    if (!allowedProposal) {
      proposal = undefined;
    }
  }

  return {
    ...brief,
    linkedThreadId,
    linkedOrderId,
    proposal,
  };
}

// --- Briefs ---

export async function dbListBriefsForUser(user: UserSession): Promise<Brief[]> {
  const { db } = await loadDb();
  return db.briefs
    .filter((b) => canUserViewBrief(b, user))
    .map((b) => sanitizeBriefForViewer(db, b, user))
    .sort((a, b) => (b.updatedAt || "").localeCompare(a.updatedAt || ""));
}

export async function dbGetBriefForUser(
  id: string,
  user: UserSession
): Promise<{ ok: true; brief: Brief } | { ok: false; status: number; error: string }> {
  const { db } = await loadDb();
  const brief = db.briefs.find((b) => b.id === id);
  if (!brief) {
    return { ok: false, status: 404, error: "Brief not found." };
  }
  if (!canUserViewBrief(brief, user)) {
    return { ok: false, status: 403, error: "You do not have access to this brief." };
  }
  return { ok: true, brief: sanitizeBriefForViewer(db, brief, user) };
}

export async function dbGetBriefRaw(id: string): Promise<Brief | null> {
  const { db } = await loadDb();
  return db.briefs.find((b) => b.id === id) ?? null;
}

export async function dbUpsertBriefForUser(
  brief: Brief,
  user: UserSession
): Promise<{ ok: true; brief: Brief } | { ok: false; status: number; error: string }> {
  const { db, snapshot } = await loadDb();
  const idx = db.briefs.findIndex((b) => b.id === brief.id);
  const existing = idx >= 0 ? db.briefs[idx] : undefined;

  if (existing && !canUserEditBrief(existing, user)) {
    return {
      ok: false,
      status: 403,
      error: "View only — only the project owner or assigned doer can edit this brief.",
    };
  }

  const now = new Date().toISOString();
  const isNew = !existing;
  const ownerId = existing?.ownerId ?? brief.ownerId ?? user.id;
  const ownerRole: UserRole =
    existing?.ownerRole ?? brief.ownerRole ?? brief.roleOrigin ?? user.role;
  const giverId =
    existing?.giverId ??
    (ownerRole === "giver" ? ownerId : brief.giverId);
  const visibility: "shared" | "private" =
    existing?.visibility ??
    brief.visibility ??
    (ownerRole === "giver" || brief.isPublished ? "shared" : "private");

  // Prevent non-owners from overwriting ownership or assigning themselves
  const assignedDoerId =
    existing?.giverId === user.id || isNew
      ? brief.assignedDoerId ?? existing?.assignedDoerId
      : existing?.assignedDoerId;

  const next: Brief = {
    ...brief,
    ownerId,
    ownerRole,
    giverId,
    assignedDoerId,
    visibility,
    isDemo: existing?.isDemo ?? false,
    isPublished: visibility === "shared" || Boolean(brief.isPublished ?? existing?.isPublished),
    roleOrigin: existing?.roleOrigin ?? brief.roleOrigin ?? ownerRole,
    linkedOrderId: existing?.linkedOrderId ?? brief.linkedOrderId,
    linkedThreadId: existing?.linkedThreadId ?? brief.linkedThreadId,
    clientName:
      existing?.clientName ??
      brief.clientName ??
      (ownerRole === "giver" && !user.isGuest ? user.name : undefined),
    doerName: existing?.doerName ?? brief.doerName,
    proposal:
      brief.proposal && existing?.proposal
        ? brief.proposal.status !== "pending" &&
          existing.proposal.status === "pending"
          ? brief.proposal
          : brief.proposal.createdAt >= existing.proposal.createdAt
            ? brief.proposal
            : existing.proposal
        : brief.proposal ?? existing?.proposal,
    updatedAt: now,
  };

  if (idx >= 0) {
    db.briefs[idx] = next;
  } else {
    db.briefs.unshift(next);
  }
  await commitDb(db, snapshot);
  return { ok: true, brief: sanitizeBriefForViewer(db, next, user) };
}

export async function dbDeleteBriefForUser(
  id: string,
  user: UserSession
): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  const { db, snapshot } = await loadDb();
  const existing = db.briefs.find((b) => b.id === id);
  if (!existing) {
    return { ok: false, status: 404, error: "Brief not found." };
  }
  if (!canUserDeleteBrief(existing, user)) {
    return {
      ok: false,
      status: 403,
      error: "Only the owner can delete this brief.",
    };
  }
  db.briefs = db.briefs.filter((b) => b.id !== id);
  await commitDb(db, snapshot);
  return { ok: true };
}

// --- Shares ---

export async function dbSaveShare(payload: SharePayload): Promise<string> {
  if (isPostgresConfigured()) {
    let code = genShareCode();
    while (await pgGetShare(code)) {
      code = genShareCode();
    }
    await pgSaveShare(code, payload);
    return code;
  }
  const db = readDb();
  let code = genShareCode();
  while (db.shares[code]) {
    code = genShareCode();
  }
  db.shares[code] = payload;
  writeDb(db);
  return code;
}

export async function dbGetShare(code: string): Promise<SharePayload | null> {
  if (isPostgresConfigured()) {
    return pgGetShare(code);
  }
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
  let list = [...SEED_SERVICES];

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
  return SEED_SERVICES.find((s) => s.id === id) ?? null;
}

// --- Thread Lookup (strictly scoped by participants) ---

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
    giverId?: string;
    doerId?: string;
    isSpecialist?: boolean;
  }
): ConversationThread {
  const participants = Array.from(
    new Set([opts.giverId, opts.doerId].filter((x): x is string => Boolean(x)))
  );

  let thread: ConversationThread | undefined;

  if (opts.orderId) {
    thread = db.threads.find(
      (t) => !t.isDemo && t.orderId === opts.orderId
    );
  }

  if (!thread && opts.briefId) {
    thread = db.threads.find((t) => {
      if (t.isDemo || t.briefId !== opts.briefId) return false;
      if (opts.doerId && t.doerId && t.doerId !== opts.doerId) return false;
      if (opts.giverId && t.giverId && t.giverId !== opts.giverId) return false;
      if (participants.length > 0 && t.participantIds?.length) {
        return participants.every((pid) => t.participantIds!.includes(pid));
      }
      return true;
    });
  }

  if (!thread && opts.isSpecialist && opts.serviceId && opts.giverId) {
    thread = db.threads.find(
      (t) =>
        !t.isDemo &&
        t.isSpecialist &&
        t.serviceId === opts.serviceId &&
        t.giverId === opts.giverId
    );
  }

  if (thread) {
    if (opts.orderId) thread.orderId = opts.orderId;
    if (opts.briefId && !thread.briefId) thread.briefId = opts.briefId;
    if (opts.serviceId && !thread.serviceId) thread.serviceId = opts.serviceId;
    if (opts.clientName && (!thread.clientName || thread.clientName === "Client")) {
      thread.clientName = opts.clientName;
    }
    if (opts.sellerName && (!thread.name || thread.name === "Task Doer")) {
      thread.name = opts.sellerName;
    }
    if (opts.giverId && !thread.giverId) thread.giverId = opts.giverId;
    if (opts.doerId && !thread.doerId) thread.doerId = opts.doerId;
    thread.participantIds = Array.from(
      new Set([...(thread.participantIds ?? []), ...participants])
    );
    return thread;
  }

  const matchedService = opts.serviceId
    ? db.services.find((s) => s.id === opts.serviceId)
    : opts.isSpecialist
      ? db.services.find(
          (s) => s.sellerName.toLowerCase() === opts.sellerName.toLowerCase()
        )
      : undefined;

  const created: ConversationThread = {
    id: `thread-${(opts.briefId || opts.sellerName)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .slice(0, 24)}-${crypto.randomBytes(3).toString("hex")}`,
    name: opts.sellerName || "Task Doer",
    avatar: opts.sellerAvatar || matchedService?.sellerAvatar || ASSETS.avatarLiam,
    clientName: opts.clientName || "Client",
    clientAvatar: opts.clientAvatar || ASSETS.avatarClient,
    giverId: opts.giverId,
    doerId: opts.doerId,
    participantIds: participants,
    statusText: matchedService
      ? `Online · Typically replies in ${matchedService.sellerResponseTime}`
      : "Direct project thread",
    lastTimestamp: "Just now",
    preview: "New conversation",
    unread: false,
    unreadBy: null,
    isSpecialist: opts.isSpecialist ?? Boolean(matchedService),
    isDemo: false,
    orderId: opts.orderId,
    serviceId: matchedService?.id ?? opts.serviceId,
    briefId: opts.briefId,
    messages: [],
  };

  db.threads.unshift(created);
  return created;
}

// --- Orders ---

export async function dbListOrdersForUser(
  user: UserSession
): Promise<MarketplaceOrder[]> {
  const { db } = await loadDb();
  return db.orders.filter((o) => canUserAccessOrder(o, user));
}

export async function dbGetOrderForUser(
  id: string,
  user: UserSession
): Promise<MarketplaceOrder | null> {
  const { db } = await loadDb();
  const order = db.orders.find((o) => o.id === id);
  if (!order || !canUserAccessOrder(order, user)) return null;
  return order;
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

export async function dbCreateOrderForUser(
  input: {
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
  },
  user: UserSession
): Promise<
  | {
      ok: true;
      order: MarketplaceOrder;
      thread?: ConversationThread;
      brief?: Brief;
    }
  | { ok: false; status: number; error: string }
> {
  const { db, snapshot } = await loadDb();
  const mode = input.mode ?? "checkout";
  let brief = input.briefId
    ? db.briefs.find((b) => b.id === input.briefId)
    : undefined;

  if (!brief && input.briefSnapshot && canUserViewBrief(input.briefSnapshot, user)) {
    brief = { ...input.briefSnapshot, isDemo: false };
    db.briefs.unshift(brief);
  }

  if (mode === "send_proposal" || mode === "start_now") {
    if (brief?.assignedDoerId && brief.assignedDoerId !== user.id && brief.giverId !== user.id) {
      return {
        ok: false,
        status: 403,
        error: "This project is already assigned to another task doer.",
      };
    }
    if (mode === "start_now" && brief && brief.ownerRole === "giver" && brief.giverId !== user.id && brief.assignedDoerId !== user.id) {
      // A doer cannot unilaterally start an unassigned giver's brief without sending a proposal first
      return {
        ok: false,
        status: 403,
        error: "Send a proposal for the project owner to accept first.",
      };
    }
  }

  const service = input.serviceId
    ? db.services.find((s) => s.id === input.serviceId)
    : pickServiceForBrief(db, brief);

  if (mode === "checkout" && !service) {
    return { ok: false, status: 404, error: "Service not found." };
  }
  const baseService = service ?? db.services[0];
  const tier = baseService.tiers[input.tierKey ?? "standard"] ?? baseService.tiers.standard;

  const suffix = Math.floor(4100 + Math.random() * 890);
  const id = `ord-${Date.now().toString(36)}-${suffix}`;
  const isProposal = mode === "send_proposal";
  const isStartNow = mode === "start_now";

  const price =
    typeof input.price === "number" && input.price > 0
      ? Math.round(input.price)
      : tier.price;
  const deliveryDays =
    typeof input.deliveryDays === "number" && input.deliveryDays > 0
      ? Math.round(input.deliveryDays)
      : tier.deliveryDays;

  const giverId =
    user.role === "giver"
      ? user.id
      : brief?.giverId ?? brief?.ownerId;
  const doerId =
    user.role === "doer"
      ? user.id
      : brief?.assignedDoerId ?? brief?.proposal?.doerId ?? (mode === "checkout" ? `specialist-${baseService.id}` : undefined);

  const sellerName =
    user.role === "doer"
      ? input.sellerName?.trim() || (user.isGuest ? "Task Doer" : user.name)
      : input.sellerName?.trim() || brief?.doerName || baseService.sellerName;
  const clientName =
    user.role === "giver"
      ? input.clientName?.trim() || (user.isGuest ? "Client" : user.name)
      : input.clientName?.trim() || brief?.clientName || "Client";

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
      isStartNow || isProposal ? ASSETS.avatarLiam : baseService.sellerAvatar,
    clientName,
    clientAvatar: ASSETS.avatarClient,
    giverId,
    doerId,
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
    proposalNote: input.proposalNote?.trim() || undefined,
    briefId: brief?.id ?? input.briefId,
    briefTitle: brief?.title ?? input.briefTitle,
    briefGoals: input.briefGoals,
    attachments: input.attachments,
    milestones,
    deliveries: [],
    isDemo: false,
    createdAt: new Date().toISOString(),
  };

  db.orders.unshift(order);

  let updatedThread: ConversationThread | undefined;
  let updatedBrief: Brief | undefined;

  if (!input.asDraft) {
    const thread = findOrCreateThread(db, {
      briefId: order.briefId,
      orderId: order.id,
      serviceId: mode === "checkout" ? baseService.id : undefined,
      sellerName,
      sellerAvatar: order.sellerAvatar,
      clientName,
      giverId,
      doerId,
      isSpecialist: mode === "checkout",
    });

    if (isProposal) {
      const noteText = input.proposalNote?.trim();
      const msgText = `Sent proposal for "${order.title}" ($${price}, ${deliveryDays} days).${
        noteText ? `\n\n${noteText}` : ""
      }`;
      thread.messages.push({
        id: `m-${Date.now().toString(36)}-${crypto.randomBytes(2).toString("hex")}`,
        sender: "them",
        senderId: user.id,
        senderRole: user.role,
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
        id: `m-${Date.now().toString(36)}-${crypto.randomBytes(2).toString("hex")}`,
        sender: user.role === "giver" ? "me" : "them",
        senderId: user.id,
        senderRole: user.role,
        senderName: user.role === "giver" ? clientName : sellerName,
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
      thread.unreadBy = user.role === "giver" ? "doer" : "giver";
    } else {
      const msgText = order.briefTitle
        ? `Started ${order.code} (${tier.label} Package) with brief "${order.briefTitle}".`
        : `Started ${order.code} (${tier.label} Package): ${order.title}.`;
      thread.messages.push({
        id: `m-${Date.now().toString(36)}-${crypto.randomBytes(2).toString("hex")}`,
        sender: "me",
        senderId: user.id,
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
      if (isStartNow && (brief.giverId === user.id || brief.ownerId === user.id || !brief.assignedDoerId)) {
        brief.linkedOrderId = order.id;
        brief.linkedThreadId = thread.id;
        brief.doerName = sellerName;
        brief.assignedDoerId = doerId;
        if (brief.proposal) {
          brief.proposal = {
            ...brief.proposal,
            orderId: order.id,
            doerId,
            giverId,
            status: "accepted",
          };
        }
        brief.updatedAt = new Date().toISOString();
      } else if (isProposal) {
        // Save latest proposal summary without hijacking brief.assignedDoerId
        brief.proposal = {
          id: `prop-${order.id}`,
          orderId: order.id,
          code: order.code,
          title: order.title,
          price,
          deliveryDays,
          note: input.proposalNote?.trim() || undefined,
          doerName: sellerName,
          doerId: user.id,
          giverId,
          clientName,
          milestones,
          status: "pending",
          createdAt: order.createdAt || new Date().toISOString(),
        };
        brief.updatedAt = new Date().toISOString();
      }
      updatedBrief = sanitizeBriefForViewer(db, brief, user);
    }
  }

  await commitDb(db, snapshot);
  return { ok: true, order, thread: updatedThread, brief: updatedBrief };
}

export async function dbUpdateOrderForUser(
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
    orderSnapshot?: MarketplaceOrder;
    briefSnapshot?: Brief;
  },
  user: UserSession
): Promise<
  | {
      ok: true;
      order: MarketplaceOrder;
      threads: ConversationThread[];
      brief?: Brief;
    }
  | { ok: false; status: number; error: string }
> {
  const { db, snapshot } = await loadDb();
  const order = restoreOrderSnapshotIfMissing(
    db,
    id,
    patch.orderSnapshot,
    patch.briefSnapshot,
    user
  );
  if (!order) {
    return { ok: false, status: 404, error: "Order not found." };
  }
  if (!canUserAccessOrder(order, user)) {
    return { ok: false, status: 403, error: "You do not have access to this order." };
  }

  const giverOnly = [
    "accept_proposal",
    "approve",
    "request_revision",
    "update_draft",
  ].includes(patch.action);
  const doerOnly = [
    "toggle_milestone",
    "add_milestone",
    "remove_milestone",
    "submit_delivery",
  ].includes(patch.action);

  if (giverOnly && (user.role !== "giver" || order.giverId !== user.id)) {
    return {
      ok: false,
      status: 403,
      error: "Only the project owner (Task Giver) can perform this action.",
    };
  }
  if (doerOnly && (user.role !== "doer" || order.doerId !== user.id)) {
    return {
      ok: false,
      status: 403,
      error: "Only the assigned Task Doer can update deliverables.",
    };
  }

  const findThread = () =>
    db.threads.find(
      (t) =>
        !t.isDemo &&
        (t.orderId === order.id ||
          (order.briefId &&
            t.briefId === order.briefId &&
            t.giverId === order.giverId &&
            t.doerId === order.doerId))
    );

  let updatedBrief: Brief | undefined;

  if (patch.action === "accept_proposal") {
    order.status = "active";
    order.statusLabel = "In Progress";

    if (order.briefId) {
      const brief = db.briefs.find((b) => b.id === order.briefId);
      if (brief) {
        brief.assignedDoerId = order.doerId;
        brief.doerName = order.sellerName;
        brief.linkedOrderId = order.id;
        brief.proposal = {
          id: `prop-${order.id}`,
          orderId: order.id,
          code: order.code,
          title: order.title,
          price: order.price,
          deliveryDays: 7,
          note: order.proposalNote,
          doerName: order.sellerName,
          doerId: order.doerId,
          giverId: order.giverId,
          clientName: order.clientName,
          milestones: order.milestones ?? [],
          status: "accepted",
          createdAt: order.createdAt || new Date().toISOString(),
        };
        brief.updatedAt = new Date().toISOString();
        updatedBrief = sanitizeBriefForViewer(db, brief, user);
      }
      // Automatically decline other competing pending proposals on the same brief
      for (const other of db.orders) {
        if (other.briefId === order.briefId && other.id !== order.id && other.status === "proposed") {
          other.status = "draft";
          other.statusLabel = "Closed";
        }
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
        id: `m-${Date.now().toString(36)}-${crypto.randomBytes(2).toString("hex")}`,
        sender: "me",
        senderId: user.id,
        senderRole: "giver",
        senderName: order.clientName || user.name,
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
        giverId: order.giverId,
        doerId: order.doerId,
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
      id: `m-${Date.now().toString(36)}-${crypto.randomBytes(2).toString("hex")}`,
      sender: "them",
      senderId: user.id,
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
        id: `m-${Date.now().toString(36)}-${crypto.randomBytes(2).toString("hex")}`,
        sender: "me",
        senderId: user.id,
        senderRole: "giver",
        senderName: order.clientName || user.name,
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
        id: `m-${Date.now().toString(36)}-${crypto.randomBytes(2).toString("hex")}`,
        sender: "me",
        senderId: user.id,
        senderRole: "giver",
        senderName: order.clientName || user.name,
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

  await commitDb(db, snapshot);
  return {
    ok: true,
    order,
    threads: db.threads.filter((t) => canUserAccessThread(t, user)),
    brief: updatedBrief,
  };
}

// --- Threads & Messages ---

export async function dbListThreadsForUser(
  user: UserSession
): Promise<ConversationThread[]> {
  const { db } = await loadDb();
  return db.threads.filter((t) => canUserAccessThread(t, user));
}

export async function dbGetThreadForUser(
  id: string,
  user: UserSession
): Promise<ConversationThread | null> {
  const { db } = await loadDb();
  const existing = db.threads.find((t) => t.id === id);
  if (!existing || !canUserAccessThread(existing, user)) return null;
  return existing;
}

export async function dbEnsureThreadForUser(
  input: {
    sellerName?: string;
    sellerAvatar?: string;
    clientName?: string;
    serviceId?: string;
    briefId?: string;
    isSpecialist?: boolean;
    initialMessage?: string;
  },
  user: UserSession
): Promise<
  | { ok: true; thread: ConversationThread; brief?: Brief }
  | { ok: false; status: number; error: string }
> {
  const { db, snapshot } = await loadDb();
  const brief = input.briefId
    ? db.briefs.find((b) => b.id === input.briefId)
    : undefined;

  if (brief && !canUserViewBrief(brief, user)) {
    return { ok: false, status: 403, error: "You do not have access to this brief." };
  }

  let giverId: string | undefined;
  let doerId: string | undefined;
  let sellerName = input.sellerName?.trim() || "Task Doer";
  let clientName = input.clientName?.trim() || "Client";

  if (user.role === "giver") {
    giverId = user.id;
    clientName = user.isGuest ? input.clientName?.trim() || "Client" : user.name;
    doerId = brief?.assignedDoerId ?? brief?.proposal?.doerId ?? (input.isSpecialist && input.serviceId ? `specialist-${input.serviceId}` : undefined);
    sellerName = input.sellerName?.trim() || brief?.doerName || "Task Doer";
  } else {
    doerId = user.id;
    sellerName = user.isGuest ? input.sellerName?.trim() || "Task Doer" : user.name;
    giverId = brief?.giverId ?? brief?.ownerId;
    clientName = input.clientName?.trim() || brief?.clientName || "Client";
  }

  const thread = findOrCreateThread(db, {
    briefId: input.briefId,
    serviceId: input.serviceId,
    sellerName,
    sellerAvatar: input.sellerAvatar,
    clientName,
    giverId,
    doerId,
    isSpecialist: input.isSpecialist,
  });

  if (input.initialMessage?.trim()) {
    thread.messages.push({
      id: `m-${Date.now().toString(36)}-${crypto.randomBytes(2).toString("hex")}`,
      sender: user.role === "giver" ? "me" : "them",
      senderId: user.id,
      senderRole: user.role,
      senderName: user.role === "giver" ? clientName : sellerName,
      text: input.initialMessage.trim(),
      time: formatNowTime(),
    });
    thread.preview = input.initialMessage.trim().slice(0, 64);
    thread.lastTimestamp = "Just now";
    thread.unread = true;
    thread.unreadBy = user.role === "giver" ? "doer" : "giver";
  }

  await commitDb(db, snapshot);
  return {
    ok: true,
    thread,
    brief: brief ? sanitizeBriefForViewer(db, brief, user) : undefined,
  };
}

export async function dbAppendMessageForUser(
  threadId: string,
  input: {
    clientMessageId?: string;
    text?: string;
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
    fullThreadSnapshot?: ConversationThread;
  },
  user: UserSession
): Promise<
  { ok: true; thread: ConversationThread } | { ok: false; status: number; error: string }
> {
  const { db, snapshot } = await loadDb();
  const { thread, mutated } = restoreThreadSnapshotIfMissing(
    db,
    threadId,
    input.fullThreadSnapshot,
    user
  );
  if (!thread) {
    return { ok: false, status: 404, error: "Thread not found." };
  }
  if (!canUserAccessThread(thread, user)) {
    return { ok: false, status: 403, error: "You do not have access to this conversation." };
  }

  if (
    input.clientMessageId &&
    thread.messages.some((m) => m.id === input.clientMessageId)
  ) {
    if (mutated) await commitDb(db, snapshot);
    return { ok: true, thread };
  }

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

  if (!text) {
    return { ok: false, status: 400, error: "Message cannot be empty." };
  }

  if (input.linkedBrief && !thread.briefId) {
    thread.briefId = input.linkedBrief.id;
  }

  const senderName = user.isGuest
    ? user.role === "giver"
      ? thread.clientName || "Client"
      : thread.name || "Task Doer"
    : user.name;

  thread.messages.push({
    id:
      input.clientMessageId ||
      `m-${Date.now().toString(36)}-${crypto.randomBytes(2).toString("hex")}`,
    sender: user.role === "giver" ? "me" : "them",
    senderId: user.id,
    senderRole: user.role,
    senderName,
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
          status: "pending",
          accepted: false,
          briefId: input.offer.briefId ?? thread.briefId,
        }
      : undefined,
    linkedBrief: input.linkedBrief,
    delivery: input.delivery,
    questionsCard: input.questionsCard,
  });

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
  thread.unreadBy = user.role === "giver" ? "doer" : "giver";

  await commitDb(db, snapshot);
  return { ok: true, thread };
}

export async function dbAppendSpecialistReplyForUser(
  threadId: string,
  reply: {
    text: string;
    offer?: { title: string; price: number; deliveryDays: number };
  },
  user: UserSession
): Promise<ConversationThread | null> {
  const { db, snapshot } = await loadDb();
  const thread = db.threads.find((t) => t.id === threadId);
  if (!thread || !canUserAccessThread(thread, user) || !thread.isSpecialist) {
    return null;
  }

  thread.messages.push({
    id: `m-${Date.now().toString(36)}-${crypto.randomBytes(2).toString("hex")}`,
    sender: "them",
    senderId: thread.doerId || "specialist",
    senderRole: "doer",
    senderName: thread.name,
    text: reply.text,
    time: formatNowTime(),
    offer: reply.offer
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
  thread.preview = reply.offer
    ? `Offer: $${reply.offer.price} · ${reply.text.slice(0, 38)}`
    : reply.text.slice(0, 64);
  thread.unread = false;
  thread.unreadBy = null;

  await commitDb(db, snapshot);
  return thread;
}

export async function dbMarkThreadReadForUser(
  threadId: string,
  user: UserSession
): Promise<ConversationThread | null> {
  const { db, snapshot } = await loadDb();
  const thread = db.threads.find((t) => t.id === threadId);
  if (!thread || !canUserAccessThread(thread, user)) return null;
  if (
    !thread.unreadBy ||
    thread.unreadBy === user.role ||
    thread.unreadBy === "both"
  ) {
    thread.unread = false;
    thread.unreadBy = null;
    await commitDb(db, snapshot);
  }
  return thread;
}

export async function dbEnsureThreadSnapshotForUser(
  threadId: string,
  snapshotInput: ConversationThread | undefined,
  user: UserSession
): Promise<ConversationThread | null> {
  const { db, snapshot } = await loadDb();
  const { thread, mutated } = restoreThreadSnapshotIfMissing(
    db,
    threadId,
    snapshotInput,
    user
  );
  if (!thread || !canUserAccessThread(thread, user)) return null;
  if (mutated) await commitDb(db, snapshot);
  return thread;
}

export async function dbRespondToOfferForUser(
  threadId: string,
  messageId: string,
  action: "accept" | "decline",
  user: UserSession,
  fullThreadSnapshot?: ConversationThread
): Promise<
  | {
      ok: true;
      thread: ConversationThread;
      order?: MarketplaceOrder;
      brief?: Brief;
    }
  | { ok: false; status: number; error: string }
> {
  const { db, snapshot } = await loadDb();
  const { thread } = restoreThreadSnapshotIfMissing(
    db,
    threadId,
    fullThreadSnapshot,
    user
  );
  if (!thread) {
    return { ok: false, status: 404, error: "Thread not found." };
  }
  if (!canUserAccessThread(thread, user)) {
    return { ok: false, status: 403, error: "You do not have access to this conversation." };
  }

  const msg = thread.messages.find((m) => m.id === messageId);
  if (!msg || !msg.offer) {
    return { ok: false, status: 404, error: "Offer not found." };
  }
  if (msg.senderId === user.id) {
    return { ok: false, status: 403, error: "You cannot accept or decline your own offer." };
  }

  if (action === "decline") {
    msg.offer.accepted = false;
    msg.offer.status = "declined";
    if (msg.offer.orderId) {
      const existing = db.orders.find((o) => o.id === msg.offer!.orderId);
      if (existing && existing.status === "proposed") {
        existing.status = "draft";
        existing.statusLabel = "Declined";
      }
    }
    thread.lastTimestamp = "Just now";
    thread.preview = `Offer declined · ${msg.offer.title}`;
    thread.messages.push({
      id: `m-${Date.now().toString(36)}-dec`,
      sender: user.role === "giver" ? "me" : "them",
      senderId: user.id,
      senderRole: user.role,
      senderName: user.name,
      text: `Declined offer "${msg.offer.title}" ($${msg.offer.price}).`,
      time: formatNowTime(),
    });
    await commitDb(db, snapshot);
    return { ok: true, thread };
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
      giverId: thread.giverId ?? (user.role === "giver" ? user.id : undefined),
      doerId: thread.doerId ?? msg.senderId,
      image: matchedService.image,
      tierLabel: "Custom Offer",
      status: "active",
      statusLabel: "In Progress",
      dueLabel: formatDueDate(msg.offer.deliveryDays),
      price: msg.offer.price,
      revisionsLeft: "3 of 3",
      proposalNote: msg.offer.note,
      briefId: brief?.id,
      briefTitle: brief?.title,
      milestones: brief
        ? buildMilestonesFromBrief(brief)
        : [
            { id: `ms-${suffix}-1`, title: `Deliver ${msg.offer.title}`, done: false },
            { id: `ms-${suffix}-2`, title: "Final QA & handoff", done: false },
          ],
      deliveries: [],
      isDemo: false,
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
    brief.assignedDoerId = order.doerId;
    brief.doerName = order.sellerName;
    if (brief.proposal) {
      brief.proposal = {
        ...brief.proposal,
        orderId: order.id,
        doerId: order.doerId,
        giverId: order.giverId,
        status: "accepted",
      };
    }
    brief.updatedAt = new Date().toISOString();
  }

  thread.lastTimestamp = "Just now";
  thread.preview = `Offer accepted · ${order.code}`;
  thread.unread = true;
  thread.unreadBy = user.role === "giver" ? "doer" : "giver";
  thread.messages.push({
    id: `m-${Date.now().toString(36)}-ok`,
    sender: user.role === "giver" ? "me" : "them",
    senderId: user.id,
    senderRole: user.role,
    senderName: user.name,
    text: `Accepted offer "${msg.offer.title}" ($${msg.offer.price}). Order ${order.code} is now in progress.`,
    time: formatNowTime(),
  });

  await commitDb(db, snapshot);
  return {
    ok: true,
    thread,
    order,
    brief: brief ? sanitizeBriefForViewer(db, brief, user) : undefined,
  };
}

/**
 * Resets ONLY the calling user's own briefs, orders, and threads.
 * Never deletes other users' accounts or private data.
 */
export async function dbResetUserData(user: UserSession): Promise<{
  briefs: Brief[];
  services: ServiceItem[];
  orders: MarketplaceOrder[];
  threads: ConversationThread[];
  rev: number;
}> {
  const { db, snapshot } = await loadDb();
  db.briefs = db.briefs.filter(
    (b) => b.isDemo || b.ownerId !== user.id
  );
  db.orders = db.orders.filter(
    (o) => o.isDemo || (o.giverId !== user.id && o.doerId !== user.id)
  );
  db.threads = db.threads.filter(
    (t) =>
      t.isDemo ||
      !(t.participantIds?.includes(user.id) || t.giverId === user.id || t.doerId === user.id)
  );
  await commitDb(db, snapshot);
  return {
    briefs: db.briefs
      .filter((b) => canUserViewBrief(b, user))
      .map((b) => sanitizeBriefForViewer(db, b, user))
      .sort((a, b) => (b.updatedAt || "").localeCompare(a.updatedAt || "")),
    services: SEED_SERVICES,
    orders: db.orders.filter((o) => canUserAccessOrder(o, user)),
    threads: db.threads.filter((t) => canUserAccessThread(t, user)),
    rev: db.revision,
  };
}

export async function dbHydrateFromClientForUser(
  input: {
    briefs?: Brief[];
    orders?: MarketplaceOrder[];
    threads?: ConversationThread[];
  },
  user: UserSession
) {
  const { db, snapshot } = await loadDb();
  let changed = false;

  if (Array.isArray(input.briefs)) {
    for (const incoming of input.briefs) {
      if (incoming.isDemo) continue;
      const isParticipant =
        incoming.ownerId === user.id ||
        incoming.giverId === user.id ||
        incoming.assignedDoerId === user.id;
      if (!isParticipant) continue;

      const idx = db.briefs.findIndex((b) => b.id === incoming.id);
      if (idx < 0) {
        db.briefs.unshift({ ...incoming, isDemo: false });
        changed = true;
      } else {
        const existing = db.briefs[idx];
        if (
          canUserEditBrief(existing, user) &&
          (incoming.updatedAt || "") > (existing.updatedAt || "")
        ) {
          db.briefs[idx] = { ...existing, ...incoming, isDemo: false };
          changed = true;
        }
      }
    }
  }

  if (Array.isArray(input.orders)) {
    for (const incoming of input.orders) {
      if (!isUserOrderParticipant(incoming, user)) continue;
      const idx = db.orders.findIndex((o) => o.id === incoming.id);
      if (idx < 0) {
        db.orders.unshift({ ...incoming, isDemo: false });
        changed = true;
      } else {
        const existing = db.orders[idx];
        const incomingRank = ORDER_STATUS_RANK[incoming.status] ?? 0;
        const existingRank = ORDER_STATUS_RANK[existing.status] ?? 0;
        const incomingDeliveries = incoming.deliveries?.length ?? 0;
        const existingDeliveries = existing.deliveries?.length ?? 0;
        if (
          incomingRank > existingRank ||
          incomingDeliveries > existingDeliveries
        ) {
          db.orders[idx] = { ...existing, ...incoming, isDemo: false };
          changed = true;
        }
      }
    }
  }

  if (Array.isArray(input.threads)) {
    for (const incoming of input.threads) {
      if (!isUserThreadParticipant(incoming, user)) continue;
      const existing = db.threads.find((t) => t.id === incoming.id);
      if (!existing) {
        db.threads.unshift({
          ...incoming,
          isDemo: false,
          participantIds: Array.from(
            new Set(
              [
                ...(incoming.participantIds ?? []),
                incoming.giverId,
                incoming.doerId,
              ].filter((x): x is string => Boolean(x))
            )
          ),
        });
        changed = true;
      } else if (canUserAccessThread(existing, user)) {
        if (mergeThreadRecord(existing, incoming)) {
          changed = true;
        }
      }
    }
  }

  if (changed) {
    await commitDb(db, snapshot);
  }
  return {
    unchanged: false as const,
    rev: db.revision,
    briefs: db.briefs
      .filter((b) => canUserViewBrief(b, user))
      .map((b) => sanitizeBriefForViewer(db, b, user))
      .sort((a, b) => (b.updatedAt || "").localeCompare(a.updatedAt || "")),
    orders: db.orders.filter((o) => canUserAccessOrder(o, user)),
    threads: db.threads.filter((t) => canUserAccessThread(t, user)),
  };
}

export async function dbGetSyncPayloadForUser(
  user: UserSession,
  clientRev: number
) {
  if (isPostgresConfigured() && clientRev > 0) {
    const currentRev = await pgGetRevision();
    if (clientRev === currentRev) {
      return { unchanged: true as const, rev: currentRev };
    }
  }
  const { db } = await loadDb();
  if (clientRev > 0 && clientRev === db.revision) {
    return { unchanged: true as const, rev: db.revision };
  }
  return {
    unchanged: false as const,
    rev: db.revision,
    briefs: db.briefs
      .filter((b) => canUserViewBrief(b, user))
      .map((b) => sanitizeBriefForViewer(db, b, user))
      .sort((a, b) => (b.updatedAt || "").localeCompare(a.updatedAt || "")),
    orders: db.orders.filter((o) => canUserAccessOrder(o, user)),
    threads: db.threads.filter((t) => canUserAccessThread(t, user)),
  };
}
