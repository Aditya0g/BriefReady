import { NextRequest, NextResponse } from "next/server";
import { CreateThreadRequestSchema } from "@/lib/types";
import {
  dbEnsureThreadForSeller,
  dbGetBrief,
  dbListThreads,
} from "@/lib/serverDb";

export async function GET() {
  return NextResponse.json({ threads: dbListThreads() });
}

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = CreateThreadRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid thread payload." },
      { status: 400 }
    );
  }

  const thread = dbEnsureThreadForSeller(parsed.data);
  const brief = parsed.data.briefId ? dbGetBrief(parsed.data.briefId) : undefined;
  return NextResponse.json({ thread, brief }, { status: 201 });
}
