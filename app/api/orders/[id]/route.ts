import { NextRequest, NextResponse } from "next/server";
import { UpdateOrderRequestSchema } from "@/lib/types";
import { dbListThreads, dbUpdateOrder } from "@/lib/serverDb";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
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

  const order = dbUpdateOrder(id, parsed.data);
  if (!order) {
    return NextResponse.json({ error: "Order not found." }, { status: 404 });
  }

  return NextResponse.json({
    order,
    threads: parsed.data.action === "request_revision" ? dbListThreads() : undefined,
  });
}
