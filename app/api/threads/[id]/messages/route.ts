import { NextRequest, NextResponse } from "next/server";
import { AppendMessageRequestSchema, type UserRole } from "@/lib/types";
import { dbAppendMessage, dbMarkThreadRead } from "@/lib/serverDb";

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

  const parsed = AppendMessageRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid message payload." },
      { status: 400 }
    );
  }

  const thread = dbAppendMessage(id, parsed.data);
  if (!thread) {
    return NextResponse.json(
      { error: "Thread not found or message empty." },
      { status: 404 }
    );
  }

  return NextResponse.json({ thread }, { status: 201 });
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const roleParam = request.nextUrl.searchParams.get("role");
  const readerRole: UserRole | undefined =
    roleParam === "giver" || roleParam === "doer" ? roleParam : undefined;
  const thread = dbMarkThreadRead(id, readerRole);
  if (!thread) {
    return NextResponse.json({ error: "Thread not found." }, { status: 404 });
  }
  return NextResponse.json({ thread });
}
