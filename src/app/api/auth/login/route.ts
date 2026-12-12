import argon2 from "argon2";
import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { users } from "@/db/schema";
import { attachGuestConversations, issueAuthSession } from "@/lib/auth";
import { jsonError, requestAddress } from "@/lib/http";
import { consumeRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    if (!(await consumeRateLimit(`login:${requestAddress(request)}`, 12, 600))) {
      return jsonError("Too many sign-in attempts. Please wait a few minutes and try again.", 429);
    }
    const body = await request.json().catch(() => null) as { email?: unknown; password?: unknown } | null;
    const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body?.password === "string" ? body.password : "";
    if (!email || !password) return jsonError("Enter your email and password.");
    const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);
    if (!user || !(await argon2.verify(user.passwordHash, password))) {
      return jsonError("Email or password is incorrect.", 401);
    }
    await attachGuestConversations(user.id);
    await issueAuthSession(user.id);
    return NextResponse.json({ user: { id: user.id, username: user.username, email: user.email } });
  } catch (error) {
    console.error("Login failed", error instanceof Error ? error.message : "unknown error");
    return jsonError("We couldn't sign you in right now. Please try again.", 500);
  }
}
