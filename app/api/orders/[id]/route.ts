import { NextRequest, NextResponse } from "next/server";
import { UpdateOrderRequestSchema } from "@/lib/types";
import { getRequestUser } from "@/lib/auth";
import { dbGetRevision, dbUpdateOrderForUser } from "@/lib/serverDb";

export async function PATCH(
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

    const parsed = UpdateOrderRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid update payload." },
        { status: 400 }
      );
    }

    const res = await dbUpdateOrderForUser(id, parsed.data, user);
    if (!res.ok) {
      return NextResponse.json({ error: res.error }, { status: res.status });
    }

    return NextResponse.json({
      order: res.order,
      threads: res.threads,
      brief: res.brief,
      rev: await dbGetRevision(),
    });
  } catch (err) {
    console.error("PATCH /api/orders/[id] error:", err);
    return NextResponse.json({ error: "Could not update order." }, { status: 500 });
  }
}
