import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt } from "drizzle-orm";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { db } from "@/db";
import { conversations, guestSessions, refreshSessions, users } from "@/db/schema";

const ACCESS_COOKIE = "pilotx_access";
const REFRESH_COOKIE = "pilotx_refresh";
const GUEST_COOKIE = "pilotx_guest";
const ISSUER = "pilotx-ai";

export type CurrentUser = { id: string; username: string; email: string };

function secret() {
  const value = process.env.JWT_SECRET_KEY;
  if (!value || value.length < 32) {
    throw new Error("JWT_SECRET_KEY must be set to a random value of at least 32 characters.");
  }
  return new TextEncoder().encode(value);
}

function hash(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

function cookieOptions(maxAge: number) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge,
  };
}

function positiveInt(value: string | undefined, fallback: number) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : fallback;
}

export async function getCurrentUser(): Promise<CurrentUser | null> {
  const store = await cookies();
  const token = store.get(ACCESS_COOKIE)?.value;
  let userId: string | null = null;
  if (token) {
    try {
      const { payload } = await jwtVerify(token, secret(), { issuer: ISSUER, audience: ISSUER });
      if (payload.type === "access" && typeof payload.sub === "string") userId = payload.sub;
    } catch {
      // A valid refresh cookie can restore an expired access token below.
    }
  }
  if (!userId) userId = await rotateRefreshSession().catch(() => null);
  if (!userId) return null;

  const [user] = await db
    .select({ id: users.id, username: users.username, email: users.email })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  return user ?? null;
}

export async function issueAuthSession(userId: string) {
  const store = await cookies();
  const accessMinutes = positiveInt(process.env.ACCESS_TOKEN_EXPIRE_MINUTES, 15);
  const refreshDays = positiveInt(process.env.REFRESH_TOKEN_EXPIRE_DAYS, 7);
  const refreshToken = randomBytes(48).toString("base64url");
  const refreshExpiresAt = new Date(Date.now() + refreshDays * 24 * 60 * 60 * 1000);
  const accessToken = await new SignJWT({ type: "access" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuer(ISSUER)
    .setAudience(ISSUER)
    .setSubject(userId)
    .setIssuedAt()
    .setExpirationTime(`${accessMinutes}m`)
    .sign(secret());

  await db.insert(refreshSessions).values({
    userId,
    tokenHash: hash(refreshToken),
    expiresAt: refreshExpiresAt,
  });
  store.set(ACCESS_COOKIE, accessToken, cookieOptions(accessMinutes * 60));
  store.set(REFRESH_COOKIE, refreshToken, cookieOptions(refreshDays * 24 * 60 * 60));
}

export async function rotateRefreshSession() {
  const store = await cookies();
  const token = store.get(REFRESH_COOKIE)?.value;
  if (!token) return null;
  const tokenHash = hash(token);
  const [session] = await db
    .select({ id: refreshSessions.id, userId: refreshSessions.userId })
    .from(refreshSessions)
    .where(and(eq(refreshSessions.tokenHash, tokenHash), gt(refreshSessions.expiresAt, new Date())))
    .limit(1);
  if (!session) return null;
  await db.delete(refreshSessions).where(eq(refreshSessions.id, session.id));
  await issueAuthSession(session.userId);
  return session.userId;
}

export async function revokeAuthSession() {
  const store = await cookies();
  const token = store.get(REFRESH_COOKIE)?.value;
  if (token) await db.delete(refreshSessions).where(eq(refreshSessions.tokenHash, hash(token)));
  store.set(ACCESS_COOKIE, "", cookieOptions(0));
  store.set(REFRESH_COOKIE, "", cookieOptions(0));
}

export async function getOrCreateGuestSession() {
  const store = await cookies();
  const token = store.get(GUEST_COOKIE)?.value;
  if (token) {
    const [session] = await db
      .select({ id: guestSessions.id, promptCount: guestSessions.promptCount })
      .from(guestSessions)
      .where(and(eq(guestSessions.sessionTokenHash, hash(token)), gt(guestSessions.expiresAt, new Date())))
      .limit(1);
    if (session) return session;
  }

  const newToken = randomBytes(32).toString("base64url");
  const days = positiveInt(process.env.GUEST_SESSION_EXPIRE_DAYS, 30);
  const expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  const [session] = await db
    .insert(guestSessions)
    .values({ sessionTokenHash: hash(newToken), expiresAt })
    .returning({ id: guestSessions.id, promptCount: guestSessions.promptCount });
  store.set(GUEST_COOKIE, newToken, cookieOptions(days * 24 * 60 * 60));
  return session;
}

export async function attachGuestConversations(userId: string) {
  const guest = await getOrCreateGuestSession();
  await db.update(conversations)
    .set({ userId, guestSessionId: null, updatedAt: new Date() })
    .where(eq(conversations.guestSessionId, guest.id));
}

export async function clearGuestCookie() {
  const store = await cookies();
  store.set(GUEST_COOKIE, "", cookieOptions(0));
}
