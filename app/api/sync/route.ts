import { NextRequest, NextResponse } from "next/server";
import { getRequestUser } from "@/lib/auth";
import {
  dbGetSyncPayloadForUser,
  dbHydrateFromClientForUser,
} from "@/lib/serverDb";
import { SyncHydrateRequestSchema } from "@/lib/types";

export async function GET(request: NextRequest) {
  const user = getRequestUser(request);
  if (!user) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }
  try {
    const revRaw = request.nextUrl.searchParams.get("rev");
    const clientRev = revRaw ? Number(revRaw) : -1;
    const payload = await dbGetSyncPayloadForUser(
      user,
      Number.isFinite(clientRev) ? clientRev : -1
    );
    return NextResponse.json(payload);
  } catch (err) {
    console.error("GET /api/sync error:", err);
    return NextResponse.json({ error: "Sync failed." }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const user = getRequestUser(request);
  if (!user) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }
  try {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
    }
    const parsed = SyncHydrateRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid sync payload." },
        { status: 400 }
      );
    }
    const payload = await dbHydrateFromClientForUser(parsed.data, user);
    return NextResponse.json(payload);
  } catch (err) {
    console.error("POST /api/sync error:", err);
    return NextResponse.json({ error: "Sync hydration failed." }, { status: 500 });
  }
}
