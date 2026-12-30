import { NextRequest, NextResponse } from "next/server";
import { SignUpRequestSchema } from "@/lib/types";
import {
  attachSessionCookie,
  signAccountCertificate,
  signSessionToken,
} from "@/lib/auth";
import { dbRegisterUser } from "@/lib/serverDb";

export async function POST(request: NextRequest) {
  try {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
    }

    const parsed = SignUpRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid signup details." },
        { status: 400 }
      );
    }

    const res = await dbRegisterUser(parsed.data);
    if (!res.ok) {
      return NextResponse.json({ error: res.error }, { status: res.status });
    }

    const token = signSessionToken(res.session);
    const accountCert = signAccountCertificate(res.userRecord);
    const session = { ...res.session, token };
    const response = NextResponse.json(
      { session, token, accountCert },
      { status: 201 }
    );
    attachSessionCookie(response, token);
    return response;
  } catch (err) {
    console.error("POST /api/auth/signup error:", err);
    return NextResponse.json({ error: "Could not create account." }, { status: 500 });
  }
}
