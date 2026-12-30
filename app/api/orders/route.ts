import { NextRequest, NextResponse } from "next/server";
import { CreateOrderRequestSchema } from "@/lib/types";
import { getRequestUser } from "@/lib/auth";
import {
  dbCreateOrderForUser,
  dbGetRevision,
  dbListOrdersForUser,
} from "@/lib/serverDb";

export async function GET(request: NextRequest) {
  const user = getRequestUser(request);
  if (!user) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }
  try {
    return NextResponse.json({
      orders: await dbListOrdersForUser(user),
      rev: await dbGetRevision(),
    });
  } catch (err) {
    console.error("GET /api/orders error:", err);
    return NextResponse.json({ error: "Could not load orders." }, { status: 500 });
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

    const parsed = CreateOrderRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid order payload." },
        { status: 400 }
      );
    }

    const res = await dbCreateOrderForUser(parsed.data, user);
    if (!res.ok) {
      return NextResponse.json({ error: res.error }, { status: res.status });
    }

    return NextResponse.json(
      {
        order: res.order,
        thread: res.thread,
        brief: res.brief,
        rev: await dbGetRevision(),
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("POST /api/orders error:", err);
    return NextResponse.json({ error: "Could not create order." }, { status: 500 });
  }
}
