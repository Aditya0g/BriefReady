import { NextRequest, NextResponse } from "next/server";
import { getRequestUser } from "@/lib/auth";
import { dbResetUserData } from "@/lib/serverDb";

export async function POST(request: NextRequest) {
  try {
    const user = getRequestUser(request);
    if (!user) {
      return NextResponse.json({ error: "Sign in required." }, { status: 401 });
    }
    const result = await dbResetUserData(user);
    return NextResponse.json({
      ok: true,
      ...result,
    });
  } catch (err) {
    console.error("POST /api/reset error:", err);
    return NextResponse.json({ error: "Could not reset data." }, { status: 500 });
  }
}
