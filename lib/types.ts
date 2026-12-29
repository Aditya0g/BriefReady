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

export type QuoteSource = "original" | "reply";
export type ThemeMode = "light" | "dark" | "system";
export type AnalyzerSource = "gemini" | "demo";

export interface BriefItemSnapshot {
  id: string;
  dimension: string;
  value: string;
  quote: string | null;
  quoteSource?: QuoteSource;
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

export interface Brief {
  id: string;
  title: string;
  category: Category;
  sourceMessage: string;
  items: BriefItem[];
  conflicts: Conflict[];
  replies: ReplyEntry[];
  analyzedBy: AnalyzerSource;
  createdAt: string;
  updatedAt: string;
}

export interface UserSession {
  id: string;
  email: string;
  name: string;
  isGuest: boolean;
  signedInAt: string;
}

export interface LocalAccount {
  id: string;
  email: string;
  name: string;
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
    quoteSource: snapshot.quoteSource,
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
    (item) => item.blocking && item.status !== "confirmed"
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

export const BriefItemSnapshotSchema = z.object({
  id: z.string(),
  dimension: z.string(),
  value: z.string(),
  quote: z.string().nullable(),
  quoteSource: z.enum(["original", "reply"]).optional(),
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

export const BriefSchema = z.object({
  id: z.string(),
  title: z.string(),
  category: CategorySchema,
  sourceMessage: z.string(),
  items: z.array(BriefItemSchema),
  conflicts: z.array(ConflictSchema),
  replies: z.array(ReplyEntrySchema),
  analyzedBy: z.enum(["gemini", "demo"]),
  createdAt: z.string(),
  updatedAt: z.string(),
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
