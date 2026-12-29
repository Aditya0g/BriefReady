import type { ItemStatus } from "./types";

export interface QuoteTarget {
  id: string;
  quote: string;
  status: ItemStatus;
  superseded?: boolean;
  label?: string;
}

export interface TextSegment {
  text: string;
  itemIds: string[];
  status?: ItemStatus;
  superseded?: boolean;
  labels: string[];
  isHighlight: boolean;
}

const STATUS_PRIORITY: Record<ItemStatus, number> = {
  needs_review: 4,
  unclear: 3,
  confirmed: 2,
  missing: 1,
};

/**
 * Splits raw source text into atomic segments using interval boundary segmentation.
 * Unlike greedy non-overlapping matching, EVERY quote target — including overlapping
 * quotes such as Goal and Pages — maps cleanly to one or more <mark> spans.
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
    superseded: boolean;
    label?: string;
  }

  const ranges: Range[] = [];
  const boundaries = new Set<number>([0, sourceText.length]);

  for (const t of targets) {
    if (!t.quote || t.quote.trim().length === 0) continue;
    const start = sourceText.indexOf(t.quote);
    if (start === -1) continue;
    const end = start + t.quote.length;
    ranges.push({
      start,
      end,
      id: t.id,
      status: t.status,
      superseded: Boolean(t.superseded),
      label: t.label,
    });
    boundaries.add(start);
    boundaries.add(end);
  }

  const sortedPoints = Array.from(boundaries).sort((a, b) => a - b);
  const segments: TextSegment[] = [];

  for (let i = 0; i < sortedPoints.length - 1; i++) {
    const start = sortedPoints[i];
    const end = sortedPoints[i + 1];
    if (end <= start) continue;

    const covering = ranges.filter((r) => r.start <= start && r.end >= end);
    const text = sourceText.slice(start, end);

    if (covering.length === 0) {
      segments.push({
        text,
        itemIds: [],
        labels: [],
        isHighlight: false,
      });
      continue;
    }

    // Prefer non-superseded highest-priority status for background tint
    const activeCovering = covering.filter((r) => !r.superseded);
    const pool = activeCovering.length > 0 ? activeCovering : covering;
    const primary = pool.reduce((best, cur) =>
      STATUS_PRIORITY[cur.status] > STATUS_PRIORITY[best.status] ? cur : best
    );

    const itemIds = Array.from(new Set(covering.map((r) => r.id)));
    const labels = Array.from(
      new Set(covering.map((r) => r.label).filter((l): l is string => Boolean(l)))
    );

    segments.push({
      text,
      itemIds,
      status: primary.status,
      superseded: activeCovering.length === 0,
      labels,
      isHighlight: true,
    });
  }

  return segments;
}
