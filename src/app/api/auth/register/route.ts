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
    if (!(await consumeRateLimit(`register:${requestAddress(request)}`, 8, 900))) {
      return jsonError("Too many registration attempts. Please wait 15 minutes and try again.", 429);
    }
    const body = await request.json().catch(() => null) as { username?: unknown; email?: unknown; password?: unknown } | null;
    const username = typeof body?.username === "string" ? body.username.trim() : "";
    const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body?.password === "string" ? body.password : "";
    if (username.length < 2 || username.length > 60) return jsonError("Name must be between 2 and 60 characters.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 255) return jsonError("Enter a valid email address.");
    if (password.length < 8 || password.length > 128) return jsonError("Password must be at least 8 characters and no more than 128 characters.");

    const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
    if (existing) return jsonError("An account with this email already exists. Try signing in instead.", 409);
    const [user] = await db.insert(users).values({ username, email, passwordHash: await argon2.hash(password) })
      .returning({ id: users.id, username: users.username, email: users.email });
    await attachGuestConversations(user.id);
    await issueAuthSession(user.id);
    return NextResponse.json({ user }, { status: 201 });
  } catch (error) {
    const code = (error as { code?: string })?.code;
    if (code === "23505") return jsonError("An account with this email already exists. Try signing in instead.", 409);
    console.error("Registration failed", error instanceof Error ? error.message : "unknown error");
    return jsonError("We couldn't create your account right now. Please try again.", 500);
  }
}
