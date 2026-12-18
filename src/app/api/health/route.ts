import { sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";

export async function GET() {
  try {
    await db.execute(sql`SELECT 1`);
    return NextResponse.json({ ok: true, service: "peace-lens-ai" });
  } catch {
    return NextResponse.json(
      { ok: false, error: "Database belum siap" },
      { status: 503 },
    );
  }
}
