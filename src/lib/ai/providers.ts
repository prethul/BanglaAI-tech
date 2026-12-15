export type Provider = "gemini" | "groq" | "apivale" | "mistral";
export type ChatMessage = { role: "system" | "user" | "assistant"; content: string };
export type ProviderInfo = {
  id: Provider;
  name: string;
  enabled: boolean;
  defaultModel: string;
  models: string[];
};

const providerDefinitions: Record<Provider, { name: string; key: string; model: string; models: string; fallback: string; availableModels?: string[] }> = {
  gemini: { name: "Google Gemini", key: "GEMINI_API_KEY", model: "GEMINI_MODEL", models: "GEMINI_MODELS", fallback: "gemini-2.5-flash", availableModels: ["gemini-2.5-flash", "gemini-3.8-flash"] },
  groq: { name: "Groq", key: "GROQ_API_KEY", model: "GROQ_MODEL", models: "GROQ_MODELS", fallback: "llama-3.3-70b-versatile" },
  apivale: { name: "APIVALE", key: "APIVALE_API_KEY", model: "APIVALE_MODEL", models: "APIVALE_MODELS", fallback: "deepseek-v4-pro" },
  mistral: { name: "Mistral AI", key: "MISTRAL_API_KEY", model: "MISTRAL_MODEL", models: "MISTRAL_MODELS", fallback: "mistral-small-latest" },
};

export function providerCatalog(): ProviderInfo[] {
  return (Object.entries(providerDefinitions) as [Provider, (typeof providerDefinitions)[Provider]][]).map(([id, definition]) => {
    const defaultModel = process.env[definition.model]?.trim() || definition.fallback;
    const extraModels = (process.env[definition.models] || "").split(",").map((model) => model.trim()).filter(Boolean);
    return {
      id,
      name: definition.name,
      enabled: Boolean(process.env[definition.key]?.trim()),
      defaultModel,
      models: [...new Set([defaultModel, ...(definition.availableModels || []), ...extraModels])],
    };
  });
}

export class AIProviderError extends Error {
  status: number;
  constructor(message: string, status = 502) {
    super(message);
    this.name = "AIProviderError";
    this.status = status;
  }
}

function configFor(provider: Provider, model: string) {
  const definition = providerDefinitions[provider];
  if (!definition) throw new AIProviderError("That AI provider is not supported.", 400);
  const info = providerCatalog().find((entry) => entry.id === provider)!;
  if (!info.enabled) {
    throw new AIProviderError(`${info.name} is not configured yet. Add ${definition.key} to your server environment to enable it.`, 503);
  }
  if (!info.models.includes(model)) {
    throw new AIProviderError(`The selected ${info.name} model is not in the server's configured model list.`, 400);
  }
  return { key: process.env[definition.key]!, definition, info };
}

function providerMessage(role: ChatMessage["role"], content: string) {
  return { role: role === "assistant" ? "assistant" : role, content };
}

function friendlyProviderError(status: number, providerName: string) {
  if (status === 401 || status === 403) return `${providerName} rejected the server API key. Check the key in your environment settings.`;
  if (status === 404) return `The selected ${providerName} model is unavailable. Check the configured model name.`;
  if (status === 429) return `${providerName} is rate limiting requests. Please wait a moment and try again.`;
  if (status === 503) return `${providerName} is temporarily overloaded or unavailable (HTTP 503). Please try again shortly.`;
  if (status >= 500) return `${providerName} returned a server error (HTTP ${status}). Please try again shortly.`;
  return `${providerName} could not complete the request (HTTP ${status}).`;
}

export async function streamAI(
  provider: Provider,
  model: string,
  messages: ChatMessage[],
  onToken: (token: string) => void,
  options?: { signal?: AbortSignal },
): Promise<string> {
  const { key, definition, info } = configFor(provider, model);
  const timeout = AbortSignal.timeout(90_000);
  const signal = options?.signal ? AbortSignal.any([timeout, options.signal]) : timeout;
  let response: Response;

  try {
    if (provider === "gemini") {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`;
      const contents = messages.filter((message) => message.role !== "system").map((message) => ({
        role: message.role === "assistant" ? "model" : "user",
        parts: [{ text: message.content }],
      }));
      const systemInstruction = messages.find((message) => message.role === "system")?.content;
      const request: RequestInit = {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": key },
        signal,
        body: JSON.stringify({
          contents,
          ...(systemInstruction ? { systemInstruction: { parts: [{ text: systemInstruction }] } } : {}),
          generationConfig: { temperature: 0.65 },
        }),
      };
      response = await fetch(url, request);
      for (let attempt = 0; response.status === 503 && attempt < 2; attempt += 1) {
        await response.body?.cancel().catch(() => undefined);
        await new Promise((resolve) => setTimeout(resolve, 1000 * (attempt + 1)));
        response = await fetch(url, request);
      }
    } else {
      const baseUrl = provider === "mistral"
        ? process.env.MISTRAL_BASE_URL?.trim() || "https://api.mistral.ai/v1"
        : provider === "apivale"
          ? process.env.APIVALE_BASE_URL?.trim() || "https://apivale.com/v1"
          : "";
      const endpoint = provider === "groq"
        ? "https://api.groq.com/openai/v1/chat/completions"
        : `${(baseUrl || "").replace(/\/+$/, "")}/chat/completions`;
      response = await fetch(endpoint, {
        method: "POST",
        headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
        signal,
        body: JSON.stringify({
          model,
          messages: messages.map((message) => providerMessage(message.role, message.content)),
          temperature: 0.65,
          stream: true,
        }),
      });
    }
  } catch (error) {
    if (error instanceof AIProviderError) throw error;
    if (error instanceof Error && error.name === "TimeoutError") {
      throw new AIProviderError(`${info.name} took too long to respond. Please retry.`, 504);
    }
    throw new AIProviderError(`Could not connect to ${info.name}. Check your connection and provider settings.`, 502);
  }

  if (!response.ok) {
    await response.body?.cancel().catch(() => undefined);
    if (response.status >= 500) console.error(`${info.name} returned upstream HTTP ${response.status}.`);
    throw new AIProviderError(friendlyProviderError(response.status, info.name), response.status === 429 ? 429 : 502);
  }
  if (!response.body) throw new AIProviderError(`${info.name} returned an empty response stream.`);

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let fullText = "";
  const emit = (data: string) => {
    if (!data || data === "[DONE]") return;
    try {
      const payload = JSON.parse(data) as {
        choices?: Array<{ delta?: { content?: string | Array<{ text?: string }> } }>;
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        error?: { message?: string };
      };
      if (payload.error?.message) throw new AIProviderError(`${info.name}: ${payload.error.message}`);
      const openAIContent = payload.choices?.[0]?.delta?.content;
      const text = typeof openAIContent === "string"
        ? openAIContent
        : Array.isArray(openAIContent)
          ? openAIContent.map((part) => part.text || "").join("")
          : payload.candidates?.[0]?.content?.parts?.map((part) => part.text || "").join("") || "";
      if (text) {
        fullText += text;
        onToken(text);
      }
    } catch (error) {
      if (error instanceof AIProviderError) throw error;
      // Ignore provider heartbeat lines and incomplete non-JSON events.
    }
  };

  try {
    while (true) {
      const { done, value } = await reader.read();
      buffer += decoder.decode(value, { stream: !done });
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() || "";
      for (const line of lines) {
        if (line.startsWith("data:")) emit(line.slice(5).trim());
      }
      if (done) break;
    }
    if (buffer.startsWith("data:")) emit(buffer.slice(5).trim());
  } catch (error) {
    await reader.cancel().catch(() => undefined);
    if (error instanceof AIProviderError) throw error;
    throw new AIProviderError("The provider stream ended unexpectedly. Please retry.", 502);
  }
  if (!fullText.trim()) throw new AIProviderError(`${info.name} returned no text. Try another model or prompt.`);
  return fullText;
}

export async function completeAI(provider: Provider, model: string, messages: ChatMessage[]) {
  let output = "";
  await streamAI(provider, model, messages, (token) => { output += token; });
  return output;
}
