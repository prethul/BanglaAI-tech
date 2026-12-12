import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { conversations, messages } from "@/db/schema";
import { completeAI, providerCatalog, type Provider } from "@/lib/ai/providers";
import { getCurrentUser, getOrCreateGuestSession } from "@/lib/auth";
import { reserveGuestPrompt } from "@/lib/guest-limit";
import { errorMessage, jsonError, requestAddress } from "@/lib/http";
import { consumeRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const maxDuration = 120;

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
type SearchResult = { title?: string; url?: string; content?: string; published_date?: string | null; score?: number };
type Source = { title: string; url: string; content: string; publishedDate: string | null; score: number };

async function tavilySearch(query: string, mode: "research" | "recent"): Promise<Source[]> {
  const apiKey = process.env.TAVILY_API_KEY?.trim();
  if (!apiKey) throw Object.assign(new Error("Live research is not configured. Add TAVILY_API_KEY to the server environment."), { status: 503 });
  const response = await fetch("https://api.tavily.com/search", {
    method: "POST",
    headers: { authorization: `Bearer ${apiKey}`, "content-type": "application/json" },
    signal: AbortSignal.timeout(35_000),
    body: JSON.stringify({
      query,
      search_depth: mode === "research" ? "advanced" : "basic",
      topic: mode === "recent" ? "news" : "general",
      ...(mode === "recent" ? { time_range: "week" } : {}),
      max_results: mode === "research" ? 4 : 8,
      include_answer: false,
      include_raw_content: false,
    }),
  });
  if (!response.ok) {
    if (response.status === 401 || response.status === 403) throw Object.assign(new Error("Tavily rejected the server key. Check TAVILY_API_KEY."), { status: 503 });
    if (response.status === 429) throw Object.assign(new Error("Tavily is rate limiting searches. Please try again shortly."), { status: 429 });
    throw Object.assign(new Error(`Tavily search failed (HTTP ${response.status}). Please retry.`), { status: 502 });
  }
  const data = await response.json() as { results?: SearchResult[] };
  return (data.results || []).filter((item) => typeof item.url === "string" && /^https?:\/\//i.test(item.url)).map((item) => ({
    title: (item.title || "Untitled source").slice(0, 300),
    url: item.url!,
    content: (item.content || "").slice(0, 5000),
    publishedDate: item.published_date || null,
    score: Number(item.score || 0),
  }));
}

async function researchQueries(question: string, provider: Provider, model: string) {
  const result = await completeAI(provider, model, [
    { role: "system", content: "Create exactly three distinct, focused web search queries that together investigate the user's research question from complementary angles. Return only a JSON array of three strings, with no markdown." },
    { role: "user", content: question },
  ]);
  try {
    const json = result.slice(result.indexOf("["), result.lastIndexOf("]") + 1);
    const parsed = JSON.parse(json) as unknown;
    if (Array.isArray(parsed)) {
      const queries = parsed.filter((item): item is string => typeof item === "string" && item.trim().length > 2).map((item) => item.trim().slice(0, 500));
      if (queries.length) return [...new Set([question, ...queries])].slice(0, 3);
    }
  } catch {
    // Still perform a real search using the original question and concrete query variants below.
  }
  return [question, `${question} evidence and analysis`, `${question} recent developments`];
}

export async function POST(request: Request) {
  let remainingPrompts: number | null = null;
  try {
    if (!(await consumeRateLimit(`research:${requestAddress(request)}`, 12, 600))) {
      return jsonError("Research requests are temporarily rate limited. Please try again shortly.", 429);
    }
    const body = await request.json().catch(() => null) as {
      question?: unknown; mode?: unknown; provider?: unknown; model?: unknown; conversationId?: unknown;
    } | null;
    const question = typeof body?.question === "string" ? body.question.trim() : "";
    const mode = body?.mode === "recent" ? "recent" : "research";
    const provider = body?.provider as Provider;
    const model = typeof body?.model === "string" ? body.model : "";
    const conversationId = typeof body?.conversationId === "string" ? body.conversationId : null;
    if (!question) return jsonError("Enter a question to research.");
    if (question.length > 2500) return jsonError("Research questions must be 2,500 characters or fewer.", 413);
    if (conversationId && !UUID_PATTERN.test(conversationId)) return jsonError("That conversation ID is invalid.");
    if (!process.env.TAVILY_API_KEY?.trim()) return jsonError("Live research is not configured. Add TAVILY_API_KEY to the server environment.", 503);
    const selectedProvider = providerCatalog().find((entry) => entry.id === provider);
    if (!selectedProvider?.enabled) return jsonError(`${selectedProvider?.name || "The selected provider"} is not configured on this server. Add its API key to the environment.`, 503);
    if (!selectedProvider.models.includes(model)) return jsonError("Select a model configured for this provider.");

    const user = await getCurrentUser();
    const guest = user ? null : await getOrCreateGuestSession();
    let conversation: { id: string; title: string } | null = null;
    if (conversationId) {
      const [owned] = await db.select({ id: conversations.id, title: conversations.title }).from(conversations)
        .where(and(
          eq(conversations.id, conversationId),
          user ? eq(conversations.userId, user.id) : eq(conversations.guestSessionId, guest!.id),
        )).limit(1);
      if (!owned) return jsonError("Conversation not found.", 404);
      conversation = owned;
    }
    if (guest) {
      remainingPrompts = await reserveGuestPrompt(guest.id);
      if (remainingPrompts === null) {
        return NextResponse.json({
          error: "You've used your 5 free prompts. Sign in to continue your AI experience.",
          code: "GUEST_LIMIT_REACHED", guestPromptLimit: 5, guestPromptsRemaining: 0,
        }, { status: 402 });
      }
    }

    const queries = mode === "recent" ? [question] : await researchQueries(question, provider, model);
    const searchResponses = await Promise.all(queries.map((query) => tavilySearch(query, mode)));
    const unique = new Map<string, Source>();
    for (const source of searchResponses.flat().sort((a, b) => b.score - a.score)) {
      if (!unique.has(source.url)) unique.set(source.url, source);
    }
    const sources = [...unique.values()].slice(0, 12);
    const report = sources.length
      ? await completeAI(provider, model, [
          { role: "system", content: [
            mode === "research" ? "You are PilotX AI's research analyst. Synthesize evidence from the supplied search results into a structured, readable report with a short executive summary, key findings, nuanced comparison, uncertainty/limitations, and conclusion." : "You are PilotX AI's current-events analyst. Summarize the most recent information from the supplied search results, noting publication dates and distinguishing publication date from event date when possible.",
            "Use only the source material provided. Cite factual claims with bracket references such as [1] that match the numbered sources below. Never create source names, URLs, dates, or facts that are not present. Clearly state when evidence is limited or sources disagree. Do not reveal hidden reasoning.",
          ].join(" ") },
          { role: "user", content: `Question: ${question}\n\nVerified web search results (numbered):\n${sources.map((source, index) => `[${index + 1}] ${source.title}\nURL: ${source.url}\nPublished date: ${source.publishedDate || "not provided"}\nSearch excerpt: ${source.content}`).join("\n\n")}` },
        ])
      : "The live search completed but did not return usable source pages for this question. Try a more specific query. No sourced report was generated.";
    const answer = sources.length
      ? `${report}\n\n## Sources\n\n${sources.map((source, index) => `- [${index + 1}] [${source.title}](${source.url})${source.publishedDate ? ` — Published: ${source.publishedDate}` : " — Publication date not provided"}`).join("\n")}`
      : report;

    if (!conversation) {
      const [created] = await db.insert(conversations).values({
        userId: user?.id ?? null,
        guestSessionId: guest?.id ?? null,
        title: question.replace(/\s+/g, " ").slice(0, 72),
        selectedProvider: provider,
        selectedModel: model,
      }).returning({ id: conversations.id, title: conversations.title });
      conversation = created;
    } else {
      await db.update(conversations).set({ selectedProvider: provider, selectedModel: model, updatedAt: new Date() })
        .where(eq(conversations.id, conversation.id));
    }
    await db.insert(messages).values([
      { conversationId: conversation.id, role: "user", content: question, provider, model, mode },
      { conversationId: conversation.id, role: "assistant", content: answer, provider, model, mode },
    ]);
    await db.update(conversations).set({ updatedAt: new Date() }).where(eq(conversations.id, conversation.id));
    return NextResponse.json({ answer, sources: sources.map((source, index) => ({ ...source, number: index + 1 })), conversationId: conversation.id, title: conversation.title, mode, remainingPrompts });
  } catch (error) {
    const status = Number((error as { status?: number })?.status) || 500;
    if (status === 500) console.error("Research request failed", error instanceof Error ? error.message : "unknown error");
    return jsonError(errorMessage(error, "Research could not be completed."), status);
  }
}
