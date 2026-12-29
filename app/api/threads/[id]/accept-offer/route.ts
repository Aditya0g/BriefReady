import { NextRequest, NextResponse } from "next/server";
import { AcceptOfferRequestSchema } from "@/lib/types";
import { dbRespondToOffer } from "@/lib/serverDb";

export async function POST(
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

  const parsed = AcceptOfferRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid offer payload." },
      { status: 400 }
    );
  }

  const result = dbRespondToOffer(
    id,
    parsed.data.messageId,
    parsed.data.action ?? "accept",
    parsed.data.responderRole ?? "giver",
    parsed.data.threadSnapshot
  );
  if (!result) {
    return NextResponse.json(
      { error: "Offer or thread not found." },
      { status: 404 }
    );
  }

  return NextResponse.json(result, { status: 201 });
}
