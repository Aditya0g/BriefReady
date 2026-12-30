import { NextRequest, NextResponse } from "next/server";
import { SignInRequestSchema } from "@/lib/types";
import {
  attachSessionCookie,
  signAccountCertificate,
  signSessionToken,
  verifyAccountCertificate,
} from "@/lib/auth";
import {
  dbAuthenticateUser,
  dbRestoreUserFromCertificate,
} from "@/lib/serverDb";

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

    const normalizedEmail = parsed.data.email.trim().toLowerCase();

    // If the server restarted or hit a cold serverless instance, restore the
    // verified hashed account record from its signed certificate before checking password.
    if (parsed.data.accountCert) {
      const cert = verifyAccountCertificate(parsed.data.accountCert);
      if (cert && cert.email === normalizedEmail) {
        await dbRestoreUserFromCertificate(cert);
      }
    }

    const res = await dbAuthenticateUser(normalizedEmail, parsed.data.password);
    if (!res.ok) {
      return NextResponse.json(
        { error: res.error, code: res.code },
        { status: res.status }
      );
    }

    const token = signSessionToken(res.session);
    const accountCert = signAccountCertificate(res.userRecord);
    const session = { ...res.session, token };
    const response = NextResponse.json({ session, token, accountCert });
    attachSessionCookie(response, token);
    return response;
  } catch (err) {
    console.error("POST /api/auth/signin error:", err);
    return NextResponse.json({ error: "Could not sign in." }, { status: 500 });
  }
}
