import type { Brief, ServiceItem, TalentMatch } from "./types";

const CATEGORY_HINTS: Record<string, string[]> = {
  Website: ["Web Development", "UI/UX & Design Systems", "Copywriting"],
  App: ["UI/UX & Design Systems", "Web Development"],
  Design: ["UI/UX & Design Systems", "Brand Strategy", "3D & Industrial"],
  Content: ["Copywriting", "Video & Motion", "Brand Strategy"],
  General: ["Web Development", "UI/UX & Design Systems", "Brand Strategy"],
};

const KEYWORD_MAP: Array<{ terms: RegExp; serviceTags: string[]; label: string }> = [
  {
    terms: /\b(stripe|razorpay|pay|payment|checkout|store|shop|e-?commerce|saas|subscription)\b/i,
    serviceTags: ["Stripe Billing", "Next.js", "TypeScript"],
    label: "Checkout & billing",
  },
  {
    terms: /\b(next\.?js|react|website|web|landing|blog|login|account|menu|bakery)\b/i,
    serviceTags: ["Next.js", "TypeScript", "CI/CD Ready"],
    label: "Web build",
  },
  {
    terms: /\b(ios|android|mobile|app|onboarding|figma|ui|ux|design system)\b/i,
    serviceTags: ["Figma Variables", "iOS & Android", "UX Audit", "Auto-Layout 5.0"],
    label: "App & UI flows",
  },
  {
    terms: /\b(logo|brand|identity|visual|rebrand|palette)\b/i,
    serviceTags: ["Logo System", "Brand Book", "Typography"],
    label: "Brand identity",
  },
  {
    terms: /\b(copy|content|blog|seo|headline|messaging|email|write)\b/i,
    serviceTags: ["Landing Copy", "Positioning", "UX Microcopy"],
    label: "Copy & messaging",
  },
  {
    terms: /\b(video|film|launch|reel|motion|promo|animation)\b/i,
    serviceTags: ["DaVinci Color", "Motion Titles", "16:9 + 9:16"],
    label: "Launch video",
  },
  {
    terms: /\b(3d|render|hardware|cad|product shot|packaging)\b/i,
    serviceTags: ["Blender / Octane", "4K Stills", "CAD Cleanup"],
    label: "3D visuals",
  },
  {
    terms: /\b(quickly|asap|urgent|fast|jaldi|1 week|soon)\b/i,
    serviceTags: [],
    label: "Fast turnaround",
  },
];

export function matchTalentToBrief(
  brief: Brief,
  services: ServiceItem[],
  limit = 3
): TalentMatch[] {
  const combinedText = [
    brief.title,
    brief.category,
    brief.sourceMessage,
    ...brief.items
      .filter((i) => i.status !== "missing")
      .map((i) => `${i.dimension} ${i.value} ${i.quote ?? ""}`),
  ]
    .join(" ")
    .toLowerCase();

  const preferredCategories = CATEGORY_HINTS[brief.category] ?? [];

  const scored: TalentMatch[] = services.map((service) => {
    let score = 0;
    const reasons: string[] = [];

    const catIdx = preferredCategories.indexOf(service.category);
    if (catIdx === 0) {
      score += 45;
      reasons.push(service.category);
    } else if (catIdx === 1) {
      score += 25;
      reasons.push(service.breadcrumb);
    } else if (catIdx === 2) {
      score += 12;
    }

    for (const rule of KEYWORD_MAP) {
      if (!rule.terms.test(combinedText)) continue;
      if (rule.label === "Fast turnaround" && service.deliveryDays <= 3) {
        score += 15;
        reasons.push(`${service.deliveryDays}-day delivery`);
        continue;
      }
      const matchesTag = service.tags.some((t) =>
        rule.serviceTags.some((st) => t.toLowerCase().includes(st.toLowerCase()))
      );
      if (matchesTag) {
        score += 22;
        if (!reasons.includes(rule.label)) {
          reasons.push(rule.label);
        }
      }
    }

    // Small token overlap boost with service title/tags
    const haystack = `${service.title} ${service.tags.join(" ")}`.toLowerCase();
    for (const token of combinedText.split(/[^a-z0-9]+/)) {
      if (token.length >= 4 && haystack.includes(token)) {
        score += 3;
      }
    }

    if (service.rating >= 4.9) {
      score += 6;
    }

    if (reasons.length === 0) {
      reasons.push(`${service.deliveryDays}-day delivery`);
    }

    return {
      service,
      score,
      reasons: reasons.slice(0, 3),
    };
  });

  return scored
    .sort((a, b) => b.score - a.score || b.service.rating - a.service.rating)
    .slice(0, limit);
}
