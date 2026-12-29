import type { ItemStatus } from "./types";

export interface QuoteTarget {
  id: string;
  quote: string;
  status: ItemStatus;
}

export interface TextSegment {
  text: string;
  itemId?: string;
  status?: ItemStatus;
  isHighlight: boolean;
}

/**
 * Splits raw source text into non-overlapping segments so exact verbatim quotes
 * can be rendered as <mark> elements and scrolled to by item ID.
 */
export function buildHighlightSegments(
  sourceText: string,
  targets: QuoteTarget[]
): TextSegment[] {
  if (!sourceText) return [];

  interface Range {
    start: number;
    end: number;
    id: string;
    status: ItemStatus;
  }

  const ranges: Range[] = [];
  for (const t of targets) {
    if (!t.quote || t.quote.trim().length === 0) continue;
    const start = sourceText.indexOf(t.quote);
    if (start === -1) continue;
    ranges.push({
      start,
      end: start + t.quote.length,
      id: t.id,
      status: t.status,
    });
  }

  // Sort by start ascending; prefer shorter/more specific match if tied
  ranges.sort((a, b) => a.start - b.start || a.end - b.end);

  const merged: Range[] = [];
  for (const r of ranges) {
    const prev = merged[merged.length - 1];
    if (!prev || r.start >= prev.end) {
      merged.push(r);
    }
  }

  const segments: TextSegment[] = [];
  let cursor = 0;

  for (const r of merged) {
    if (r.start > cursor) {
      segments.push({
        text: sourceText.slice(cursor, r.start),
        isHighlight: false,
      });
    }
    segments.push({
      text: sourceText.slice(r.start, r.end),
      itemId: r.id,
      status: r.status,
      isHighlight: true,
    });
    cursor = r.end;
  }

  if (cursor < sourceText.length) {
    segments.push({
      text: sourceText.slice(cursor),
      isHighlight: false,
    });
  }

  return segments;
}
