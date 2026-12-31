import { NextRequest, NextResponse } from "next/server";
import { UpdateReplyRequestSchema } from "@/lib/types";
import { updateReplyWithGemini } from "@/lib/gemini";
import { updateReplyWithMock } from "@/lib/mockAnalyzer";
import { getRequestUser } from "@/lib/auth";
import { checkRateLimit } from "@/lib/rateLimit";

export async function POST(request: NextRequest) {
  const rl = checkRateLimit(request, {
    scope: "ai:update-reply",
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

  const parsed = UpdateReplyRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message ?? "Invalid reply update payload.",
      },
      { status: 400 }
    );
  }

  const { brief, reply } = parsed.data;
  const headerKey = request.headers.get("x-gemini-key")?.trim();
  const envKey = process.env.GEMINI_API_KEY?.trim();
  const apiKey = headerKey || envKey || "";

  if (!apiKey) {
    const result = updateReplyWithMock(brief, reply);
    return NextResponse.json({
      ...result,
      fallbackReason: "Using offline demo analyzer — add a Gemini key in Settings for live AI.",
    });
  }

  try {
    const result = await updateReplyWithGemini(brief, reply, apiKey);
    return NextResponse.json(result);
  } catch {
    const result = updateReplyWithMock(brief, reply);
    return NextResponse.json({
      ...result,
      fallbackReason:
        "Gemini API unavailable or rate-limited — fell back to offline Demo Analyzer.",
    });
  }
}
