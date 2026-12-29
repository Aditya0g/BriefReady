import { NextRequest, NextResponse } from "next/server";
import { SignInRequestSchema } from "@/lib/types";
import { attachSessionCookie, signSessionToken } from "@/lib/auth";
import { dbAuthenticateUser } from "@/lib/serverDb";

export async function POST(request: NextRequest) {
  try {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
    }

    const parsed = SignInRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid sign-in details." },
        { status: 400 }
      );
    }

    const res = dbAuthenticateUser(parsed.data.email, parsed.data.password);
    if (!res.ok) {
      return NextResponse.json({ error: res.error }, { status: 401 });
    }

    const token = signSessionToken(res.session);
    const session = { ...res.session, token };
    const response = NextResponse.json({ session, token });
    attachSessionCookie(response, token);
    return response;
  } catch (err) {
    console.error("POST /api/auth/signin error:", err);
    return NextResponse.json({ error: "Could not sign in." }, { status: 500 });
  }
}
