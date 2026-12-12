import { desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { conversations } from "@/db/schema";
import { getCurrentUser, getOrCreateGuestSession } from "@/lib/auth";
import { jsonError } from "@/lib/http";

export const runtime = "nodejs";

export async function GET() {
  try {
    const user = await getCurrentUser();
    const guest = user ? null : await getOrCreateGuestSession();
    const rows = await db.select({
      id: conversations.id,
      title: conversations.title,
      selectedProvider: conversations.selectedProvider,
      selectedModel: conversations.selectedModel,
      updatedAt: conversations.updatedAt,
      createdAt: conversations.createdAt,
    }).from(conversations)
      .where(user ? eq(conversations.userId, user.id) : eq(conversations.guestSessionId, guest!.id))
      .orderBy(desc(conversations.updatedAt))
      .limit(80);
    return NextResponse.json({ conversations: rows });
  } catch (error) {
    console.error("Conversation list failed", error instanceof Error ? error.message : "unknown error");
    return jsonError("Unable to load your conversation history.", 500);
  }
}

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    const guest = user ? null : await getOrCreateGuestSession();
    const body = await request.json().catch(() => ({})) as { provider?: unknown; model?: unknown };
    const provider = typeof body.provider === "string" ? body.provider.slice(0, 24) : "groq";
    const model = typeof body.model === "string" ? body.model.slice(0, 120) : "llama-3.3-70b-versatile";
    const [conversation] = await db.insert(conversations).values({
      userId: user?.id ?? null,
      guestSessionId: guest?.id ?? null,
      selectedProvider: provider,
      selectedModel: model,
    }).returning({ id: conversations.id, title: conversations.title, createdAt: conversations.createdAt });
    return NextResponse.json({ conversation }, { status: 201 });
  } catch (error) {
    console.error("Conversation creation failed", error instanceof Error ? error.message : "unknown error");
    return jsonError("Unable to start a new conversation.", 500);
  }
}
