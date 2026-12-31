import { NextRequest, NextResponse } from "next/server";
import { AnalyzeRequestSchema } from "@/lib/types";
import { analyzeWithGemini } from "@/lib/gemini";
import { analyzeWithMock } from "@/lib/mockAnalyzer";
import { getRequestUser } from "@/lib/auth";
import { checkRateLimit } from "@/lib/rateLimit";

export async function GET() {
  return NextResponse.json({
    serverKey: Boolean(process.env.GEMINI_API_KEY?.trim()),
  });
}

export async function POST(request: NextRequest) {
  const rl = checkRateLimit(request, {
    scope: "ai:analyze",
    limit: 12,
    windowMs: 60_000,
    userId: getRequestUser(request)?.id,
  });
  if (!rl.allowed) return rl.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body." },
      { status: 400 }
    );
  }

  const parsed = AnalyzeRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message ?? "Invalid message payload.",
      },
      { status: 400 }
    );
  }

  const { message, category } = parsed.data;
  const headerKey = request.headers.get("x-gemini-key")?.trim();
  const envKey = process.env.GEMINI_API_KEY?.trim();
  const apiKey = headerKey || envKey || "";

  if (!apiKey) {
    const result = analyzeWithMock(message, category);
    return NextResponse.json({
      ...result,
      fallbackReason: "Using offline demo analyzer — add a Gemini key in Settings for live AI.",
    });
  }

  try {
    const result = await analyzeWithGemini(message, apiKey, category);
    return NextResponse.json(result);
  } catch {
    // Graceful fallback on rate-limit (429), invalid key, network error, or malformed output
    const result = analyzeWithMock(message, category);
    return NextResponse.json({
      ...result,
      fallbackReason:
        "Gemini API unavailable or rate-limited — fell back to offline Demo Analyzer.",
    });
  }
}
