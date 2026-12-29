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
export type ShareKind = "request" | "questions" | "answers" | "proposal";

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

export interface BriefProposal {
  id: string;
  orderId?: string;
  code: string;
  title: string;
  price: number;
  deliveryDays: number;
  note?: string;
  doerName: string;
  doerId?: string;
  giverId?: string;
  clientName?: string;
  milestones: OrderMilestone[];
  status: "pending" | "accepted" | "declined";
  createdAt: string;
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
  linkedOrderId?: string;
  linkedThreadId?: string;
  clientName?: string;
  doerName?: string;
  ownerId?: string;
  ownerRole?: UserRole;
  giverId?: string;
  assignedDoerId?: string;
  visibility?: "shared" | "private";
  isDemo?: boolean;
  isPublished?: boolean;
  proposal?: BriefProposal;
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
  token?: string;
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
export const ShareKindSchema = z.enum([
  "request",
  "questions",
  "answers",
  "proposal",
]);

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

export const OrderMilestoneSchema = z.object({
  id: z.string().min(1).max(120),
  title: z.string().trim().min(1).max(220),
  done: z.boolean(),
  sourceDimension: z.string().max(80).optional(),
});

export const BriefProposalSchema = z.object({
  id: z.string(),
  orderId: z.string().optional(),
  code: z.string(),
  title: z.string(),
  price: z.number().positive(),
  deliveryDays: z.number().int().min(1),
  note: z.string().max(2000).optional(),
  doerName: z.string(),
  doerId: z.string().optional(),
  giverId: z.string().optional(),
  clientName: z.string().optional(),
  milestones: z.array(OrderMilestoneSchema),
  status: z.enum(["pending", "accepted", "declined"]),
  createdAt: z.string(),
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
  linkedOrderId: z.string().optional(),
  linkedThreadId: z.string().optional(),
  clientName: z.string().optional(),
  doerName: z.string().optional(),
  ownerId: z.string().optional(),
  ownerRole: UserRoleSchema.optional(),
  giverId: z.string().optional(),
  assignedDoerId: z.string().optional(),
  visibility: z.enum(["shared", "private"]).optional(),
  isDemo: z.boolean().optional(),
  isPublished: z.boolean().optional(),
  proposal: BriefProposalSchema.optional(),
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

export const ORDER_STATUSES = [
  "proposed",
  "active",
  "review",
  "completed",
  "draft",
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export interface ChatAttachment {
  name: string;
  size: string;
  url?: string;
  mimeType?: string;
}

export interface OrderMilestone {
  id: string;
  title: string;
  done: boolean;
  sourceDimension?: string;
}

export interface OrderDelivery {
  id: string;
  note: string;
  attachments: ChatAttachment[];
  submittedAt: string;
}

export interface MarketplaceOrder {
  id: string;
  code: string;
  serviceId: string;
  title: string;
  sellerName: string;
  sellerAvatar: string;
  clientName?: string;
  clientAvatar?: string;
  giverId?: string;
  doerId?: string;
  image: string;
  tierLabel: string;
  status: OrderStatus;
  statusLabel: string;
  dueLabel: string;
  price: number;
  revisionsLeft: string;
  proposalNote?: string;
  briefId?: string;
  briefTitle?: string;
  briefGoals?: string;
  attachments?: string[];
  milestones?: OrderMilestone[];
  deliveries?: OrderDelivery[];
  revisionNote?: string;
  isDemo?: boolean;
  createdAt?: string;
}

export interface ChatOffer {
  id: string;
  title: string;
  price: number;
  deliveryDays: number;
  note?: string;
  status?: "pending" | "accepted" | "declined";
  accepted?: boolean;
  orderId?: string;
  briefId?: string;
}

export interface ChatLinkedBrief {
  id: string;
  title: string;
  openCount: number;
}

export interface ChatDeliveryCard {
  id: string;
  orderId: string;
  orderCode: string;
  note: string;
  attachments: ChatAttachment[];
}

export interface ChatQuestionsCard {
  briefId: string;
  briefTitle: string;
  openCount: number;
  questions: string[];
}

export interface ChatMessage {
  id: string;
  sender: "me" | "them";
  senderId?: string;
  senderRole?: UserRole;
  senderName?: string;
  text: string;
  time: string;
  attachment?: ChatAttachment;
  offer?: ChatOffer;
  linkedBrief?: ChatLinkedBrief;
  delivery?: ChatDeliveryCard;
  questionsCard?: ChatQuestionsCard;
}

export interface ConversationThread {
  id: string;
  name: string;
  avatar: string;
  clientName?: string;
  clientAvatar?: string;
  giverId?: string;
  doerId?: string;
  participantIds?: string[];
  statusText: string;
  lastTimestamp: string;
  preview: string;
  unread: boolean;
  unreadBy?: UserRole | "both" | null;
  isSpecialist?: boolean;
  isDemo?: boolean;
  orderId?: string;
  serviceId?: string;
  briefId?: string;
  messages: ChatMessage[];
}

export interface TalentMatch {
  service: ServiceItem;
  score: number;
  reasons: string[];
}

export function buildMilestonesFromBrief(brief: Brief): OrderMilestone[] {
  const priorityDims = [
    "Goal",
    "Deliverables",
    "Pages",
    "Core Features",
    "Payments",
    "Login/Accounts",
    "Accounts",
    "Platforms",
    "Format",
  ];
  const milestones: OrderMilestone[] = [];
  const used = new Set<string>();

  for (const dim of priorityDims) {
    const match = brief.items.find(
      (i) =>
        i.dimension.toLowerCase() === dim.toLowerCase() &&
        i.status === "confirmed" &&
        !i.outOfScope &&
        !used.has(i.id)
    );
    if (match && milestones.length < 4) {
      used.add(match.id);
      milestones.push({
        id: `ms-${match.id}`,
        title: `${match.dimension}: ${match.value}`,
        done: false,
        sourceDimension: match.dimension,
      });
    }
  }

  if (milestones.length === 0) {
    milestones.push({
      id: "ms-kickoff",
      title: `Kickoff scope & plan for ${brief.title}`,
      done: false,
    });
  }

  const openCount = countBlockingOpen(brief.items);
  if (openCount > 0) {
    milestones.push({
      id: "ms-open-questions",
      title: `Confirm ${openCount} remaining open ${openCount === 1 ? "question" : "questions"}`,
      done: false,
    });
  }

  milestones.push({
    id: "ms-final-qa",
    title: "Final QA against brief & handoff",
    done: false,
  });

  return milestones;
}

// --- Marketplace Zod Schemas ---

export const ChatAttachmentSchema = z.object({
  name: z.string().min(1).max(200),
  size: z.string().min(1).max(40),
  url: z.string().max(2_000_000).optional(),
  mimeType: z.string().max(120).optional(),
});

export const OrderDeliverySchema = z.object({
  id: z.string().min(1).max(120),
  note: z.string().max(2000),
  attachments: z.array(ChatAttachmentSchema).max(10),
  submittedAt: z.string(),
});

export const MarketplaceOrderSchema = z.object({
  id: z.string().min(1),
  code: z.string().min(1),
  serviceId: z.string().min(1),
  title: z.string().min(1).max(160),
  sellerName: z.string(),
  sellerAvatar: z.string(),
  clientName: z.string().optional(),
  clientAvatar: z.string().optional(),
  giverId: z.string().optional(),
  doerId: z.string().optional(),
  image: z.string(),
  tierLabel: z.string(),
  status: z.enum(ORDER_STATUSES),
  statusLabel: z.string(),
  dueLabel: z.string(),
  price: z.number(),
  revisionsLeft: z.string(),
  proposalNote: z.string().optional(),
  briefId: z.string().optional(),
  briefTitle: z.string().optional(),
  briefGoals: z.string().optional(),
  attachments: z.array(z.string()).optional(),
  milestones: z.array(OrderMilestoneSchema).optional(),
  deliveries: z.array(OrderDeliverySchema).optional(),
  revisionNote: z.string().optional(),
  isDemo: z.boolean().optional(),
  createdAt: z.string().optional(),
});

export const ChatOfferSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1).max(160),
  price: z.number(),
  deliveryDays: z.number(),
  note: z.string().optional(),
  status: z.enum(["pending", "accepted", "declined"]).optional(),
  accepted: z.boolean().optional(),
  orderId: z.string().optional(),
  briefId: z.string().optional(),
});

export const ChatLinkedBriefSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1).max(160),
  openCount: z.number().int().min(0),
});

export const ChatDeliveryCardSchema = z.object({
  id: z.string().min(1),
  orderId: z.string().min(1),
  orderCode: z.string().min(1),
  note: z.string().max(2000),
  attachments: z.array(ChatAttachmentSchema).max(10),
});

export const ChatQuestionsCardSchema = z.object({
  briefId: z.string().min(1),
  briefTitle: z.string().min(1).max(160),
  openCount: z.number().int().min(0),
  questions: z.array(z.string().max(120)).max(20),
});

export const ChatMessageSchema = z.object({
  id: z.string().min(1),
  sender: z.enum(["me", "them"]),
  senderId: z.string().optional(),
  senderRole: UserRoleSchema.optional(),
  senderName: z.string().optional(),
  text: z.string(),
  time: z.string(),
  attachment: ChatAttachmentSchema.optional(),
  offer: ChatOfferSchema.optional(),
  linkedBrief: ChatLinkedBriefSchema.optional(),
  delivery: ChatDeliveryCardSchema.optional(),
  questionsCard: ChatQuestionsCardSchema.optional(),
});

export const ConversationThreadSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  avatar: z.string(),
  clientName: z.string().optional(),
  clientAvatar: z.string().optional(),
  giverId: z.string().optional(),
  doerId: z.string().optional(),
  participantIds: z.array(z.string()).optional(),
  statusText: z.string(),
  lastTimestamp: z.string(),
  preview: z.string(),
  unread: z.boolean(),
  unreadBy: z.enum(["giver", "doer", "both"]).nullable().optional(),
  isSpecialist: z.boolean().optional(),
  isDemo: z.boolean().optional(),
  orderId: z.string().optional(),
  serviceId: z.string().optional(),
  briefId: z.string().optional(),
  messages: z.array(ChatMessageSchema).max(500),
});

export const SyncHydrateRequestSchema = z.object({
  briefs: z.array(BriefSchema).max(100).optional(),
  orders: z.array(MarketplaceOrderSchema).max(100).optional(),
  threads: z.array(ConversationThreadSchema).max(100).optional(),
});

export const CreateOrderRequestSchema = z.object({
  mode: z.enum(["checkout", "start_now", "send_proposal"]).optional(),
  serviceId: z.string().min(1).optional(),
  tierKey: z.enum(TIER_KEYS).optional(),
  title: z.string().trim().min(2).max(160),
  price: z.number().positive().max(1_000_000).optional(),
  deliveryDays: z.number().int().min(1).max(365).optional(),
  proposalNote: z.string().max(2000).optional(),
  sellerName: z.string().trim().min(1).max(120).optional(),
  clientName: z.string().trim().min(1).max(120).optional(),
  briefId: z.string().optional(),
  briefTitle: z.string().optional(),
  briefGoals: z.string().max(4000).optional(),
  briefSnapshot: BriefSchema.optional(),
  milestones: z.array(OrderMilestoneSchema).max(20).optional(),
  attachments: z.array(z.string().max(200)).max(20).optional(),
  asDraft: z.boolean().optional(),
});

export const UpdateOrderRequestSchema = z.object({
  action: z.enum([
    "accept_proposal",
    "toggle_milestone",
    "add_milestone",
    "remove_milestone",
    "submit_delivery",
    "approve",
    "request_revision",
    "update_draft",
  ]),
  milestoneId: z.string().max(120).optional(),
  milestoneTitle: z.string().trim().min(1).max(220).optional(),
  note: z.string().max(2000).optional(),
  title: z.string().trim().min(2).max(160).optional(),
  briefGoals: z.string().max(4000).optional(),
  deliveryAttachments: z.array(ChatAttachmentSchema).max(10).optional(),
  orderSnapshot: MarketplaceOrderSchema.optional(),
  briefSnapshot: BriefSchema.optional(),
});

export const ThreadSnapshotSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().max(120).optional(),
  avatar: z.string().optional(),
  clientName: z.string().trim().max(120).optional(),
  clientAvatar: z.string().optional(),
  statusText: z.string().max(160).optional(),
  isSpecialist: z.boolean().optional(),
  orderId: z.string().optional(),
  serviceId: z.string().optional(),
  briefId: z.string().optional(),
});

export const CreateThreadRequestSchema = z.object({
  sellerName: z.string().trim().max(120).optional(),
  sellerAvatar: z.string().optional(),
  clientName: z.string().trim().max(120).optional(),
  serviceId: z.string().optional(),
  briefId: z.string().optional(),
  isSpecialist: z.boolean().optional(),
  senderRole: UserRoleSchema.optional(),
  initialMessage: z.string().max(2000).optional(),
});

export const AppendMessageRequestSchema = z.object({
  clientMessageId: z.string().min(1).max(120).optional(),
  text: z.string().max(4000).optional(),
  senderRole: UserRoleSchema.optional(),
  senderName: z.string().trim().max(120).optional(),
  attachment: ChatAttachmentSchema.optional(),
  offer: z
    .object({
      title: z.string().trim().min(2).max(140),
      price: z.number().positive().max(1_000_000),
      deliveryDays: z.number().int().min(1).max(365),
      note: z.string().max(2000).optional(),
      briefId: z.string().optional(),
    })
    .optional(),
  linkedBrief: z
    .object({
      id: z.string().min(1),
      title: z.string().min(1).max(160),
      openCount: z.number().int().min(0),
    })
    .optional(),
  delivery: z
    .object({
      id: z.string().min(1),
      orderId: z.string().min(1),
      orderCode: z.string().min(1),
      note: z.string().max(2000),
      attachments: z.array(ChatAttachmentSchema).max(10),
    })
    .optional(),
  questionsCard: z
    .object({
      briefId: z.string().min(1),
      briefTitle: z.string().min(1).max(160),
      openCount: z.number().int().min(0),
      questions: z.array(z.string().max(120)).max(20),
    })
    .optional(),
  threadSnapshot: ThreadSnapshotSchema.optional(),
  fullThreadSnapshot: ConversationThreadSchema.optional(),
});

export const AcceptOfferRequestSchema = z.object({
  messageId: z.string().min(1),
  action: z.enum(["accept", "decline"]).optional(),
  responderRole: UserRoleSchema.optional(),
  threadSnapshot: ThreadSnapshotSchema.optional(),
  fullThreadSnapshot: ConversationThreadSchema.optional(),
});

export const ReplyThreadRequestSchema = z.object({
  senderRole: UserRoleSchema.optional(),
  threadSnapshot: ThreadSnapshotSchema.optional(),
  fullThreadSnapshot: ConversationThreadSchema.optional(),
});

export const ShareCreateRequestSchema = z.object({
  kind: ShareKindSchema,
  brief: BriefSchema,
});

export const SuggestTalentRequestSchema = z.object({
  brief: BriefSchema,
});

export const SignUpRequestSchema = z.object({
  name: z.string().trim().min(1, "Enter your name.").max(80),
  email: z.string().trim().email("Enter a valid email address."),
  password: z.string().min(6, "Password must be at least 6 characters."),
  role: UserRoleSchema,
});

export const SignInRequestSchema = z.object({
  email: z.string().trim().email("Enter a valid email address."),
  password: z.string().min(6, "Password must be at least 6 characters."),
  accountCert: z.string().max(4000).optional(),
});

export const GuestAuthRequestSchema = z.object({
  role: UserRoleSchema.optional(),
  existingGuestId: z.string().max(120).optional(),
});
