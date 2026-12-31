import { NextRequest, NextResponse } from "next/server";
import { getRequestToken, getRequestUser } from "@/lib/auth";
import { dbGetUserById } from "@/lib/serverDb";

export async function GET(request: NextRequest) {
  const tokenUser = getRequestUser(request);
  if (!tokenUser) {
    return NextResponse.json({ session: null });
  }
  const token = getRequestToken(request) ?? undefined;
  try {
    if (!tokenUser.isGuest) {
      const record = await dbGetUserById(tokenUser.id);
      if (record) {
        return NextResponse.json({
          session: {
            id: record.id,
            email: record.email,
            name: record.name,
            role: record.role,
            isGuest: false,
            signedInAt: tokenUser.signedInAt,
            token,
          },
        });
      }
    }
  } catch (err) {
    console.error("GET /api/auth/me lookup warning:", err);
  }
  // Always trust a validly signed HMAC session token even on cold serverless instances
  return NextResponse.json({ session: { ...tokenUser, token } });
}
