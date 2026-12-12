import { and, eq, gt, lt, sql } from "drizzle-orm";
import { db } from "@/db";
import { guestSessions } from "@/db/schema";

/** Atomically claims one of the persistent five guest prompts. Null means exhausted/expired. */
export async function reserveGuestPrompt(guestSessionId: string): Promise<number | null> {
  const [reserved] = await db.update(guestSessions)
    .set({ promptCount: sql`${guestSessions.promptCount} + 1` })
    .where(and(
      eq(guestSessions.id, guestSessionId),
      lt(guestSessions.promptCount, 5),
      gt(guestSessions.expiresAt, new Date()),
    ))
    .returning({ promptCount: guestSessions.promptCount });
  return reserved ? Math.max(0, 5 - reserved.promptCount) : null;
}
