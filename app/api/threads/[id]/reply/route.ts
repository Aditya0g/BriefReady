import { NextRequest, NextResponse } from "next/server";
import { getRequestUser } from "@/lib/auth";
import { ReplyThreadRequestSchema } from "@/lib/types";
import {
  dbAppendSpecialistReplyForUser,
  dbEnsureThreadSnapshotForUser,
  dbGetBriefRaw,
  dbGetOrderForUser,
  dbGetRevision,
  dbGetService,
} from "@/lib/serverDb";
import { generateSpecialistReply } from "@/lib/specialistResponder";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = getRequestUser(request);
    if (!user) {
      return NextResponse.json({ error: "Sign in required." }, { status: 401 });
    }
    const { id } = await context.params;
    const body = await request.json().catch(() => ({}));
    const parsed = ReplyThreadRequestSchema.safeParse(body);
    const thread = await dbEnsureThreadSnapshotForUser(
      id,
      parsed.success ? parsed.data.fullThreadSnapshot : undefined,
      user
    );
    if (!thread) {
      return NextResponse.json({ error: "Thread not found." }, { status: 404 });
    }

    // Human-to-human direct chats never generate fake AI auto-replies
    if (!thread.isSpecialist) {
      return NextResponse.json({
        thread,
        skipped: true,
        rev: await dbGetRevision(),
      });
    }

    const lastMessage = thread.messages[thread.messages.length - 1];
    if (!lastMessage) {
      return NextResponse.json({ thread, rev: await dbGetRevision() });
    }

    const service = thread.serviceId ? dbGetService(thread.serviceId) : null;
    const linkedOrder = thread.orderId ? await dbGetOrderForUser(thread.orderId, user) : null;
    const briefId =
      lastMessage.linkedBrief?.id ?? thread.briefId ?? linkedOrder?.briefId;
    const linkedBrief = briefId ? await dbGetBriefRaw(briefId) : null;

    const headerKey = request.headers.get("x-gemini-key")?.trim();
    const envKey = process.env.GEMINI_API_KEY?.trim();
    const apiKey = headerKey || envKey || "";

    const reply = await generateSpecialistReply({
      thread,
      lastMessage,
      service,
      linkedBrief,
      linkedOrder,
      responderRole: "doer",
      apiKey,
    });

    const updated = await dbAppendSpecialistReplyForUser(thread.id, reply, user);
    return NextResponse.json({
      thread: updated ?? thread,
      rev: await dbGetRevision(),
    });
  } catch (err) {
    console.error("POST /api/threads/[id]/reply error:", err);
    return NextResponse.json({ error: "Could not generate reply." }, { status: 500 });
  }
}
