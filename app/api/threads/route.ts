import { NextRequest, NextResponse } from "next/server";
import { CreateThreadRequestSchema } from "@/lib/types";
import { getRequestUser } from "@/lib/auth";
import {
  dbEnsureThreadForUser,
  dbGetRevision,
  dbListThreadsForUser,
} from "@/lib/serverDb";

export async function GET(request: NextRequest) {
  const user = getRequestUser(request);
  if (!user) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }
  try {
    return NextResponse.json({
      threads: await dbListThreadsForUser(user),
      rev: await dbGetRevision(),
    });
  } catch (err) {
    console.error("GET /api/threads error:", err);
    return NextResponse.json({ error: "Could not load threads." }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = getRequestUser(request);
    if (!user) {
      return NextResponse.json({ error: "Sign in required." }, { status: 401 });
    }
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
    }

    const parsed = CreateThreadRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid thread payload." },
        { status: 400 }
      );
    }

    const res = await dbEnsureThreadForUser(parsed.data, user);
    if (!res.ok) {
      return NextResponse.json({ error: res.error }, { status: res.status });
    }

    return NextResponse.json(
      { thread: res.thread, brief: res.brief, rev: await dbGetRevision() },
      { status: 201 }
    );
  } catch (err) {
    console.error("POST /api/threads error:", err);
    return NextResponse.json({ error: "Could not create thread." }, { status: 500 });
  }
}
