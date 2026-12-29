import { NextResponse } from "next/server";
import { dbResetAll } from "@/lib/serverDb";

export async function POST() {
  const state = dbResetAll();
  return NextResponse.json({
    ok: true,
    briefs: state.briefs,
    services: state.services,
    orders: state.orders,
    threads: state.threads,
  });
}
