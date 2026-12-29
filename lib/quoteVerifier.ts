import type { BriefItem } from "./types";

/**
 * Stage 1 Verification: Deterministic verbatim quote verification.
 * Every non-missing quote must exist as an EXACT substring inside sourceText.
 * No fuzzy matching is permitted.
 */
export function verifyQuotes(items: BriefItem[], sourceText: string): BriefItem[] {
  return items.map((item) => {
    if (item.status === "missing") {
      return {
        ...item,
        value: "To be confirmed",
        quote: null,
        original: item.edited
          ? item.original
          : {
              ...item.original,
              value: "To be confirmed",
              quote: null,
            },
      };
    }

    // Human-edited items keep the user's explicit edit,
    // while still checking quote integrity if a quote is attached.
    if (item.edited) {
      if (item.quote && !sourceText.includes(item.quote)) {
        return {
          ...item,
          quote: null,
          reviewReason: "Quote could not be verified verbatim in source message",
        };
      }
      return item;
    }

    const quote = item.quote;

    if (!quote || quote.trim().length === 0) {
      if (item.status === "confirmed" || item.status === "unclear") {
        return {
          ...item,
          status: "needs_review",
          quote: null,
          reviewReason: item.reviewReason ?? "Missing verbatim source quote",
          blocking: true,
        };
      }
      return item;
    }

    // Exact substring match — zero fuzzy matching
    if (!sourceText.includes(quote)) {
      return {
        ...item,
        status: "needs_review",
        quote: null,
        reviewReason: "Quote could not be verified verbatim in source message",
        blocking: true,
      };
    }

    return item;
  });
}

/**
 * Helper to verify a single quote verbatim against a source text.
 */
export function isVerbatimQuote(quote: string | null | undefined, sourceText: string): boolean {
  if (!quote || quote.trim().length === 0) return false;
  return sourceText.includes(quote);
}
