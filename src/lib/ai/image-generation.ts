import { randomInt } from "node:crypto";

export type ImageAspectRatio = "1:1" | "16:9" | "9:16" | "4:3";

const imageDimensions: Record<ImageAspectRatio, { width: number; height: number }> = {
  "1:1": { width: 1024, height: 1024 },
  "16:9": { width: 1024, height: 576 },
  "9:16": { width: 576, height: 1024 },
  "4:3": { width: 1024, height: 768 },
};

const imageContentTypes = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);

export class ImageGenerationError extends Error {
  status: number;

  constructor(message: string, status = 502) {
    super(message);
    this.name = "ImageGenerationError";
    this.status = status;
  }
}

function formatPrompt(prompt: string, enhance: boolean) {
  if (!enhance) return prompt;
  return `${prompt}\n\nVisual direction: use a deliberate composition, clear focal point, cohesive colors, and considered lighting. Preserve the subject and intent of the prompt.`;
}

function pollinationsEndpoint(prompt: string, model: string, ratio: ImageAspectRatio, seed: number) {
  const configuredBase = process.env.POLLINATIONS_BASE_URL?.trim() || "https://gen.pollinations.ai";
  let base: URL;
  try {
    base = new URL(configuredBase);
  } catch {
    throw new ImageGenerationError("POLLINATIONS_BASE_URL must be a valid HTTPS URL.", 503);
  }
  if (base.protocol !== "https:" || base.hostname !== "gen.pollinations.ai" || base.pathname !== "/" || base.username || base.password) {
    throw new ImageGenerationError("POLLINATIONS_BASE_URL must point to https://gen.pollinations.ai.", 503);
  }

  const dimensions = imageDimensions[ratio];
  const endpoint = new URL(`/image/${encodeURIComponent(prompt)}`, base);
  endpoint.searchParams.set("model", model);
  endpoint.searchParams.set("width", String(dimensions.width));
  endpoint.searchParams.set("height", String(dimensions.height));
  endpoint.searchParams.set("seed", String(seed));
  return endpoint;
}

function upstreamError(status: number) {
  if (status === 401) return "Pollinations rejected the server API key. Check POLLINATIONS_API_KEY.";
  if (status === 402) return "The Pollinations account balance or API key budget is insufficient.";
  if (status === 403) return "The Pollinations API key does not have permission to use the configured image model.";
  if (status === 404) return "The configured Pollinations image model is unavailable.";
  if (status === 429) return "Pollinations is rate limiting image requests. Wait a moment and try again.";
  if (status === 400) return "Pollinations rejected the prompt or image dimensions. Check the configured model and try again.";
  return "Pollinations is temporarily unavailable. Please try again shortly.";
}

export async function generatePollinationsImage(
  prompt: string,
  ratio: ImageAspectRatio,
  enhance: boolean,
  requestSignal?: AbortSignal,
) {
  const apiKey = process.env.POLLINATIONS_API_KEY?.trim();
  if (!apiKey) {
    throw new ImageGenerationError("Image Generation is not configured. Add POLLINATIONS_API_KEY to the server environment.", 503);
  }

  const model = process.env.POLLINATIONS_IMAGE_MODEL?.trim() || "black-forest-labs/flux.1-schnell";
  if (model.length > 200) throw new ImageGenerationError("POLLINATIONS_IMAGE_MODEL is invalid.", 503);
  const seed = randomInt(0, 2_147_483_647);
  const endpoint = pollinationsEndpoint(formatPrompt(prompt, enhance), model, ratio, seed);
  const timeout = AbortSignal.timeout(110_000);
  const signal = requestSignal ? AbortSignal.any([requestSignal, timeout]) : timeout;

  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: "GET",
      headers: { authorization: `Bearer ${apiKey}` },
      signal,
      cache: "no-store",
    });
  } catch (error) {
    if (error instanceof Error && error.name === "TimeoutError") {
      throw new ImageGenerationError("Image generation timed out. Please try again.", 504);
    }
    if (requestSignal?.aborted) throw error;
    throw new ImageGenerationError("Could not connect to Pollinations. Check the server connection and try again.");
  }

  if (!response.ok) {
    await response.body?.cancel().catch(() => undefined);
    const status = [400, 401, 402, 403, 404, 429].includes(response.status) ? response.status : 502;
    throw new ImageGenerationError(upstreamError(response.status), status);
  }

  const contentType = response.headers.get("content-type")?.split(";")[0].trim().toLowerCase() || "";
  if (!response.body || !imageContentTypes.has(contentType)) {
    await response.body?.cancel().catch(() => undefined);
    throw new ImageGenerationError("Pollinations returned an unsupported image response.");
  }

  const dimensions = response.headers.get("x-image-dimensions");
  return {
    body: response.body,
    contentType,
    model,
    seed,
    dimensions: dimensions && /^\d{1,5}x\d{1,5}$/.test(dimensions) ? dimensions : null,
  };
}
