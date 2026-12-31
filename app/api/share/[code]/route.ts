import { NextRequest, NextResponse } from "next/server";
import { dbGetShare } from "@/lib/serverDb";
import { verifyQuotes } from "@/lib/quoteVerifier";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  const { code } = await context.params;
  const payload = await dbGetShare(code);
  if (!payload) {
    return NextResponse.json({ error: "Share link not found." }, { status: 404 });
  }

  const fullSource = [
    payload.brief.sourceMessage,
    ...payload.brief.replies.map((r) => r.text),
  ].join("\n");

  return NextResponse.json({
    payload: {
      ...payload,
      brief: {
        ...payload.brief,
        items: verifyQuotes(payload.brief.items, fullSource),
      },
    },
  });
}
