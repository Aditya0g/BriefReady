import { NextRequest, NextResponse } from "next/server";
import { getRequestUser } from "@/lib/auth";
import { dbGetSyncPayloadForUser } from "@/lib/serverDb";

export async function GET(request: NextRequest) {
  const user = getRequestUser(request);
  if (!user) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }
  try {
    const revRaw = request.nextUrl.searchParams.get("rev");
    const clientRev = revRaw ? Number(revRaw) : -1;
    const payload = dbGetSyncPayloadForUser(
      user,
      Number.isFinite(clientRev) ? clientRev : -1
    );
    return NextResponse.json(payload);
  } catch (err) {
    console.error("GET /api/sync error:", err);
    return NextResponse.json({ error: "Sync failed." }, { status: 500 });
  }
}
