import { NextRequest, NextResponse } from "next/server";
import { ReplyThreadRequestSchema, type UserRole } from "@/lib/types";
import {
  dbAppendCounterpartyReply,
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
  let parsedBody: { senderRole?: UserRole; threadSnapshot?: Parameters<typeof dbGetThread>[1] } = {};
  try {
    const raw = await request.text();
    if (raw.trim()) {
      const parsed = ReplyThreadRequestSchema.safeParse(JSON.parse(raw));
      if (parsed.success) {
        parsedBody = parsed.data;
      }
    }
  } catch {
    // Allow empty body POST
  }

  const thread = dbGetThread(id, parsedBody.threadSnapshot);
  if (!thread) {
    return NextResponse.json({ error: "Thread not found." }, { status: 404 });
  }

  const lastMessage = thread.messages[thread.messages.length - 1];
  if (!lastMessage) {
    return NextResponse.json({ thread });
  }

  const senderRole: UserRole =
    parsedBody.senderRole ??
    lastMessage.senderRole ??
    (lastMessage.sender === "me" ? "giver" : "doer");
  const responderRole: UserRole = senderRole === "doer" ? "giver" : "doer";

  const service = thread.serviceId ? dbGetService(thread.serviceId) : null;
  const linkedOrder = thread.orderId ? dbGetOrder(thread.orderId) : null;
  const briefId =
    lastMessage.linkedBrief?.id ?? thread.briefId ?? linkedOrder?.briefId;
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
    responderRole,
    apiKey,
  });

  const updated = dbAppendCounterpartyReply(
    thread.id,
    reply,
    responderRole,
    parsedBody.threadSnapshot
  );
  return NextResponse.json({ thread: updated });
}
