import { analyzeWithMock } from "./mockAnalyzer";
import type { Brief } from "./types";

const SEED_SOURCES: Array<{
  id: string;
  message: string;
  hoursAgo: number;
}> = [
  {
    id: "seed-modern-website",
    message: "Build a modern website quickly.",
    hoursAgo: 2,
  },
  {
    id: "seed-bakery-conflict",
    message:
      "We need a simple one-page site for our bakery where customers can see our menu. Also customers should login, read our blog, and pay online for custom cake orders. Budget is tight, maybe ₹20k. We don't need a mobile app.",
    hoursAgo: 18,
  },
  {
    id: "seed-hinglish-delivery",
    message:
      "Bhai ek app banana hai food delivery ke liye, Android pe chahiye, iOS shayad baad mein. Launch Diwali se pehle karna hai, budget abhi fix nahi hai.",
    hoursAgo: 46,
  },
];

export function createSeedBriefs(): Brief[] {
  const now = Date.now();
  return SEED_SOURCES.map((entry) => {
    const analyzed = analyzeWithMock(entry.message);
    const ts = new Date(now - entry.hoursAgo * 60 * 60 * 1000).toISOString();
    return {
      id: entry.id,
      title: analyzed.title,
      category: analyzed.category,
      sourceMessage: entry.message,
      items: analyzed.items,
      conflicts: analyzed.conflicts,
      replies: [],
      analyzedBy: analyzed.analyzedBy,
      createdAt: ts,
      updatedAt: ts,
    };
  });
}
