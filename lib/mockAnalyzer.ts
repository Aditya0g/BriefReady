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
    /\b(website|web site|site|landing page|one[- ]?page|webpage|web page|portfolio|bakery)\b/.test(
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

  const firstSentence = message.split(/[.!?\n]/)[0]?.trim() ?? "";
  if (firstSentence.length >= 6) {
    return truncateAtWordBoundary(firstSentence, 52);
  }
  return `${category} Project Brief`;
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
  } else if (blogQuote && category === "Website") {
    push("Deliverables", "Blog section included", blogQuote, "unclear", {
      suggestions: [
        "Static posts updated by developer",
        "CMS (Sanity / WordPress / Notion)",
        "Drop blog for v1",
        "Something else",
      ],
      blocking: true,
    });
  }

  if (contentProvidedQuote && category === "Website") {
    push("Content Source", contentProvidedQuote, contentProvidedQuote, "confirmed", {
      blocking: false,
    });
  }

  // --- Audience ---
  const audienceQuote = matchVerbatim(
    text,
    /(?:for|targeting)\s+(?:our\s+)?(?:local\s+)?(?:customers|students|small businesses|b2b\s+teams|parents|gamers|founders|freelancers)/i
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
    /(?:my\s+(?:boss|cofounder|co-founder|manager|partner)|founder|[A-Z][a-z]+)\s+will\s+(?:approve|sign\s+off|review)|I(?:'m|\s+am)\s+the\s+decision[- ]maker/i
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
