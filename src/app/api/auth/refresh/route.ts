import { NextResponse } from "next/server";
import { rotateRefreshSession } from "@/lib/auth";
import { jsonError } from "@/lib/http";

export const runtime = "nodejs";

export async function POST() {
  try {
    const userId = await rotateRefreshSession();
    if (!userId) return jsonError("Your session has expired. Please sign in again.", 401);
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Token refresh failed", error instanceof Error ? error.message : "unknown error");
    return jsonError("We couldn't refresh your session. Please sign in again.", 500);
  }
}
