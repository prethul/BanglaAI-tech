import { NextResponse } from "next/server";
import { getCurrentUser, getOrCreateGuestSession } from "@/lib/auth";
import { jsonError } from "@/lib/http";

export const runtime = "nodejs";

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (user) return NextResponse.json({ user, guestPromptLimit: 5, guestPromptsRemaining: null });
    const guest = await getOrCreateGuestSession();
    return NextResponse.json({ user: null, guestPromptLimit: 5, guestPromptsRemaining: Math.max(0, 5 - guest.promptCount) });
  } catch (error) {
    console.error("Session lookup failed", error instanceof Error ? error.message : "unknown error");
    return jsonError("We couldn't load your session. Check your database configuration and try again.", 500);
  }
}
