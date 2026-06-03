import { NextResponse } from "next/server";
import {
  getSession,
  getMessages,
  updateSession,
  deleteSession,
} from "@/server/sessions";

export const runtime = "nodejs";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Ctx) {
  const { id } = await params;
  const session = await getSession(id);
  if (!session) return NextResponse.json({ error: "not found" }, { status: 404 });
  return NextResponse.json({ session, messages: await getMessages(id) });
}

export async function PATCH(req: Request, { params }: Ctx) {
  const { id } = await params;
  const body = (await req.json().catch(() => ({}))) as {
    title?: string;
    memo?: string;
  };
  const session = await updateSession(id, {
    title: body.title,
    memo: body.memo,
  });
  if (!session) return NextResponse.json({ error: "not found" }, { status: 404 });
  return NextResponse.json({ session });
}

export async function DELETE(_req: Request, { params }: Ctx) {
  const { id } = await params;
  await deleteSession(id);
  return NextResponse.json({ ok: true });
}
