import { and, asc, desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { conversations, messages } from "@/db/schema";
import { getCurrentUser, getOrCreateGuestSession } from "@/lib/auth";
import { jsonError } from "@/lib/http";

export const runtime = "nodejs";
type RouteContext = { params: Promise<{ id: string }> };

async function ownerWhere(id: string) {
  const user = await getCurrentUser();
  const guest = user ? null : await getOrCreateGuestSession();
  return and(
    eq(conversations.id, id),
    user ? eq(conversations.userId, user.id) : eq(conversations.guestSessionId, guest!.id),
  );
}

export async function GET(_request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    const condition = await ownerWhere(id);
    const [conversation] = await db.select({
      id: conversations.id,
      title: conversations.title,
      selectedProvider: conversations.selectedProvider,
      selectedModel: conversations.selectedModel,
      updatedAt: conversations.updatedAt,
    }).from(conversations).where(condition).limit(1);
    if (!conversation) return jsonError("Conversation not found.", 404);
    const history = await db.select({
      id: messages.id,
      role: messages.role,
      content: messages.content,
      provider: messages.provider,
      model: messages.model,
      mode: messages.mode,
      createdAt: messages.createdAt,
    }).from(messages).where(eq(messages.conversationId, id))
      .orderBy(desc(messages.createdAt)).limit(120);
    return NextResponse.json({ conversation, messages: history.reverse() });
  } catch (error) {
    console.error("Conversation load failed", error instanceof Error ? error.message : "unknown error");
    return jsonError("Unable to load this conversation.", 500);
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    const body = await request.json().catch(() => null) as { title?: unknown } | null;
    const title = typeof body?.title === "string" ? body.title.trim().slice(0, 180) : "";
    if (!title) return jsonError("A conversation title is required.");
    const [conversation] = await db.update(conversations).set({ title, updatedAt: new Date() })
      .where(await ownerWhere(id)).returning({ id: conversations.id, title: conversations.title });
    if (!conversation) return jsonError("Conversation not found.", 404);
    return NextResponse.json({ conversation });
  } catch (error) {
    console.error("Conversation rename failed", error instanceof Error ? error.message : "unknown error");
    return jsonError("Unable to rename this conversation.", 500);
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    const [deleted] = await db.delete(conversations).where(await ownerWhere(id)).returning({ id: conversations.id });
    if (!deleted) return jsonError("Conversation not found.", 404);
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Conversation delete failed", error instanceof Error ? error.message : "unknown error");
    return jsonError("Unable to delete this conversation.", 500);
  }
}
