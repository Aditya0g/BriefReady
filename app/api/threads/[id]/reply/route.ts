import { NextRequest, NextResponse } from "next/server";
import {
  dbAppendSpecialistReply,
  dbGetBrief,
  dbGetOrder,
  dbGetService,
  dbGetThread,
} from "@/lib/serverDb";
import { generateSpecialistReply } from "@/lib/specialistResponder";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const thread = dbGetThread(id);
  if (!thread) {
    return NextResponse.json({ error: "Thread not found." }, { status: 404 });
  }

  const lastMessage = thread.messages[thread.messages.length - 1];
  if (!lastMessage) {
    return NextResponse.json({ thread });
  }

  const service = thread.serviceId ? dbGetService(thread.serviceId) : null;
  const linkedOrder = thread.orderId ? dbGetOrder(thread.orderId) : null;
  const briefId = lastMessage.linkedBrief?.id ?? thread.briefId ?? linkedOrder?.briefId;
  const linkedBrief = briefId ? dbGetBrief(briefId) : null;

  const headerKey = request.headers.get("x-gemini-key")?.trim();
  const envKey = process.env.GEMINI_API_KEY?.trim();
  const apiKey = headerKey || envKey || "";

  const reply = await generateSpecialistReply({
    thread,
    lastMessage,
    service,
    linkedBrief,
    linkedOrder,
    apiKey,
  });

  const updated = dbAppendSpecialistReply(thread.id, reply);
  return NextResponse.json({ thread: updated ?? thread });
}
