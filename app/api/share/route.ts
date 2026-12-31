import { NextRequest, NextResponse } from "next/server";
import { ShareCreateRequestSchema } from "@/lib/types";
import { dbSaveShare } from "@/lib/serverDb";

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = ShareCreateRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid share payload." },
      { status: 400 }
    );
  }

  const code = await dbSaveShare({
    v: 1,
    kind: parsed.data.kind,
    brief: parsed.data.brief,
  });

  return NextResponse.json(
    {
      code,
      shortUrl: `/shared?code=${code}`,
    },
    { status: 201 }
  );
}
