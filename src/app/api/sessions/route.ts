import { NextResponse } from "next/server";
import { listSessions, createSession } from "@/server/sessions";

export const runtime = "nodejs";

export async function GET() {
  try {
    return NextResponse.json({ sessions: await listSessions() });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

export async function POST() {
  try {
    const session = await createSession();
    return NextResponse.json({ session }, { status: 201 });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
