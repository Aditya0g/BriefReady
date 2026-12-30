import { NextRequest, NextResponse } from "next/server";
import { BriefSchema } from "@/lib/types";
import { getRequestUser } from "@/lib/auth";
import {
  dbGetRevision,
  dbListBriefsForUser,
  dbUpsertBriefForUser,
} from "@/lib/serverDb";
import { verifyQuotes } from "@/lib/quoteVerifier";
import { runMeaningCheck, reconcileConflicts } from "@/lib/meaningCheck";

export async function GET(request: NextRequest) {
  const user = getRequestUser(request);
  if (!user) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }
  try {
    return NextResponse.json({
      briefs: await dbListBriefsForUser(user),
      rev: await dbGetRevision(),
    });
  } catch (err) {
    console.error("GET /api/briefs error:", err);
    return NextResponse.json({ error: "Could not load briefs." }, { status: 500 });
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

    const parsed = BriefSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid brief payload." },
        { status: 400 }
      );
    }

    const incoming = parsed.data;
    const fullSource = [
      incoming.sourceMessage,
      ...incoming.replies.map((r) => r.text),
    ].join("\n");

    const stage1 = verifyQuotes(incoming.items, fullSource);
    const stage2 = runMeaningCheck(stage1, incoming.sourceMessage, incoming.conflicts);
    const reconciledConflicts = reconcileConflicts(
      stage2.items,
      incoming.sourceMessage,
      incoming.replies.map((r) => r.text).join("\n"),
      stage2.conflicts
    );

    const res = await dbUpsertBriefForUser(
      {
        ...incoming,
        items: stage2.items,
        conflicts: reconciledConflicts,
        updatedAt: new Date().toISOString(),
      },
      user
    );

    if (!res.ok) {
      return NextResponse.json({ error: res.error }, { status: res.status });
    }

    return NextResponse.json(
      { brief: res.brief, rev: await dbGetRevision() },
      { status: 201 }
    );
  } catch (err) {
    console.error("POST /api/briefs error:", err);
    return NextResponse.json({ error: "Could not save brief." }, { status: 500 });
  }
}
