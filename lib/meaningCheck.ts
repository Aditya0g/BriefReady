import type { BriefItem, Conflict } from "./types";

const NEGATION_PATTERN =
  /\b(don't|dont|do not|doesn't|doesnt|didn't|didnt|no|not|without|never|nahi|nahin|mat|na)\b/i;

/**
 * Current-state descriptions and gerund phrases that contain words like "no",
 * "don't", "not", or "without" but do NOT exclude a requested feature.
 */
const BENIGN_NEGATION_PATTERNS: RegExp[] = [
  /\bno\s+(?:[a-z0-9-]+\s+){0,3}yet\b/gi,
  /\b(?:don't|dont|do\s+not|doesn't|doesnt|does\s+not)\s+have\s+(?:a|an|any)?\s*(?:[a-z0-9-]+\s+){0,4}yet\b/gi,
  /\bnot\s+yet\s+(?:built|launched|live|available|created|set\s+up|existing)\b/gi,
  /\bwithout\s+[a-z]+ing\b/gi,
  /\bnot\s+only\b/gi,
];

function stripBenignNegations(text: string): string {
  let cleaned = text;
  for (const pattern of BENIGN_NEGATION_PATTERNS) {
    cleaned = cleaned.replace(pattern, " ");
  }
  return cleaned;
}

const HEDGE_PATTERN =
  /\b(maybe|might|perhaps|possibly|probably|hopefully|eventually|later|tbd|unsure|shayad|dekhte|sochenge|around|roughly|or so)\b|~/i;

const SIMPLE_SCOPE_PATTERN =
  /\b(simple|one[- ]?page|single[- ]?page|basic|landing page|minimal site|small site|chhota|chhoti)\b/i;

const COMPLEX_FEATURE_PATTERN =
  /\b(login|log in|sign in|sign up|signup|auth|account|accounts|blog|payment|payments|pay online|checkout|stripe|razorpay|shop|store|e-?commerce|dashboard|admin panel|booking|marketplace)\b/gi;

const URGENCY_PATTERN =
  /\b(quickly|asap|urgent|urgently|immediately|fast|right away|jaldi|fatafat|turant)\b/i;

const CONCRETE_TIMELINE_PATTERN =
  /\b(\d+\s*(day|days|week|weeks|month|months|din|hafte|mahine)|by\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|monday|tuesday|wednesday|thursday|friday|saturday|sunday|next\s+\w+)|before\s+\w+|se\s+pehle|\d{1,2}\/\d{1,2}|\d{4}-\d{2}-\d{2})\b/i;

const TIGHT_BUDGET_PATTERN =
  /\b(cheap|tight budget|low budget|budget is tight|minimal budget|small budget|low cost|inexpensive|sasta|kam budget)\b/i;

function getWindow(source: string, quote: string, radius = 24): string {
  const index = source.indexOf(quote);
  if (index === -1) return quote;

  let start = index;
  const minStart = Math.max(0, index - radius);
  while (start > minStart && !/[.,;!\n]/.test(source[start - 1])) {
    start--;
  }

  let end = index + quote.length;
  const maxEnd = Math.min(source.length, index + quote.length + radius);
  while (end < maxEnd && !/[.,;!\n]/.test(source[end])) {
    end++;
  }

  return source.slice(start, end);
}

function findVerbatimSnippet(source: string, regex: RegExp): string | null {
  const flags = regex.flags.replace("g", "");
  const match = source.match(new RegExp(regex.source, flags));
  return match?.[0] ?? null;
}

function dedupeCaseInsensitive(values: string[]): string[] {
  const seen = new Map<string, string>();
  for (const raw of values) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (!seen.has(key)) {
      seen.set(key, trimmed);
    }
  }
  return Array.from(seen.values());
}

function makeConflictId(message: string): string {
  return `conflict-${message
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, 32)}-${message.length}`;
}

/**
 * Stage 2 Verification: Deterministic meaning check.
 * Detects negations, hedges/uncertainty, and scope conflicts.
 * Can only downgrade items to "needs_review" or add conflict warnings.
 */
export function runMeaningCheck(
  items: BriefItem[],
  sourceText: string,
  existingConflicts: Conflict[] = []
): { items: BriefItem[]; conflicts: Conflict[] } {
  const updatedItems = items.map((item) => {
    if (item.edited || item.status === "missing" || !item.quote) {
      return item;
    }

    const windowText = getWindow(sourceText, item.quote);
    const negInQuote = stripBenignNegations(item.quote).match(NEGATION_PATTERN);
    const negInWindow = stripBenignNegations(windowText).match(NEGATION_PATTERN);
    const hedgeInQuote = item.quote.match(HEDGE_PATTERN);
    const hedgeInWindow = windowText.match(HEDGE_PATTERN);

    const negationMatch = negInQuote ?? negInWindow;
    const hedgeMatch = hedgeInQuote ?? hedgeInWindow;

    if (item.status === "confirmed" && negationMatch) {
      const term = negationMatch[0];
      return {
        ...item,
        status: "needs_review" as const,
        reviewReason: `Negation detected near quote ("${term}") — confirm whether this is excluded or required.`,
        blocking: true,
      };
    }

    if (item.status === "confirmed" && hedgeMatch) {
      const term = hedgeMatch[0];
      return {
        ...item,
        status: "needs_review" as const,
        reviewReason: `Uncertainty or hedge detected ("${term}") — confirm final commitment.`,
        blocking: true,
      };
    }

    if (!item.reviewReason && negationMatch) {
      return {
        ...item,
        reviewReason: `Contains negation ("${negationMatch[0]}").`,
      };
    }
    if (!item.reviewReason && hedgeMatch) {
      return {
        ...item,
        reviewReason: `Contains hedging language ("${hedgeMatch[0]}").`,
      };
    }

    return item;
  });

  const conflicts: Conflict[] = [...existingConflicts];
  const seenMessages = new Set(existingConflicts.map((c) => c.message.toLowerCase()));

  const addConflict = (
    message: string,
    quotes: (string | null)[],
    severity: "warning" | "risk"
  ) => {
    const key = message.toLowerCase();
    if (seenMessages.has(key)) return;
    seenMessages.add(key);
    const verifiedQuotes = dedupeCaseInsensitive(
      quotes.filter((q): q is string => Boolean(q && sourceText.includes(q)))
    );
    conflicts.push({
      id: makeConflictId(message),
      message,
      quotes: verifiedQuotes,
      severity,
    });
  };

  const simpleMatch = findVerbatimSnippet(sourceText, SIMPLE_SCOPE_PATTERN);
  const complexMatches = dedupeCaseInsensitive(
    sourceText.match(COMPLEX_FEATURE_PATTERN) ?? []
  );

  if (simpleMatch && complexMatches.length > 0) {
    addConflict(
      `Scope contradiction: "${simpleMatch}" conflicts with complex features (${complexMatches.join(", ")}). Clarify whether this is an MVP or full build.`,
      [simpleMatch, ...complexMatches],
      "risk"
    );
  }

  const urgencyMatch = findVerbatimSnippet(sourceText, URGENCY_PATTERN);
  const hasConcreteTimeline = CONCRETE_TIMELINE_PATTERN.test(sourceText);
  if (urgencyMatch && !hasConcreteTimeline) {
    addConflict(
      `Urgency without a deadline: "${urgencyMatch}" was requested, but no concrete date or timeframe is specified.`,
      [urgencyMatch],
      "warning"
    );
  }

  const tightBudgetMatch = findVerbatimSnippet(sourceText, TIGHT_BUDGET_PATTERN);
  const isLargeAppOrSite =
    complexMatches.length >= 2 ||
    /\b(food delivery|marketplace|saas|mobile app)\b/i.test(sourceText);
  if (tightBudgetMatch && isLargeAppOrSite) {
    const scopeProof = complexMatches.slice(0, 3);
    addConflict(
      `Budget vs. scope risk: "${tightBudgetMatch}" may not cover the requested features (${scopeProof.join(", ") || "multi-feature build"}).`,
      [tightBudgetMatch, ...scopeProof],
      "risk"
    );
  }

  return { items: updatedItems, conflicts };
}

/**
 * Re-evaluates conflicts after a client reply or manual edit so resolved
 * warnings (e.g. urgency without a deadline after a concrete timeline is confirmed,
 * or tight budget warning after a revised budget is confirmed) are cleared automatically.
 */
export function reconcileConflicts(
  items: BriefItem[],
  sourceText: string,
  repliesText: string,
  existingConflicts: Conflict[]
): Conflict[] {
  const timelineItem = items.find((i) => i.dimension.toLowerCase() === "timeline");
  const budgetItem = items.find((i) => i.dimension.toLowerCase() === "budget");

  const hasConfirmedTimeline = Boolean(
    timelineItem &&
      timelineItem.status === "confirmed" &&
      (CONCRETE_TIMELINE_PATTERN.test(timelineItem.value) ||
        timelineItem.edited ||
        timelineItem.quoteSource === "reply")
  );

  const hasUpdatedBudget = Boolean(
    budgetItem &&
      budgetItem.status === "confirmed" &&
      (budgetItem.quoteSource === "reply" || budgetItem.edited) &&
      !TIGHT_BUDGET_PATTERN.test(budgetItem.value)
  );

  return existingConflicts.filter((conflict) => {
    const lower = conflict.message.toLowerCase();
    if (lower.includes("urgency without a deadline") && hasConfirmedTimeline) {
      return false;
    }
    if (lower.includes("budget vs. scope risk") && hasUpdatedBudget) {
      return false;
    }
    return true;
  });
}
