import { jsonError, requestAddress } from "@/lib/http";
import { consumeRateLimit } from "@/lib/rate-limit";
import { generatePollinationsImage, ImageGenerationError, type ImageAspectRatio } from "@/lib/ai/image-generation";

export const runtime = "nodejs";
export const maxDuration = 120;

const aspectRatios: ImageAspectRatio[] = ["1:1", "16:9", "9:16", "4:3"];

export async function POST(request: Request) {
  try {
    if (!(await consumeRateLimit(`image:${requestAddress(request)}`, 6, 60))) {
      return jsonError("Too many image requests. Please wait a moment before generating another.", 429);
    }

    const body = await request.json().catch(() => null) as {
      prompt?: unknown;
      aspectRatio?: unknown;
      enhance?: unknown;
    } | null;
    const prompt = typeof body?.prompt === "string" ? body.prompt.trim() : "";
    const aspectRatio = body?.aspectRatio;
    const enhance = body?.enhance === true;

    if (!prompt) return jsonError("Describe the image you want to generate.");
    if (prompt.length > 4000) return jsonError("Image prompts must be 4,000 characters or fewer.", 413);
    if (typeof aspectRatio !== "string" || !aspectRatios.includes(aspectRatio as ImageAspectRatio)) {
      return jsonError("Choose a supported image aspect ratio.");
    }

    const image = await generatePollinationsImage(prompt, aspectRatio as ImageAspectRatio, enhance, request.signal);
    const headers = new Headers({
      "content-type": image.contentType,
      "cache-control": "no-store",
      "content-disposition": "inline; filename=\"banglaai-generated-image\"",
      "x-image-model": image.model,
      "x-image-seed": String(image.seed),
      "x-image-aspect-ratio": aspectRatio,
      "x-content-type-options": "nosniff",
    });
    if (image.dimensions) headers.set("x-image-dimensions", image.dimensions);
    return new Response(image.body, { headers });
  } catch (error) {
    if (error instanceof ImageGenerationError) return jsonError(error.message, error.status);
    if (request.signal.aborted) return new Response(null, { status: 499 });
    console.error("Image generation failed", error instanceof Error ? error.message : "unknown error");
    return jsonError("Image generation could not be completed. Please try again.", 500);
  }
}
