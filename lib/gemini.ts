import { GoogleGenAI, Type } from "@google/genai";
import {
  CORE_DIMENSIONS,
  ModelAuditSchema,
  ModelExtractionSchema,
  ModelReplyUpdateSchema,
  createBriefItem,
  type Brief,
  type BriefItem,
  type Category,
  type Conflict,
  type SupersededQuote,
} from "./types";
import { verifyQuotes } from "./quoteVerifier";
import { reconcileConflicts, runMeaningCheck } from "./meaningCheck";

const MODEL_NAME = "gemini-2.5-flash";

const EXTRACTION_SYSTEM_PROMPT = `You are BriefReady, a strict project brief extraction engine.
Your job is to extract ONLY facts explicitly stated in the client's message.

CRITICAL RULES:
1. NEVER guess, assume, invent, or infer missing deadlines, budgets, features, audiences, or deliverables.
2. Every extracted item MUST include a "quote" copied CHARACTER-FOR-CHARACTER (exact verbatim substring) from the client's message.
3. Preserve Hinglish, slang, typos, and mixed languages WORD-FOR-WORD exactly as typed in the quote. Do not translate or normalize quotes.
4. For the "value" field, write a clean, concise normalized summary in English (e.g. "Before Diwali (exact date needed)") while keeping the verbatim Hinglish inside "quote".
5. If something is vague or ambiguous (e.g. "quickly", "modern", "soon", "jaldi"), set status to "unclear" and provide 3–4 short suggested options in "suggestions".
6. If something contains negation ("don't", "no", "without", "nahi") or uncertainty ("maybe", "might", "shayad"), set status to "needs_review" and explain why in "reviewReason".
7. Omit any core dimension that is not mentioned at all in the message (code will automatically mark omitted dimensions as "To be confirmed").
8. Flag scope contradictions (e.g., "simple one-page site" + "login, blog, payments") in "conflicts" with exact verbatim quotes. Deduplicate flagged keywords case-insensitively (never list both "checkout" and "Checkout").
9. Reliably extract fields from structured headings and multi-line bullet lists (e.g., "Goals:", "Target Audience:", "Scope of Work & Deliverables:", "Decision-maker:", "Timeline:", "Budget:", "Pages:", "Hosting/Domain:") — keep every "quote" as an exact verbatim substring copied from the message.
10. Return valid JSON matching the schema only.`;

const AUDIT_SYSTEM_PROMPT = `You are BriefReady's second-pass skepticism auditor.
Review the extracted brief items against the original client message.
You may ONLY:
- Downgrade items to "needs_review" if they contain hidden negation, hedging, conditionality, or over-interpretation.
- Add scope/budget/timeline conflict warnings with exact verbatim quotes.
Never upgrade an item to confirmed or invent new facts.`;

const REPLY_SYSTEM_PROMPT = `You are BriefReady. A client has replied to open questions on an existing project brief.
Extract ONLY answers explicitly stated in the CLIENT REPLY that address open items.
RULES:
1. Every "quote" MUST be copied CHARACTER-FOR-CHARACTER from the CLIENT REPLY (never from the original brief).
2. Preserve Hinglish word-for-word in quotes.
3. If the reply is vague or hedged ("maybe", "shayad", "around"), mark status "unclear" or "needs_review".
4. Do not invent answers for unanswered questions.
5. Return only dimensions that were actually addressed in the reply.`;

function safeParseJson(raw: string): unknown {
  const trimmed = raw.trim();
  const unfenced = trimmed
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/\s*```$/i, "");
  return JSON.parse(unfenced);
}

function makeConflictId(message: string): string {
  return `conflict-ai-${message
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, 28)}-${message.length}`;
}

export async function analyzeWithGemini(
  message: string,
  apiKey: string,
  requestedCategory?: Category
): Promise<{
  title: string;
  category: Category;
  items: BriefItem[];
  conflicts: Conflict[];
  analyzedBy: "gemini";
}> {
  const ai = new GoogleGenAI({ apiKey });

  const prompt = [
    requestedCategory
      ? `Target category: ${requestedCategory}`
      : `Choose the best category from: Website, App, Design, Content, General.`,
    requestedCategory
      ? `Relevant core dimensions: ${CORE_DIMENSIONS[requestedCategory].join(", ")}`
      : `Use standard project dimensions such as Goal, Audience, Timeline, Budget, Deliverables, Decision-maker, Pages, Login/Accounts, Payments, Platforms, Core Features.`,
    ``,
    `CLIENT MESSAGE (copy quotes verbatim from here):`,
    `"""`,
    message,
    `"""`,
  ].join("\n");

  const response = await ai.models.generateContent({
    model: MODEL_NAME,
    contents: prompt,
    config: {
      systemInstruction: EXTRACTION_SYSTEM_PROMPT,
      temperature: 0,
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          category: {
            type: Type.STRING,
            enum: ["Website", "App", "Design", "Content", "General"],
          },
          items: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                dimension: { type: Type.STRING },
                value: { type: Type.STRING },
                quote: { type: Type.STRING, nullable: true },
                status: {
                  type: Type.STRING,
                  enum: ["confirmed", "unclear", "needs_review"],
                },
                suggestions: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                reviewReason: { type: Type.STRING },
              },
              required: ["dimension", "value", "quote", "status"],
            },
          },
          conflicts: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                message: { type: Type.STRING },
                quotes: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                severity: { type: Type.STRING, enum: ["warning", "risk"] },
              },
              required: ["message", "quotes", "severity"],
            },
          },
        },
        required: ["title", "category", "items"],
      },
    },
  });

  const text = response.text;
  if (!text) throw new Error("Empty response from Gemini");

  const parsed = ModelExtractionSchema.safeParse(safeParseJson(text));
  if (!parsed.success) {
    throw new Error(`Invalid Gemini extraction schema: ${parsed.error.message}`);
  }

  const category: Category = requestedCategory ?? parsed.data.category;

  const extractedItems: BriefItem[] = parsed.data.items.map((rawItem) =>
    createBriefItem({
      dimension: rawItem.dimension,
      value: rawItem.value,
      quote: rawItem.quote,
      quoteSource: "original",
      valueSource: "extracted",
      status: rawItem.status,
      suggestions: rawItem.suggestions,
      reviewReason: rawItem.reviewReason,
      blocking: rawItem.status !== "confirmed",
    })
  );

  const seenDims = new Set<string>();
  const uniqueExtracted = extractedItems.filter((item) => {
    const key = item.dimension.toLowerCase();
    if (seenDims.has(key)) return false;
    seenDims.add(key);
    return true;
  });

  const missingItems: BriefItem[] = CORE_DIMENSIONS[category]
    .filter((dim) => !seenDims.has(dim.toLowerCase()))
    .map((dim) =>
      createBriefItem({
        dimension: dim,
        value: "To be confirmed",
        quote: null,
        status: "missing",
        blocking: true,
      })
    );

  const stage1 = verifyQuotes([...uniqueExtracted, ...missingItems], message);

  const initialConflicts: Conflict[] = (parsed.data.conflicts ?? []).map((c) => ({
    id: makeConflictId(c.message),
    message: c.message,
    quotes: c.quotes.filter((q) => message.includes(q)),
    severity: c.severity,
  }));

  const checkedStage2 = runMeaningCheck(stage1, message, initialConflicts);
  let items = checkedStage2.items;
  const conflicts = checkedStage2.conflicts;

  try {
    const auditItems = items
      .filter((i) => i.status !== "missing")
      .map((i) => ({
        dimension: i.dimension,
        value: i.value,
        quote: i.quote,
        status: i.status,
      }));

    if (auditItems.length > 0) {
      const auditResp = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: `CLIENT MESSAGE:\n"""\n${message}\n"""\n\nEXTRACTED ITEMS:\n${JSON.stringify(auditItems, null, 2)}`,
        config: {
          systemInstruction: AUDIT_SYSTEM_PROMPT,
          temperature: 0,
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              downgrades: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    dimension: { type: Type.STRING },
                    reason: { type: Type.STRING },
                  },
                  required: ["dimension", "reason"],
                },
              },
              conflicts: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    message: { type: Type.STRING },
                    quotes: { type: Type.ARRAY, items: { type: Type.STRING } },
                    severity: { type: Type.STRING, enum: ["warning", "risk"] },
                  },
                  required: ["message", "quotes", "severity"],
                },
              },
            },
          },
        },
      });

      if (auditResp.text) {
        const auditParsed = ModelAuditSchema.safeParse(safeParseJson(auditResp.text));
        if (auditParsed.success) {
          const downgradeMap = new Map(
            (auditParsed.data.downgrades ?? []).map((d) => [
              d.dimension.toLowerCase(),
              d.reason,
            ])
          );
          items = items.map((item) => {
            if (item.status === "missing" || item.edited) return item;
            const reason = downgradeMap.get(item.dimension.toLowerCase());
            if (reason && item.status === "confirmed") {
              return {
                ...item,
                status: "needs_review" as const,
                reviewReason: reason,
                blocking: true,
              };
            }
            return item;
          });

          const existingConflictKeys = new Set(
            conflicts.map((c) => c.message.toLowerCase())
          );
          for (const c of auditParsed.data.conflicts ?? []) {
            if (!existingConflictKeys.has(c.message.toLowerCase())) {
              existingConflictKeys.add(c.message.toLowerCase());
              conflicts.push({
                id: makeConflictId(c.message),
                message: c.message,
                quotes: c.quotes.filter((q) => message.includes(q)),
                severity: c.severity,
              });
            }
          }
        }
      }
    }
  } catch {
    // Stage 2a deterministic check already ran
  }

  return {
    title: parsed.data.title,
    category,
    items,
    conflicts,
    analyzedBy: "gemini",
  };
}

export async function updateReplyWithGemini(
  brief: Brief,
  replyText: string,
  apiKey: string
): Promise<{
  updatedItems: BriefItem[];
  newlyConfirmedIds: string[];
  conflicts: Conflict[];
  supersededQuotes: Record<string, SupersededQuote>;
  analyzedBy: "gemini";
}> {
  const ai = new GoogleGenAI({ apiKey });

  const openItems = brief.items
    .filter((i) => i.status !== "confirmed")
    .map((i) => ({ dimension: i.dimension, status: i.status, value: i.value }));

  const prompt = [
    `OPEN BRIEF ITEMS TO MATCH:`,
    JSON.stringify(openItems, null, 2),
    ``,
    `CLIENT REPLY (copy quotes verbatim from this reply):`,
    `"""`,
    replyText,
    `"""`,
  ].join("\n");

  const response = await ai.models.generateContent({
    model: MODEL_NAME,
    contents: prompt,
    config: {
      systemInstruction: REPLY_SYSTEM_PROMPT,
      temperature: 0,
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          updates: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                dimension: { type: Type.STRING },
                value: { type: Type.STRING },
                quote: { type: Type.STRING, nullable: true },
                status: {
                  type: Type.STRING,
                  enum: ["confirmed", "unclear", "needs_review"],
                },
                suggestions: { type: Type.ARRAY, items: { type: Type.STRING } },
                reviewReason: { type: Type.STRING },
              },
              required: ["dimension", "value", "quote", "status"],
            },
          },
          conflicts: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                message: { type: Type.STRING },
                quotes: { type: Type.ARRAY, items: { type: Type.STRING } },
                severity: { type: Type.STRING, enum: ["warning", "risk"] },
              },
              required: ["message", "quotes", "severity"],
            },
          },
        },
        required: ["updates"],
      },
    },
  });

  if (!response.text) throw new Error("Empty reply update response from Gemini");
  const parsed = ModelReplyUpdateSchema.safeParse(safeParseJson(response.text));
  if (!parsed.success) {
    throw new Error(`Invalid reply update schema: ${parsed.error.message}`);
  }

  const candidateItems = parsed.data.updates.map((u) =>
    createBriefItem({
      dimension: u.dimension,
      value: u.value,
      quote: u.quote,
      quoteSource: "reply",
      valueSource: "reply",
      status: u.status,
      suggestions: u.suggestions,
      reviewReason: u.reviewReason,
      blocking: u.status !== "confirmed",
    })
  );

  const verified = verifyQuotes(candidateItems, replyText);

  const aiConflicts: Conflict[] = [
    ...brief.conflicts,
    ...(parsed.data.conflicts ?? []).map((c) => ({
      id: makeConflictId(c.message),
      message: c.message,
      quotes: c.quotes.filter((q) => replyText.includes(q)),
      severity: c.severity,
    })),
  ];

  const checked = runMeaningCheck(verified, replyText, aiConflicts);
  const byDim = new Map(checked.items.map((i) => [i.dimension.toLowerCase(), i]));
  const newlyConfirmedIds: string[] = [];
  const supersededQuotes: Record<string, SupersededQuote> = {
    ...(brief.supersededQuotes ?? {}),
  };

  const updatedItems = brief.items.map((existing) => {
    const match = byDim.get(existing.dimension.toLowerCase());
    if (!match) return existing;

    if (existing.edited) {
      return {
        ...existing,
        suggestions: Array.from(
          new Set([
            ...(existing.suggestions ?? []),
            `Client reply: "${match.value}"`,
          ])
        ),
      };
    }

    if (existing.status === "confirmed") return existing;

    newlyConfirmedIds.push(existing.id);

    if (existing.quote && existing.quoteSource !== "reply") {
      supersededQuotes[existing.id] = {
        oldValue: existing.value,
        oldQuote: existing.quote,
        replacedAt: new Date().toISOString(),
      };
    }

    const snapshot = {
      id: existing.id,
      dimension: existing.dimension,
      value: match.value,
      quote: match.quote,
      quoteSource: "reply" as const,
      originalQuote: existing.quote ?? existing.originalQuote,
      valueSource: "reply" as const,
      status: match.status,
      suggestions: match.suggestions,
      reviewReason: match.reviewReason,
      blocking: match.status !== "confirmed",
    };
    return {
      ...snapshot,
      edited: false,
      original: { ...snapshot },
    };
  });

  const allReplies = [...brief.replies.map((r) => r.text), replyText].join("\n");
  const reconciled = reconcileConflicts(
    updatedItems,
    brief.sourceMessage,
    allReplies,
    checked.conflicts
  );

  return {
    updatedItems,
    newlyConfirmedIds,
    conflicts: reconciled,
    supersededQuotes,
    analyzedBy: "gemini",
  };
}
