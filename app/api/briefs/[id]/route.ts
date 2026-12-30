import { NextRequest, NextResponse } from "next/server";
import { BriefSchema } from "@/lib/types";
import { getRequestUser } from "@/lib/auth";
import {
  dbDeleteBriefForUser,
  dbGetBriefForUser,
  dbGetRevision,
  dbUpsertBriefForUser,
} from "@/lib/serverDb";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = getRequestUser(request);
    if (!user) {
      return NextResponse.json({ error: "Sign in required." }, { status: 401 });
    }
    const { id } = await context.params;
    const res = await dbGetBriefForUser(id, user);
    if (!res.ok) {
      return NextResponse.json({ error: res.error }, { status: res.status });
    }
    return NextResponse.json({ brief: res.brief, rev: await dbGetRevision() });
  } catch (err) {
    console.error("GET /api/briefs/[id] error:", err);
    return NextResponse.json({ error: "Could not load brief." }, { status: 500 });
  }
}

export async function PUT(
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

    const parsed = BriefSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid brief payload." },
        { status: 400 }
      );
    }

    const res = await dbUpsertBriefForUser(
      {
        ...parsed.data,
        id,
        updatedAt: new Date().toISOString(),
      },
      user
    );
    if (!res.ok) {
      return NextResponse.json({ error: res.error }, { status: res.status });
    }
    return NextResponse.json({ brief: res.brief, rev: await dbGetRevision() });
  } catch (err) {
    console.error("PUT /api/briefs/[id] error:", err);
    return NextResponse.json({ error: "Could not update brief." }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = getRequestUser(request);
    if (!user) {
      return NextResponse.json({ error: "Sign in required." }, { status: 401 });
    }
    const { id } = await context.params;
    const res = await dbDeleteBriefForUser(id, user);
    if (!res.ok) {
      return NextResponse.json({ error: res.error }, { status: res.status });
    }
    return NextResponse.json({ deleted: true, id, rev: await dbGetRevision() });
  } catch (err) {
    console.error("DELETE /api/briefs/[id] error:", err);
    return NextResponse.json({ error: "Could not delete brief." }, { status: 500 });
  }
}
