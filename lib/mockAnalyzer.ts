import {
  CORE_DIMENSIONS,
  createBriefItem,
  type Brief,
  type BriefItem,
  type Category,
  type Conflict,
  type SupersededQuote,
} from "./types";
import { verifyQuotes } from "./quoteVerifier";
import { reconcileConflicts, runMeaningCheck } from "./meaningCheck";

function detectCategory(message: string): Category {
  const stripped = message
    .replace(
      /\b(?:don't|do not|no|not|without)\s+(?:need\s+)?(?:a\s+)?(?:mobile\s+)?app\b/gi,
      ""
    )
    .toLowerCase();
  if (
    /\b(website|web site|site|landing page|one[- ]?page|webpage|web page|portfolio|bakery|e-?commerce|ecommerce|storefront|shopify|next\.?js|web app|saas)\b/.test(
      stripped
    )
  ) {
    return "Website";
  }
  if (
    /\b(app|android|ios|mobile app|react native|flutter|food delivery)\b/.test(
      stripped
    )
  ) {
    return "App";
  }
  if (
    /\b(logo|brand|branding|figma|mockup|ui\/ux|poster|flyer|design)\b/.test(
      stripped
    )
  ) {
    return "Design";
  }
  if (
    /\b(blog post|copywriting|article|newsletter|video script|content|reels|caption)\b/.test(
      stripped
    )
  ) {
    return "Content";
  }
  return "General";
}

function matchVerbatim(source: string, pattern: RegExp): string | null {
  const match = source.match(pattern);
  return match ? match[0] : null;
}

function truncateAtWordBoundary(text: string, maxLen = 52): string {
  const cleaned = text.trim();
  if (cleaned.length <= maxLen) return cleaned;
  const sliced = cleaned.slice(0, maxLen);
  const lastSpace = sliced.lastIndexOf(" ");
  const cut = lastSpace >= 20 ? sliced.slice(0, lastSpace) : sliced;
  return `${cut.replace(/[,;:\-–\s]+$/, "")}…`;
}

function deriveTitle(message: string, category: Category): string {
  const lower = message.toLowerCase();
  if (lower.includes("bakery")) return "Bakery Website & Online Ordering";
  if (lower.includes("food delivery")) return "Food Delivery App (Hinglish)";
  if (lower.includes("modern website quickly")) return "Modern Website Brief";
  if (lower.includes("portfolio website") || lower.includes("portfolio site")) {
    return "Portfolio Website Brief";
  }

  const lines = message
    .split(/\r?\n/)
    .map((l) => l.replace(/^#+\s*/, "").replace(/^\*{1,2}(.+?)\*{1,2}$/, "$1").trim())
    .filter((l) => l.length > 0 && !/^[a-z0-9 &/\-]{2,40}:$/i.test(l));

  const firstSentence = (lines[0] ?? message.split(/[.!?\n]/)[0] ?? "").trim();
  const cleanedFirst = firstSentence
    .replace(/^(?:project\s+(?:title|name|overview|summary)|title)\s*:\s*/i, "")
    .trim();
  if (cleanedFirst.length >= 6) {
    return truncateAtWordBoundary(cleanedFirst, 52);
  }
  return `${category} Project Brief`;
}

interface TextLine {
  start: number;
  end: number;
  raw: string;
  trimmed: string;
}

function splitLinesWithOffsets(text: string): TextLine[] {
  const lines: TextLine[] = [];
  let cursor = 0;
  while (cursor <= text.length) {
    const nl = text.indexOf("\n", cursor);
    const end = nl === -1 ? text.length : nl;
    const rawWithCr = text.slice(cursor, end);
    const raw = rawWithCr.endsWith("\r") ? rawWithCr.slice(0, -1) : rawWithCr;
    const lineEnd = rawWithCr.endsWith("\r") ? end - 1 : end;
    lines.push({
      start: cursor,
      end: lineEnd,
      raw,
      trimmed: raw.trim(),
    });
    if (nl === -1) break;
    cursor = nl + 1;
  }
  return lines;
}

const BULLET_PREFIX_RE = /^(?:[-*•–—]|\d+[.)]|\[[ xX]\])\s+/;

const SECTION_HEADING_ALIASES: Array<{ dimension: string; aliases: string[] }> = [
  {
    dimension: "Goal",
    aliases: [
      "goal",
      "goals",
      "objective",
      "objectives",
      "project goal",
      "project goals",
      "project objective",
      "project objectives",
      "purpose",
      "mission",
      "overview",
      "project overview",
      "summary",
      "project summary",
      "problem",
      "problem statement",
      "vision",
    ],
  },
  {
    dimension: "Audience",
    aliases: [
      "audience",
      "target audience",
      "users",
      "target users",
      "customers",
      "target customers",
      "who it's for",
      "who it is for",
      "demographics",
      "personas",
      "user personas",
      "target market",
    ],
  },
  {
    dimension: "Deliverables",
    aliases: [
      "deliverable",
      "deliverables",
      "scope",
      "scope of work",
      "scope of work & deliverables",
      "scope of work and deliverables",
      "scope & deliverables",
      "scope and deliverables",
      "key deliverables",
      "project scope",
      "features",
      "requirements",
      "key requirements",
      "what's included",
      "whats included",
      "inclusions",
      "milestones",
    ],
  },
  {
    dimension: "Decision-maker",
    aliases: [
      "decision-maker",
      "decision maker",
      "decision-makers",
      "decision makers",
      "approver",
      "approvers",
      "stakeholder",
      "stakeholders",
      "sign-off",
      "sign off",
      "point of contact",
      "poc",
      "owner",
      "project owner",
      "client contact",
      "contact person",
      "approved by",
      "approval",
    ],
  },
  {
    dimension: "Timeline",
    aliases: [
      "timeline",
      "deadline",
      "schedule",
      "launch",
      "launch date",
      "target date",
      "target launch",
      "delivery",
      "delivery date",
      "timeframe",
      "due date",
      "milestones & timeline",
      "timeline & milestones",
    ],
  },
  {
    dimension: "Budget",
    aliases: [
      "budget",
      "pricing",
      "cost",
      "estimated budget",
      "budget range",
      "investment",
      "spend",
      "compensation",
    ],
  },
  {
    dimension: "Pages",
    aliases: ["pages", "sitemap", "site structure", "screens", "views", "sections"],
  },
  {
    dimension: "Content Source",
    aliases: [
      "content",
      "content source",
      "copy",
      "copywriting",
      "assets",
      "media",
      "images",
      "what we will provide",
      "what we'll provide",
      "what we provide",
      "what the client will provide",
      "what client will provide",
      "provided by client",
      "client provided",
      "client-provided",
      "client will provide",
      "client assets",
      "existing assets",
      "assets provided",
      "provided assets",
      "materials",
      "materials provided",
      "provided materials",
      "content & assets",
      "content and assets",
      "copy & assets",
      "copy and assets",
      "brand & content",
    ],
  },
  {
    dimension: "Login/Accounts",
    aliases: [
      "login",
      "accounts",
      "login/accounts",
      "login & accounts",
      "authentication",
      "auth",
      "user accounts",
    ],
  },
  {
    dimension: "Payments",
    aliases: [
      "payments",
      "payment",
      "billing",
      "checkout",
      "monetization",
      "pricing/payments",
      "e-commerce",
      "ecommerce",
    ],
  },
  {
    dimension: "Hosting/Domain",
    aliases: [
      "hosting",
      "domain",
      "hosting/domain",
      "hosting & domain",
      "deployment",
      "infrastructure",
      "tech stack",
      "stack",
    ],
  },
  {
    dimension: "Platforms",
    aliases: ["platforms", "platform", "devices", "os", "supported platforms"],
  },
  {
    dimension: "Core Features",
    aliases: ["core features", "app features", "functionality", "mvp features"],
  },
  {
    dimension: "Backend/Data",
    aliases: ["backend", "backend/data", "database", "api", "integrations", "data"],
  },
  {
    dimension: "Format",
    aliases: [
      "format",
      "formats",
      "file format",
      "file formats",
      "output format",
      "deliverable format",
    ],
  },
  {
    dimension: "Brand Assets",
    aliases: [
      "brand assets",
      "brand guidelines",
      "branding",
      "style guide",
      "visual references",
      "references",
    ],
  },
  {
    dimension: "Revisions",
    aliases: ["revisions", "feedback rounds", "iterations"],
  },
  {
    dimension: "Length",
    aliases: ["length", "word count", "duration"],
  },
  {
    dimension: "Tone",
    aliases: ["tone", "voice", "tone of voice", "style"],
  },
  {
    dimension: "Volume",
    aliases: ["volume", "quantity", "cadence", "frequency"],
  },
  {
    dimension: "Out of Scope",
    aliases: ["out of scope", "exclusions", "not included", "non-goals"],
  },
];

const HEADING_LOOKUP = new Map<string, string>();
for (const entry of SECTION_HEADING_ALIASES) {
  for (const alias of entry.aliases) {
    HEADING_LOOKUP.set(alias, entry.dimension);
  }
}

function normalizeHeadingKey(raw: string): string {
  return raw
    .replace(/^#+\s*/, "")
    .replace(/^\d+[.)]\s*/, "")
    .replace(/\*\*|__/g, "")
    .replace(/\s+/g, " ")
    .replace(/\s*[—–:\-]+$/, "")
    .trim()
    .toLowerCase();
}

function parseHeadingLine(
  line: string,
  category: Category
): { dimension: string; inlineValue: string } | null {
  const trimmed = line.trim();
  if (!trimmed || BULLET_PREFIX_RE.test(trimmed)) return null;

  // Strip optional leading markdown hashes & numbering first for matching
  const withoutPrefix = trimmed.replace(/^#+\s*/, "").replace(/^\d+[.)]\s*/, "");

  // Case 1: Bold heading with optional colon inside or outside (**Goals:** text / **Goals**: text)
  const boldMatch = withoutPrefix.match(/^(?:\*\*|__)(.+?)(?:\*\*|__)\s*(?::\s*(.*))?$/);
  if (boldMatch) {
    const key = normalizeHeadingKey(boldMatch[1]);
    const dim = resolveHeadingDimension(key, category);
    if (dim) {
      return { dimension: dim, inlineValue: (boldMatch[2] ?? "").trim() };
    }
  }

  // Case 2: Standard "Heading: optional inline value"
  const colonIdx = withoutPrefix.indexOf(":");
  if (colonIdx > 0 && colonIdx <= 48) {
    const candidate = withoutPrefix.slice(0, colonIdx);
    const key = normalizeHeadingKey(candidate);
    const dim = resolveHeadingDimension(key, category);
    if (dim) {
      const rest = withoutPrefix.slice(colonIdx + 1).replace(/^\*{1,2}/, "").trim();
      return { dimension: dim, inlineValue: rest };
    }
  }

  // Case 3: Standalone markdown heading or exact known section title line (e.g. "## Target Audience")
  if (trimmed.startsWith("#") || /^(?:\*\*|__).+(?:\*\*|__)$/.test(withoutPrefix) || trimmed.length <= 42) {
    const key = normalizeHeadingKey(withoutPrefix);
    const dim = resolveHeadingDimension(key, category);
    if (dim && (trimmed.startsWith("#") || !/[.!?]$/.test(trimmed))) {
      return { dimension: dim, inlineValue: "" };
    }
  }

  return null;
}

function resolveHeadingDimension(key: string, category: Category): string | null {
  const mapped = HEADING_LOOKUP.get(key);
  if (!mapped) return null;
  if (mapped === "Login/Accounts" && category === "App") return "Accounts";
  if (mapped === "Out of Scope") return "Out of Scope";
  return mapped;
}

function formatSectionValue(lines: string[], maxLen = 190): string {
  const cleaned = lines
    .map((l) =>
      l
        .trim()
        .replace(BULLET_PREFIX_RE, "")
        .replace(/\*\*|__/g, "")
        .replace(/\s+/g, " ")
        .trim()
    )
    .filter((l) => l.length > 0);
  if (cleaned.length === 0) return "";
  const joined = cleaned.join("; ");
  if (joined.length <= maxLen) return joined;
  return truncateAtWordBoundary(joined, maxLen);
}

function classifySectionValue(
  dimension: string,
  value: string
): {
  status: "confirmed" | "unclear" | "needs_review";
  suggestions?: string[];
  reviewReason?: string;
  blocking: boolean;
} {
  const lower = value.toLowerCase();

  if (
    /^(?:tbd|to be confirmed|to be decided|tbc|n\/a|none yet|unknown|pending|not sure|unsure|\?+)$/.test(
      lower
    )
  ) {
    return {
      status: "unclear",
      reviewReason: `${dimension} is marked as TBD / undecided.`,
      blocking: true,
    };
  }

  if (
    /\b(not fixed|not decided|not set|abhi fix nahi|fix nahi|undecided)\b/i.test(
      value
    )
  ) {
    return {
      status: "needs_review",
      reviewReason: `${dimension} explicitly marked as not yet decided.`,
      blocking: true,
    };
  }

  if (dimension === "Timeline") {
    const hasConcrete =
      /\b\d+\s*(?:day|days|week|weeks|month|months|din|hafte|mahine)\b|\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b|\bq[1-4]\b|\b20\d{2}\b|\d{1,2}\/\d{1,2}/i.test(
        value
      );
    const hasVague =
      /\b(quickly|asap|urgent|urgently|soon|fast|immediately|jaldi|fatafat|turant|flexible)\b/i.test(
        value
      );
    if (hasVague && !hasConcrete) {
      return {
        status: "unclear",
        suggestions: ["1 week", "2–3 weeks", "A fixed calendar date", "Something else"],
        blocking: true,
      };
    }
  }

  if (dimension === "Budget") {
    const hasAmount = /(?:₹|\$|€|£|rs\.?|inr|usd)\s*\d|\b\d[\d,]*\s*(?:k|lakh|lakhs|cr|usd|inr|dollars|rupees)\b/i.test(
      value
    );
    const hasHedge = /\b(maybe|around|roughly|approx\.?|approximately|estimate|shayad)\b|~/i.test(
      value
    );
    if (!hasAmount && /\b(tight|low|minimal|flexible|open|tbd)\b/i.test(value)) {
      return {
        status: "unclear",
        suggestions: [
          "Under $1,000 / ₹25k",
          "$1,000–$3,000 / ₹25k–₹75k",
          "Fixed ceiling amount",
          "Something else",
        ],
        blocking: true,
      };
    }
    if (hasAmount && hasHedge) {
      return {
        status: "needs_review",
        reviewReason: "Uncertain / hedged budget figure — confirm firm budget cap.",
        suggestions: [
          "Fixed cap at stated amount",
          "Flexible range (±20%)",
          "Phase scope to fit budget",
          "Something else",
        ],
        blocking: true,
      };
    }
  }

  return { status: "confirmed", blocking: false };
}

function extractStructuredSections(
  text: string,
  category: Category,
  push: (
    dimension: string,
    value: string,
    quote: string | null,
    status: "confirmed" | "unclear" | "needs_review",
    opts?: { suggestions?: string[]; reviewReason?: string; blocking?: boolean }
  ) => void
): Set<number> {
  const lines = splitLinesWithOffsets(text);
  const claimedLines = new Set<number>();

  let i = 0;
  while (i < lines.length) {
    const heading = parseHeadingLine(lines[i].raw, category);
    if (!heading) {
      i++;
      continue;
    }

    const startLineIdx = i;
    const sectionStartOffset = lines[i].start;
    let lastContentLineIdx = i;
    const valueLines: string[] = [];
    if (heading.inlineValue) {
      valueLines.push(heading.inlineValue);
    }

    let j = i + 1;
    while (j < lines.length) {
      const next = lines[j];
      if (parseHeadingLine(next.raw, category)) {
        break;
      }
      if (next.trimmed.length === 0) {
        // Allow a single blank line if the next non-blank line is a bullet item
        const peek = lines[j + 1];
        if (peek && BULLET_PREFIX_RE.test(peek.trimmed)) {
          j++;
          continue;
        }
        // If we haven't collected any body text yet, allow one blank line after heading
        if (valueLines.length === 0 && peek && peek.trimmed.length > 0 && !parseHeadingLine(peek.raw, category)) {
          j++;
          continue;
        }
        break;
      }

      valueLines.push(next.trimmed);
      lastContentLineIdx = j;
      j++;
    }

    const cleanedValue = formatSectionValue(valueLines);
    if (cleanedValue.length > 0) {
      const quote = text.slice(sectionStartOffset, lines[lastContentLineIdx].end);
      const classification = classifySectionValue(heading.dimension, cleanedValue);
      push(heading.dimension, cleanedValue, quote, classification.status, {
        suggestions: classification.suggestions,
        reviewReason: classification.reviewReason,
        blocking: classification.blocking,
      });
      for (let k = startLineIdx; k <= lastContentLineIdx; k++) {
        claimedLines.add(k);
      }
    }

    i = Math.max(j, i + 1);
  }

  return claimedLines;
}

function extractStandaloneBullets(
  text: string,
  claimedLines: Set<number>
): { value: string; quote: string } | null {
  const lines = splitLinesWithOffsets(text);
  let runStart = -1;
  let runEnd = -1;
  const collected: string[] = [];

  for (let i = 0; i < lines.length; i++) {
    if (claimedLines.has(i)) {
      if (collected.length >= 2) break;
      runStart = -1;
      collected.length = 0;
      continue;
    }
    if (BULLET_PREFIX_RE.test(lines[i].trimmed)) {
      if (runStart === -1) runStart = i;
      runEnd = i;
      collected.push(lines[i].trimmed);
    } else if (collected.length >= 2) {
      break;
    } else {
      runStart = -1;
      collected.length = 0;
    }
  }

  if (collected.length >= 2 && runStart >= 0 && runEnd >= runStart) {
    const value = formatSectionValue(collected);
    const quote = text.slice(lines[runStart].start, lines[runEnd].end);
    if (value && quote) return { value, quote };
  }
  return null;
}

function extractItemsFromText(
  text: string,
  category: Category,
  quoteSource: "original" | "reply"
): BriefItem[] {
  const items: BriefItem[] = [];
  const usedDimensions = new Set<string>();

  const push = (
    dimension: string,
    value: string,
    quote: string | null,
    status: "confirmed" | "unclear" | "needs_review",
    opts?: { suggestions?: string[]; reviewReason?: string; blocking?: boolean }
  ) => {
    if (usedDimensions.has(dimension)) return;
    if (quote && !text.includes(quote)) return;
    usedDimensions.add(dimension);
    items.push(
      createBriefItem({
        dimension,
        value,
        quote,
        quoteSource,
        valueSource: quoteSource === "reply" ? "reply" : "extracted",
        status,
        suggestions: opts?.suggestions,
        reviewReason: opts?.reviewReason,
        blocking: opts?.blocking ?? status !== "confirmed",
      })
    );
  };

  // --- 0. Structured sections & multi-line bullet lists (headings like Goals:, Target Audience:, Scope of Work & Deliverables:) ---
  const claimedLines = extractStructuredSections(text, category, push);

  // --- Timeline ---
  const diwaliTimeline = matchVerbatim(
    text,
    /Launch\s+[A-Za-z]+\s+se\s+pehle\s+karna\s+hai|[A-Za-z]+\s+se\s+pehle/i
  );
  const concreteTimeline = matchVerbatim(
    text,
    /\b(?:in\s+)?\d+\s*(?:day|days|week|weeks|month|months|din|hafte|mahine)(?:\s+mein)?\b|\bby\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*(?:\s+\d{1,2})?\b|\bby\s+(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|end of (?:the )?(?:week|month|year))\b|\bbefore\s+(?:diwali|christmas|new year|launch|[A-Z][a-z]+)\b|\bnext\s+(?:week|month|monday|friday)\b/i
  );
  const vagueTimeline = matchVerbatim(
    text,
    /\b(quickly|asap|urgent|urgently|soon|fast|immediately|jaldi|fatafat|turant)\b/i
  );

  if (diwaliTimeline) {
    const festivalMatch = diwaliTimeline.match(
      /(?:launch\s+)?([A-Za-z]+)\s+se\s+pehle/i
    );
    const milestone = festivalMatch?.[1] ?? "target milestone";
    push(
      "Timeline",
      `Before ${milestone} (exact calendar date needed)`,
      diwaliTimeline,
      "unclear",
      {
        suggestions: [
          `2 weeks before ${milestone}`,
          "Exact calendar launch date",
          "Soft launch first, full launch later",
          "Something else",
        ],
        reviewReason:
          "Relative milestone needs an exact calendar deadline and handover buffer.",
        blocking: true,
      }
    );
  } else if (concreteTimeline) {
    push("Timeline", concreteTimeline.replace(/\s+mein$/i, ""), concreteTimeline, "confirmed", {
      blocking: false,
    });
  } else if (vagueTimeline) {
    push(
      "Timeline",
      `Requested "${vagueTimeline}" — exact date unclear`,
      vagueTimeline,
      "unclear",
      {
        suggestions: [
          "1 week",
          "2–3 weeks",
          "A fixed calendar date",
          "Something else",
        ],
        blocking: true,
      }
    );
  }

  // --- Budget ---
  const hinglishBudgetUnfixed = matchVerbatim(
    text,
    /budget\s+abhi\s+fix\s+nahi\s+hai|budget\s+fix\s+nahi\s+hai|budget\s+(?:is\s+)?not\s+(?:fixed|decided|set)|no\s+budget\s+yet/i
  );
  const hedgedBudget = matchVerbatim(
    text,
    /(?:budget\s+(?:is\s+)?(?:tight|low)[,.]?\s*)?(?:maybe|around|approx\.?|roughly|~)\s*(?:₹|\$|€|£|Rs\.?|INR\s*)?\d[\d,]*(?:\s*(?:k|K|lakh|lakhs|cr|thousand|usd|inr))?/i
  );
  const exactBudget = matchVerbatim(
    text,
    /(?:₹|\$|€|£)\s?\d[\d,]*(?:\s*(?:k|K|lakh|lakhs|cr|million))?(?:\s*[-–to]+\s*(?:₹|\$|€|£)?\s?\d[\d,]*(?:\s*(?:k|K|lakh|lakhs))?)?|\b\d[\d,]*\s*(?:k|K|lakh|lakhs|USD|INR|rupees|dollars)\b/i
  );
  const tightBudgetOnly = matchVerbatim(
    text,
    /\b(budget is tight|tight budget|low budget|minimal budget|kam budget)\b/i
  );

  if (hinglishBudgetUnfixed) {
    push("Budget", "Budget not yet fixed", hinglishBudgetUnfixed, "needs_review", {
      reviewReason:
        'Negation detected ("nahi" / "not") — client explicitly stated budget is undecided.',
      suggestions: [
        "Under ₹25k / $500",
        "₹25k–₹75k / $500–$1,500",
        "₹75k+ / $1,500+",
        "Something else",
      ],
      blocking: true,
    });
  } else if (hedgedBudget) {
    push("Budget", `Tentative budget: ${hedgedBudget}`, hedgedBudget, "needs_review", {
      reviewReason: "Uncertain / hedged budget figure — confirm firm budget cap.",
      suggestions: [
        "Fixed cap at stated amount",
        "Flexible range (±20%)",
        "Phase scope to fit budget",
        "Something else",
      ],
      blocking: true,
    });
  } else if (exactBudget) {
    push("Budget", exactBudget, exactBudget, "confirmed", { blocking: false });
  } else if (tightBudgetOnly) {
    push(
      "Budget",
      `Budget described as "${tightBudgetOnly}"`,
      tightBudgetOnly,
      "unclear",
      {
        suggestions: [
          "Under $1,000 / ₹25k",
          "$1,000–$3,000 / ₹25k–₹75k",
          "Fixed ceiling amount",
          "Something else",
        ],
        blocking: true,
      }
    );
  }

  // --- Goal / Project Subject ---
  const portfolioWebsite = matchVerbatim(
    text,
    /portfolio\s+(?:website|site|webpage)/i
  );
  const foodDelivery = matchVerbatim(
    text,
    /food\s+delivery\s+ke\s+liye|food\s+delivery(?:\s+app)?/i
  );
  const bakeryGoal = matchVerbatim(
    text,
    /site\s+for\s+our\s+bakery\s+where\s+customers\s+can\s+see\s+our\s+menu|bakery\s+website|for\s+our\s+bakery/i
  );
  const generalGoal = matchVerbatim(
    text,
    /(?:we\s+need\s+(?:a|an|to)|looking\s+(?:for|to)|redesign\s+(?:our|the)|build\s+(?:a|an)|create\s+(?:a|an))\s+[^.\n]{8,110}/i
  );
  const modernStyle = matchVerbatim(text, /\bmodern\s+website\b|\bmodern\b/i);

  if (portfolioWebsite) {
    push("Goal", "Build a portfolio website", portfolioWebsite, "confirmed", {
      blocking: false,
    });
  } else if (foodDelivery) {
    push("Goal", "Build a food delivery application", foodDelivery, "confirmed", {
      blocking: false,
    });
  } else if (bakeryGoal) {
    push("Goal", "Showcase bakery menu online", bakeryGoal, "confirmed", {
      blocking: false,
    });
  } else if (modernStyle && !usedDimensions.has("Goal") && text.length < 120) {
    push(
      "Goal",
      `Style described as "${modernStyle}" — aesthetic references missing`,
      modernStyle,
      "unclear",
      {
        suggestions: [
          "Minimal & clean (Apple-like)",
          "Bold & editorial",
          "Share 2–3 reference sites",
          "Something else",
        ],
        blocking: true,
      }
    );
  } else if (generalGoal && !usedDimensions.has("Goal")) {
    push("Goal", truncateAtWordBoundary(generalGoal, 140), generalGoal, "confirmed", {
      blocking: false,
    });
  } else if (modernStyle) {
    push(
      "Goal",
      `Style described as "${modernStyle}" — aesthetic references missing`,
      modernStyle,
      "unclear",
      {
        suggestions: [
          "Minimal & clean (Apple-like)",
          "Bold & editorial",
          "Share 2–3 reference sites",
          "Something else",
        ],
        blocking: true,
      }
    );
  }

  // --- Platforms (App) ---
  const androidQuote = matchVerbatim(text, /Android\s+pe\s+chahiye|\bAndroid\b/i);
  const iosLater = matchVerbatim(
    text,
    /iOS\s+shayad\s+baad\s+mein|iOS\s+maybe\s+later|maybe\s+iOS/i
  );

  if (category === "App") {
    if (androidQuote) {
      push("Platforms", "Android", androidQuote, "confirmed", {
        blocking: false,
      });
    }
    if (iosLater) {
      push(
        "iOS Platform",
        "Deferred / tentative for later phase",
        iosLater,
        "needs_review",
        {
          reviewReason:
            'Hedging detected ("shayad" / "maybe") — confirm whether iOS is excluded from MVP.',
          suggestions: [
            "Android only for MVP",
            "Cross-platform (Flutter / React Native)",
            "Both Android & iOS at launch",
            "Something else",
          ],
          blocking: true,
        }
      );
    } else if (!androidQuote) {
      const both = matchVerbatim(
        text,
        /\b(iOS\s+and\s+Android|Android\s+and\s+iOS|both\s+platforms|cross[- ]?platform|web\s+app)\b/i
      );
      if (both) push("Platforms", both, both, "confirmed", { blocking: false });
    }
  }

  // --- Pages (Website) ---
  const onePage = matchVerbatim(
    text,
    /simple\s+one[- ]?page\s+site|one[- ]?page(?:\s+site|\s+website)?|single[- ]?page|\b\d+\s+pages?\b/i
  );
  if (onePage && (category === "Website" || category === "General")) {
    push("Pages", onePage, onePage, "confirmed", { blocking: false });
  }

  // --- Login / Accounts ---
  const loginQuote = matchVerbatim(
    text,
    /customers\s+should\s+login|user\s+login|login\s+and\s+signup|\blogin\b|\bsign\s*up\b|\baccounts?\b/i
  );
  if (loginQuote) {
    const dim = category === "App" ? "Accounts" : "Login/Accounts";
    push(dim, "Customer login / accounts requested", loginQuote, "confirmed", {
      blocking: false,
    });
  }

  // --- Payments ---
  const payQuote = matchVerbatim(
    text,
    /pay\s+online\s+for\s+custom\s+cake\s+orders|pay\s+online|\bpayments?\b|\bcheckout\b|\bstripe\b|\brazorpay\b|\be-?commerce\b/i
  );
  if (payQuote && (category === "Website" || category === "App")) {
    push("Payments", "Online payments required", payQuote, "confirmed", {
      blocking: false,
    });
  }

  // --- Deliverables (contact form, gallery, blog, etc.) ---
  const contactAndGallery = matchVerbatim(
    text,
    /contact\s+form\s+(?:and|aur)\s+gallery|gallery\s+(?:and|aur)\s+contact\s+form/i
  );
  const contactFormOnly = matchVerbatim(text, /\bcontact\s+form\b/i);
  const galleryOnly = matchVerbatim(text, /\bgallery\b/i);
  const blogQuote = matchVerbatim(text, /read\s+our\s+blog|\bblog\b/i);
  const contentProvidedQuote = matchVerbatim(
    text,
    /client\s+(?:will\s+)?provide\s+(?:all\s+)?content|we\s+(?:have|will\s+send)\s+copy/i
  );

  if (contactAndGallery) {
    push(
      "Deliverables",
      "Contact form and gallery section",
      contactAndGallery,
      "confirmed",
      { blocking: false }
    );
  } else if (contactFormOnly) {
    push("Deliverables", "Contact form", contactFormOnly, "confirmed", {
      blocking: false,
    });
  } else if (galleryOnly) {
    push("Deliverables", "Image gallery", galleryOnly, "confirmed", {
      blocking: false,
    });
  } else if (blogQuote && category === "Website" && !usedDimensions.has("Deliverables")) {
    push("Deliverables", "Blog section included", blogQuote, "unclear", {
      suggestions: [
        "Static posts updated by developer",
        "CMS (Sanity / WordPress / Notion)",
        "Drop blog for v1",
        "Something else",
      ],
      blocking: true,
    });
  } else if (!usedDimensions.has("Deliverables")) {
    const standaloneBullets = extractStandaloneBullets(text, claimedLines);
    if (standaloneBullets) {
      push("Deliverables", standaloneBullets.value, standaloneBullets.quote, "confirmed", {
        blocking: false,
      });
    }
  }

  if (contentProvidedQuote && category === "Website") {
    push("Content Source", contentProvidedQuote, contentProvidedQuote, "confirmed", {
      blocking: false,
    });
  }

  // --- Audience ---
  const audienceQuote = matchVerbatim(
    text,
    /(?:targeting|aimed\s+at|built\s+for|geared\s+towards?|designed\s+for)\s+[^.,;\n]{4,80}|(?:for|targeting)\s+(?:our\s+)?(?:local\s+)?(?:customers|students|small businesses|b2b\s+teams|parents|gamers|founders|freelancers)/i
  );
  if (audienceQuote) {
    push("Audience", audienceQuote, audienceQuote, "confirmed", {
      blocking: false,
    });
  }

  // --- Hosting / Domain ---
  const hostingQuote = matchVerbatim(
    text,
    /\b(?:we\s+(?:already\s+)?have\s+a\s+domain|vercel|netlify|aws|godaddy|wordpress|webflow|shopify|hosting\s+included)\b/i
  );
  if (hostingQuote && category === "Website") {
    push("Hosting/Domain", hostingQuote, hostingQuote, "confirmed", {
      blocking: false,
    });
  }

  // --- Negated Exclusion: Mobile App ---
  const noMobileApp = matchVerbatim(
    text,
    /We\s+don't\s+need\s+a\s+mobile\s+app\.?|don't\s+need\s+(?:a\s+)?mobile\s+app|no\s+mobile\s+app/i
  );
  if (noMobileApp) {
    push(
      "Out of Scope",
      "No mobile app needed (excluded)",
      noMobileApp,
      "needs_review",
      {
        reviewReason:
          'Negation detected ("don\'t") — verify exclusion with stakeholder before finalizing scope.',
        blocking: true,
      }
    );
  }

  // --- Decision-maker ---
  const decisionMaker = matchVerbatim(
    text,
    /(?:my\s+(?:boss|cofounder|co-founder|manager|partner)|founder|[A-Z][a-z]+)\s+will\s+(?:approve|sign\s+off|review)|I(?:'m|\s+am)\s+the\s+decision[- ]maker|(?:approved\s+by|sign[- ]?off\s+(?:by|from)|final\s+approval\s+(?:by|from))\s+[^.,;\n]{2,60}/i
  );
  if (decisionMaker) {
    push("Decision-maker", decisionMaker, decisionMaker, "confirmed", {
      blocking: false,
    });
  }

  // --- Design specific ---
  if (category === "Design") {
    const formatQuote = matchVerbatim(
      text,
      /\b(figma|pdf|svg|png|logo|pitch deck|slides|brand kit)\b/i
    );
    if (formatQuote) {
      push("Format", formatQuote, formatQuote, "confirmed", { blocking: false });
    }
    const revQuote = matchVerbatim(
      text,
      /\b(\d+\s+revisions?|unlimited revisions)\b/i
    );
    if (revQuote) {
      push("Revisions", revQuote, revQuote, "confirmed", { blocking: false });
    }
  }

  // --- Content specific ---
  if (category === "Content") {
    const lenQuote = matchVerbatim(
      text,
      /\b(\d{3,5}\s+words?|\d+\s*(?:min|minute|sec|second)s?)\b/i
    );
    if (lenQuote) {
      push("Length", lenQuote, lenQuote, "confirmed", { blocking: false });
    }
    const toneQuote = matchVerbatim(
      text,
      /\b(professional|casual|friendly|playful|formal|authoritative)\s+tone\b/i
    );
    if (toneQuote) {
      push("Tone", toneQuote, toneQuote, "confirmed", { blocking: false });
    }
    const volQuote = matchVerbatim(
      text,
      /\b(\d+\s+(?:posts?|articles?|emails?|scripts?|reels?))\b/i
    );
    if (volQuote) {
      push("Volume", volQuote, volQuote, "confirmed", { blocking: false });
    }
  }

  return items;
}

export function analyzeWithMock(
  message: string,
  requestedCategory?: Category
): {
  title: string;
  category: Category;
  items: BriefItem[];
  conflicts: Conflict[];
  analyzedBy: "demo";
} {
  const category = requestedCategory ?? detectCategory(message);
  const title = deriveTitle(message, category);

  const extracted = extractItemsFromText(message, category, "original");
  const existingDims = new Set(extracted.map((i) => i.dimension));

  const missingItems: BriefItem[] = CORE_DIMENSIONS[category]
    .filter((dim) => !existingDims.has(dim))
    .map((dim) =>
      createBriefItem({
        dimension: dim,
        value: "To be confirmed",
        quote: null,
        status: "missing",
        blocking: true,
      })
    );

  const verified = verifyQuotes([...extracted, ...missingItems], message);
  const { items, conflicts } = runMeaningCheck(verified, message);

  return {
    title,
    category,
    items,
    conflicts,
    analyzedBy: "demo",
  };
}

export function updateReplyWithMock(
  brief: Brief,
  replyText: string
): {
  updatedItems: BriefItem[];
  newlyConfirmedIds: string[];
  conflicts: Conflict[];
  supersededQuotes: Record<string, SupersededQuote>;
  analyzedBy: "demo";
} {
  const extracted = extractItemsFromText(replyText, brief.category, "reply");
  const verified = verifyQuotes(extracted, replyText);
  const checked = runMeaningCheck(verified, replyText, brief.conflicts);

  const byDim = new Map(checked.items.map((item) => [item.dimension, item]));
  const newlyConfirmedIds: string[] = [];
  const supersededQuotes: Record<string, SupersededQuote> = {
    ...(brief.supersededQuotes ?? {}),
  };

  const updatedItems = brief.items.map((existing) => {
    const match = byDim.get(existing.dimension);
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

    const updatedSnapshot = {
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
      ...updatedSnapshot,
      edited: false,
      original: { ...updatedSnapshot },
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
    analyzedBy: "demo",
  };
}
