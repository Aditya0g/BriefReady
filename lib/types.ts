import { z } from "zod";

export const CATEGORIES = ["Website", "App", "Design", "Content", "General"] as const;
export type Category = (typeof CATEGORIES)[number];

export const ITEM_STATUSES = [
  "confirmed",
  "unclear",
  "missing",
  "needs_review",
] as const;
export type ItemStatus = (typeof ITEM_STATUSES)[number];

export type UserRole = "giver" | "doer";
export type HandoffStage =
  | "draft_request"
  | "awaiting_questions"
  | "questions_sent"
  | "answers_sent"
  | "aligned";

export type QuoteSource = "original" | "reply";
export type ValueSource = "extracted" | "reply" | "human_selected" | "human_edited";
export type ThemeMode = "light" | "dark" | "system";
export type AnalyzerSource = "gemini" | "demo";
export type ShareKind = "request" | "questions" | "answers";

export interface BriefItemSnapshot {
  id: string;
  dimension: string;
  value: string;
  quote: string | null;
  quoteSource?: QuoteSource;
  originalQuote?: string;
  valueSource?: ValueSource;
  outOfScope?: boolean;
  status: ItemStatus;
  suggestions?: string[];
  reviewReason?: string;
  blocking: boolean;
}

export interface BriefItem extends BriefItemSnapshot {
  edited: boolean;
  original: BriefItemSnapshot;
}

export interface Conflict {
  id: string;
  message: string;
  quotes: string[];
  severity: "warning" | "risk";
}

export interface ReplyEntry {
  id: string;
  text: string;
  at: string;
  updatedCount: number;
}

export interface SupersededQuote {
  oldValue: string;
  oldQuote: string;
  replacedAt: string;
}

export interface ShareHistoryEntry {
  id: string;
  direction: ShareKind;
  at: string;
}

export interface Brief {
  id: string;
  title: string;
  category: Category;
  sourceMessage: string;
  items: BriefItem[];
  conflicts: Conflict[];
  replies: ReplyEntry[];
  analyzedBy: AnalyzerSource;
  roleOrigin?: UserRole;
  handoffStage?: HandoffStage;
  supersededQuotes?: Record<string, SupersededQuote>;
  shareHistory?: ShareHistoryEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface SharePayload {
  v: 1;
  kind: ShareKind;
  brief: Brief;
}

export interface UserSession {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  isGuest: boolean;
  signedInAt: string;
}

export interface LocalAccount {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  passwordHash: string;
  createdAt: string;
}

export interface AppSettings {
  theme: ThemeMode;
  geminiApiKey?: string;
}

const SHARED_CORE_DIMENSIONS = [
  "Goal",
  "Audience",
  "Timeline",
  "Budget",
  "Deliverables",
  "Decision-maker",
] as const;

export const CORE_DIMENSIONS: Record<Category, string[]> = {
  Website: [
    ...SHARED_CORE_DIMENSIONS,
    "Pages",
    "Content Source",
    "Login/Accounts",
    "Payments",
    "Hosting/Domain",
  ],
  App: [
    ...SHARED_CORE_DIMENSIONS,
    "Platforms",
    "Core Features",
    "Accounts",
    "Backend/Data",
  ],
  Design: [
    ...SHARED_CORE_DIMENSIONS,
    "Format",
    "Brand Assets",
    "Revisions",
  ],
  Content: [
    ...SHARED_CORE_DIMENSIONS,
    "Format",
    "Length",
    "Tone",
    "Volume",
  ],
  General: [...SHARED_CORE_DIMENSIONS],
};

export const HANDOFF_STAGE_META: Record<
  HandoffStage,
  { label: string; tone: "neutral" | "pending" | "active" | "done" }
> = {
  draft_request: { label: "Draft Request", tone: "neutral" },
  awaiting_questions: { label: "Sent to Doer", tone: "pending" },
  questions_sent: { label: "Questions Waiting", tone: "pending" },
  answers_sent: { label: "Answers Ready", tone: "active" },
  aligned: { label: "Aligned", tone: "done" },
};

// --- Helper builders ---

export function createBriefItem(
  snapshot: Omit<BriefItemSnapshot, "id"> & { id?: string }
): BriefItem {
  const id =
    snapshot.id ??
    `item-${snapshot.dimension.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${Math.random()
      .toString(36)
      .slice(2, 7)}`;

  const cleanSnapshot: BriefItemSnapshot = {
    id,
    dimension: snapshot.dimension,
    value: snapshot.status === "missing" ? "To be confirmed" : snapshot.value,
    quote: snapshot.status === "missing" ? null : snapshot.quote,
    quoteSource: snapshot.status === "missing" ? undefined : snapshot.quoteSource,
    originalQuote: snapshot.originalQuote,
    valueSource: snapshot.valueSource,
    outOfScope: snapshot.outOfScope,
    status: snapshot.status,
    suggestions: snapshot.suggestions?.length ? snapshot.suggestions : undefined,
    reviewReason: snapshot.reviewReason,
    blocking: snapshot.blocking,
  };

  return {
    ...cleanSnapshot,
    edited: false,
    original: { ...cleanSnapshot },
  };
}

export function countBlockingOpen(items: BriefItem[]): number {
  return items.filter(
    (item) => item.blocking && item.status !== "confirmed" && !item.outOfScope
  ).length;
}

export function formatBlockingLabel(count: number): string {
  if (count === 0) return "No blocking questions open";
  if (count === 1) return "1 blocking question open";
  return `${count} blocking questions open`;
}

// --- Zod v4 Schemas ---

export const CategorySchema = z.enum(CATEGORIES);
export const ItemStatusSchema = z.enum(ITEM_STATUSES);
export const UserRoleSchema = z.enum(["giver", "doer"]);
export const HandoffStageSchema = z.enum([
  "draft_request",
  "awaiting_questions",
  "questions_sent",
  "answers_sent",
  "aligned",
]);
export const ShareKindSchema = z.enum(["request", "questions", "answers"]);

export const BriefItemSnapshotSchema = z.object({
  id: z.string(),
  dimension: z.string(),
  value: z.string(),
  quote: z.string().nullable(),
  quoteSource: z.enum(["original", "reply"]).optional(),
  originalQuote: z.string().optional(),
  valueSource: z
    .enum(["extracted", "reply", "human_selected", "human_edited"])
    .optional(),
  outOfScope: z.boolean().optional(),
  status: ItemStatusSchema,
  suggestions: z.array(z.string()).optional(),
  reviewReason: z.string().optional(),
  blocking: z.boolean(),
});

export const BriefItemSchema = BriefItemSnapshotSchema.extend({
  edited: z.boolean(),
  original: BriefItemSnapshotSchema,
});

export const ConflictSchema = z.object({
  id: z.string(),
  message: z.string(),
  quotes: z.array(z.string()),
  severity: z.enum(["warning", "risk"]),
});

export const ReplyEntrySchema = z.object({
  id: z.string(),
  text: z.string(),
  at: z.string(),
  updatedCount: z.number(),
});

export const SupersededQuoteSchema = z.object({
  oldValue: z.string(),
  oldQuote: z.string(),
  replacedAt: z.string(),
});

export const ShareHistoryEntrySchema = z.object({
  id: z.string(),
  direction: ShareKindSchema,
  at: z.string(),
});

export const BriefSchema = z.object({
  id: z.string(),
  title: z.string(),
  category: CategorySchema,
  sourceMessage: z.string(),
  items: z.array(BriefItemSchema),
  conflicts: z.array(ConflictSchema),
  replies: z.array(ReplyEntrySchema),
  analyzedBy: z.enum(["gemini", "demo"]),
  roleOrigin: UserRoleSchema.optional(),
  handoffStage: HandoffStageSchema.optional(),
  supersededQuotes: z.record(z.string(), SupersededQuoteSchema).optional(),
  shareHistory: z.array(ShareHistoryEntrySchema).optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const SharePayloadSchema = z.object({
  v: z.literal(1),
  kind: ShareKindSchema,
  brief: BriefSchema,
});

export const AnalyzeRequestSchema = z.object({
  message: z.string().trim().min(3, "Please paste a client message.").max(12000),
  category: CategorySchema.optional(),
});

export const UpdateReplyRequestSchema = z.object({
  brief: BriefSchema,
  reply: z.string().trim().min(2, "Please paste a client reply.").max(12000),
});

export const ModelExtractedItemSchema = z.object({
  dimension: z.string(),
  value: z.string(),
  quote: z.string().nullable(),
  status: z.enum(["confirmed", "unclear", "needs_review"]),
  suggestions: z.array(z.string()).optional(),
  reviewReason: z.string().optional(),
});

export const ModelExtractionSchema = z.object({
  title: z.string().min(1).max(80),
  category: CategorySchema,
  items: z.array(ModelExtractedItemSchema),
  conflicts: z
    .array(
      z.object({
        message: z.string(),
        quotes: z.array(z.string()),
        severity: z.enum(["warning", "risk"]),
      })
    )
    .optional(),
});

export const ModelAuditSchema = z.object({
  downgrades: z
    .array(
      z.object({
        dimension: z.string(),
        reason: z.string(),
      })
    )
    .optional(),
  conflicts: z
    .array(
      z.object({
        message: z.string(),
        quotes: z.array(z.string()),
        severity: z.enum(["warning", "risk"]),
      })
    )
    .optional(),
});

export const ModelReplyUpdateSchema = z.object({
  updates: z.array(
    z.object({
      dimension: z.string(),
      value: z.string(),
      quote: z.string().nullable(),
      status: z.enum(["confirmed", "unclear", "needs_review"]),
      suggestions: z.array(z.string()).optional(),
      reviewReason: z.string().optional(),
    })
  ),
  conflicts: z
    .array(
      z.object({
        message: z.string(),
        quotes: z.array(z.string()),
        severity: z.enum(["warning", "risk"]),
      })
    )
    .optional(),
});

// --- Marketplace, Orders & Messaging ---

export const MARKETPLACE_CATEGORIES = [
  "UI/UX & Design Systems",
  "Web Development",
  "Brand Strategy",
  "Copywriting",
  "3D & Industrial",
  "Video & Motion",
] as const;
export type MarketplaceCategory = (typeof MARKETPLACE_CATEGORIES)[number];

export const TIER_KEYS = ["basic", "standard", "premium"] as const;
export type TierKey = (typeof TIER_KEYS)[number];

export interface ServiceTier {
  key: TierKey;
  label: string;
  title: string;
  price: number;
  deliveryDays: number;
  revisions: string;
  description: string;
  items: string[];
}

export interface ServiceReview {
  id: string;
  author: string;
  rating: string;
  comment: string;
  meta: string;
}

export interface ServiceItem {
  id: string;
  title: string;
  category: MarketplaceCategory;
  breadcrumb: string;
  sellerName: string;
  sellerBadge: string;
  sellerAvatar: string;
  sellerLocation: string;
  sellerResponseTime: string;
  rating: number;
  reviewCount: number;
  startingPrice: number;
  deliveryDays: number;
  language: string;
  image: string;
  gallery: Array<{ src: string; alt: string }>;
  about: string;
  tags: string[];
  faqs: Array<{ q: string; a: string }>;
  reviews: ServiceReview[];
  tiers: Record<TierKey, ServiceTier>;
}

export const ORDER_STATUSES = ["active", "review", "completed", "draft"] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export interface MarketplaceOrder {
  id: string;
  code: string;
  serviceId: string;
  title: string;
  sellerName: string;
  sellerAvatar: string;
  image: string;
  tierLabel: string;
  status: OrderStatus;
  statusLabel: string;
  dueLabel: string;
  price: number;
  revisionsLeft: string;
  briefId?: string;
  briefTitle?: string;
  briefGoals?: string;
  attachments?: string[];
  createdAt?: string;
}

export interface ChatOffer {
  id: string;
  title: string;
  price: number;
  deliveryDays: number;
  accepted?: boolean;
  orderId?: string;
}

export interface ChatLinkedBrief {
  id: string;
  title: string;
  openCount: number;
}

export interface ChatMessage {
  id: string;
  sender: "me" | "them";
  text: string;
  time: string;
  attachment?: { name: string; size: string };
  offer?: ChatOffer;
  linkedBrief?: ChatLinkedBrief;
}

export interface ConversationThread {
  id: string;
  name: string;
  avatar: string;
  statusText: string;
  lastTimestamp: string;
  preview: string;
  unread: boolean;
  orderId?: string;
  serviceId?: string;
  messages: ChatMessage[];
}

export interface TalentMatch {
  service: ServiceItem;
  score: number;
  reasons: string[];
}

// --- Marketplace Zod Schemas ---

export const CreateOrderRequestSchema = z.object({
  serviceId: z.string().min(1),
  tierKey: z.enum(TIER_KEYS),
  title: z.string().trim().min(2).max(160),
  briefId: z.string().optional(),
  briefTitle: z.string().optional(),
  briefGoals: z.string().max(4000).optional(),
  attachments: z.array(z.string().max(200)).max(20).optional(),
  asDraft: z.boolean().optional(),
});

export const UpdateOrderRequestSchema = z.object({
  action: z.enum(["approve", "request_revision", "update_draft"]),
  note: z.string().max(1000).optional(),
  title: z.string().trim().min(2).max(160).optional(),
  briefGoals: z.string().max(4000).optional(),
});

export const CreateThreadRequestSchema = z.object({
  sellerName: z.string().trim().min(1),
  sellerAvatar: z.string().optional(),
  serviceId: z.string().optional(),
  initialMessage: z.string().max(2000).optional(),
});

export const AppendMessageRequestSchema = z.object({
  text: z.string().trim().min(1).max(4000),
  attachment: z
    .object({ name: z.string().min(1).max(200), size: z.string().min(1).max(40) })
    .optional(),
  offer: z
    .object({
      title: z.string().trim().min(2).max(140),
      price: z.number().positive().max(1000000),
      deliveryDays: z.number().int().min(1).max(365),
    })
    .optional(),
  linkedBrief: z
    .object({
      id: z.string().min(1),
      title: z.string().min(1).max(160),
      openCount: z.number().int().min(0),
    })
    .optional(),
});

export const AcceptOfferRequestSchema = z.object({
  messageId: z.string().min(1),
});

export const ShareCreateRequestSchema = z.object({
  kind: ShareKindSchema,
  brief: BriefSchema,
});

export const SuggestTalentRequestSchema = z.object({
  brief: BriefSchema,
});
