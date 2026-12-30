import { NextRequest, NextResponse } from "next/server";
import { AcceptOfferRequestSchema } from "@/lib/types";
import { getRequestUser } from "@/lib/auth";
import { dbGetRevision, dbRespondToOfferForUser } from "@/lib/serverDb";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = getRequestUser(request);
    if (!user) {
      return NextResponse.json({ error: "Sign in required." }, { status: 401 });
    }
    const { id } = await context.params;
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
    }

    const parsed = AcceptOfferRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid offer payload." },
        { status: 400 }
      );
    }

    const res = await dbRespondToOfferForUser(
      id,
      parsed.data.messageId,
      parsed.data.action ?? "accept",
      user,
      parsed.data.fullThreadSnapshot
    );
    if (!res.ok) {
      return NextResponse.json({ error: res.error }, { status: res.status });
    }

    return NextResponse.json(
      {
        thread: res.thread,
        order: res.order,
        brief: res.brief,
        rev: await dbGetRevision(),
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("POST /api/threads/[id]/accept-offer error:", err);
    return NextResponse.json({ error: "Could not process offer." }, { status: 500 });
  }
}
