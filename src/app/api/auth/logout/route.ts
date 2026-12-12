import { NextResponse } from "next/server";
import { revokeAuthSession } from "@/lib/auth";
import { jsonError } from "@/lib/http";

export const runtime = "nodejs";

export async function POST() {
  try {
    await revokeAuthSession();
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Logout failed", error instanceof Error ? error.message : "unknown error");
    return jsonError("We couldn't close the session cleanly. Please try again.", 500);
  }
}
