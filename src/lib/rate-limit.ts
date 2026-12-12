import { createHash } from "node:crypto";
import { sql } from "drizzle-orm";
import { db } from "@/db";

/** Fixed-window limiter stored atomically in Postgres so it works across server instances. */
export async function consumeRateLimit(key: string, maximum: number, windowSeconds: number) {
  const keyHash = createHash("sha256").update(key).digest("hex");
  const result = await db.execute(sql`
    INSERT INTO rate_limit_buckets (key_hash, request_count, expires_at)
    VALUES (${keyHash}, 1, now() + (${windowSeconds} * interval '1 second'))
    ON CONFLICT (key_hash) DO UPDATE SET
      request_count = CASE
        WHEN rate_limit_buckets.expires_at <= now() THEN 1
        ELSE rate_limit_buckets.request_count + 1
      END,
      expires_at = CASE
        WHEN rate_limit_buckets.expires_at <= now() THEN now() + (${windowSeconds} * interval '1 second')
        ELSE rate_limit_buckets.expires_at
      END
    RETURNING request_count
  `);
  const row = result.rows[0] as { request_count: number | string } | undefined;
  if (Math.random() < 0.01) {
    await db.execute(sql`DELETE FROM rate_limit_buckets WHERE expires_at <= now()`);
  }
  return Number(row?.request_count || 0) <= maximum;
}
