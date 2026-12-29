import { NextRequest, NextResponse } from "next/server";
import { CreateOrderRequestSchema } from "@/lib/types";
import { dbCreateOrder, dbListOrders } from "@/lib/serverDb";

export async function GET() {
  return NextResponse.json({ orders: dbListOrders() });
}

export async function POST(request: NextRequest) {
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

  const created = dbCreateOrder(parsed.data);
  if (!created) {
    return NextResponse.json({ error: "Service not found." }, { status: 404 });
  }

  return NextResponse.json(created, { status: 201 });
}
