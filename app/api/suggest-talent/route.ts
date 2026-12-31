import { NextRequest, NextResponse } from "next/server";
import { GoogleGenAI, Type } from "@google/genai";
import { SuggestTalentRequestSchema, type TalentMatch } from "@/lib/types";
import { dbListServices } from "@/lib/serverDb";
import { matchTalentToBrief } from "@/lib/talentMatcher";
import { getRequestUser } from "@/lib/auth";
import { checkRateLimit } from "@/lib/rateLimit";

export async function POST(request: NextRequest) {
  const rl = checkRateLimit(request, {
    scope: "ai:suggest-talent",
    limit: 12,
    windowMs: 60_000,
    userId: getRequestUser(request)?.id,
  });
  if (!rl.allowed) return rl.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = SuggestTalentRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid brief payload." },
      { status: 400 }
    );
  }

  const { brief } = parsed.data;
  const services = dbListServices();
  const headerKey = request.headers.get("x-gemini-key")?.trim();
  const envKey = process.env.GEMINI_API_KEY?.trim();
  const apiKey = headerKey || envKey || "";

  if (!apiKey) {
    return NextResponse.json({
      matches: matchTalentToBrief(brief, services, 3),
      analyzedBy: "demo",
    });
  }

  try {
    const ai = new GoogleGenAI({ apiKey });
    const catalog = services.map((s) => ({
      id: s.id,
      title: s.title,
      category: s.category,
      seller: s.sellerName,
      tags: s.tags,
      startingPrice: s.startingPrice,
      deliveryDays: s.deliveryDays,
    }));

    const confirmedFacts = brief.items
      .filter((i) => i.status !== "missing")
      .map((i) => `${i.dimension}: ${i.value}`)
      .join("\n");

    const resp = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: `BRIEF:\nTitle: ${brief.title}\nCategory: ${brief.category}\nFacts:\n${confirmedFacts}\n\nSERVICES:\n${JSON.stringify(catalog)}`,
      config: {
        systemInstruction:
          "Pick the top 3 most relevant service IDs from SERVICES for the BRIEF. Provide 1-3 short factual reason tags (max 4 words each, no prose sentences). Return valid JSON only.",
        temperature: 0,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            picks: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  serviceId: { type: Type.STRING },
                  reasons: { type: Type.ARRAY, items: { type: Type.STRING } },
                },
                required: ["serviceId", "reasons"],
              },
            },
          },
          required: ["picks"],
        },
      },
    });

    if (resp.text) {
      const data = JSON.parse(resp.text) as {
        picks?: Array<{ serviceId: string; reasons: string[] }>;
      };
      const matches: TalentMatch[] = [];
      for (const pick of data.picks ?? []) {
        const svc = services.find((s) => s.id === pick.serviceId);
        if (svc && !matches.some((m) => m.service.id === svc.id)) {
          matches.push({
            service: svc,
            score: 100 - matches.length * 10,
            reasons: (pick.reasons ?? []).slice(0, 3),
          });
        }
      }
      if (matches.length > 0) {
        return NextResponse.json({
          matches: matches.slice(0, 3),
          analyzedBy: "gemini",
        });
      }
    }
  } catch {
    // Fall back to deterministic matcher
  }

  return NextResponse.json({
    matches: matchTalentToBrief(brief, services, 3),
    analyzedBy: "demo",
  });
}
