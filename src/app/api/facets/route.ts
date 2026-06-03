import { NextResponse } from "next/server";
import { db } from "@/db";

export const runtime = "nodejs";

// Distinct domains/kinds present in the embedded notes (for the filter UI).
export async function GET() {
  try {
    const pool = db();
    const [d, k] = await Promise.all([
      pool.query(
        `SELECT DISTINCT domain FROM notes WHERE domain IS NOT NULL AND domain <> '' ORDER BY domain`,
      ),
      pool.query(
        `SELECT DISTINCT kind FROM notes WHERE kind IS NOT NULL AND kind <> '' ORDER BY kind`,
      ),
    ]);
    return NextResponse.json({
      domains: d.rows.map((r) => r.domain as string),
      kinds: k.rows.map((r) => r.kind as string),
    });
  } catch {
    return NextResponse.json({ domains: [], kinds: [] });
  }
}
