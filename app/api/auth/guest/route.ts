import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { GuestAuthRequestSchema, type UserSession } from "@/lib/types";
import { attachSessionCookie, signSessionToken } from "@/lib/auth";

export async function POST(request: NextRequest) {
  try {
    let body: unknown = {};
    try {
      const raw = await request.text();
      if (raw.trim()) body = JSON.parse(raw);
    } catch {
      body = {};
    }

    const parsed = GuestAuthRequestSchema.safeParse(body);
    const role = parsed.success && parsed.data.role ? parsed.data.role : "doer";
    const existing = parsed.success ? parsed.data.existingGuestId : undefined;
    const guestId =
      existing && /^guest-[a-z0-9-]+$/i.test(existing)
        ? existing
        : `guest-${crypto.randomBytes(6).toString("hex")}`;

    const baseSession: UserSession = {
      id: guestId,
      email: "guest@local",
      name: "Guest",
      role,
      isGuest: true,
      signedInAt: new Date().toISOString(),
    };

    const token = signSessionToken(baseSession);
    const session = { ...baseSession, token };
    const response = NextResponse.json({ session, token });
    attachSessionCookie(response, token);
    return response;
  } catch (err) {
    console.error("POST /api/auth/guest error:", err);
    return NextResponse.json({ error: "Could not start guest session." }, { status: 500 });
  }
}
