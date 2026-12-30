import { NextRequest, NextResponse } from "next/server";
import { AppendMessageRequestSchema } from "@/lib/types";
import { getRequestUser } from "@/lib/auth";
import {
  dbAppendMessageForUser,
  dbGetRevision,
  dbMarkThreadReadForUser,
} from "@/lib/serverDb";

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

    const parsed = AppendMessageRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid message payload." },
        { status: 400 }
      );
    }

    const res = await dbAppendMessageForUser(id, parsed.data, user);
    if (!res.ok) {
      return NextResponse.json({ error: res.error }, { status: res.status });
    }

    return NextResponse.json(
      { thread: res.thread, rev: await dbGetRevision() },
      { status: 201 }
    );
  } catch (err) {
    console.error("POST /api/threads/[id]/messages error:", err);
    return NextResponse.json({ error: "Could not send message." }, { status: 500 });
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = getRequestUser(request);
    if (!user) {
      return NextResponse.json({ error: "Sign in required." }, { status: 401 });
    }
    const { id } = await context.params;
    const thread = await dbMarkThreadReadForUser(id, user);
    if (!thread) {
      return NextResponse.json({ thread: null, rev: await dbGetRevision() });
    }
    return NextResponse.json({ thread, rev: await dbGetRevision() });
  } catch (err) {
    console.error("PATCH /api/threads/[id]/messages error:", err);
    return NextResponse.json({ error: "Could not mark read." }, { status: 500 });
  }
}
