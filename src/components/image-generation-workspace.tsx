"use client";

import Image from "next/image";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowDownToLine, Check, Copy, ImagePlus, LoaderCircle, RefreshCw, Sparkles, WandSparkles } from "lucide-react";

type AspectRatio = "1:1" | "16:9" | "9:16" | "4:3";
type GeneratedImage = {
  id: string;
  src: string;
  prompt: string;
  aspectRatio: AspectRatio;
  enhanced: boolean;
  model: string;
  dimensions: string | null;
  contentType: string;
  createdAt: number;
};
type GenerationStatus = { kind: "idle" | "loading" | "success" | "error"; message: string };

const aspectRatios: { value: AspectRatio; label: string }[] = [
  { value: "1:1", label: "Square · 1:1" },
  { value: "16:9", label: "Landscape · 16:9" },
  { value: "9:16", label: "Portrait · 9:16" },
  { value: "4:3", label: "Classic · 4:3" },
];
const supportedImageTypes = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);

function imageExtension(contentType: string) {
  return contentType === "image/jpeg" ? "jpg" : contentType.split("/")[1] || "png";
}

export function ImageGenerationWorkspace({ visible }: { visible: boolean }) {
  const [prompt, setPrompt] = useState("");
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>("1:1");
  const [enhancePrompt, setEnhancePrompt] = useState(false);
  const [images, setImages] = useState<GeneratedImage[]>([]);
  const [status, setStatus] = useState<GenerationStatus>({ kind: "idle", message: "" });
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const generatingRef = useRef(false);
  const imagesRef = useRef<GeneratedImage[]>([]);
  const objectUrlsRef = useRef(new Set<string>());
  const copiedTimerRef = useRef<number | null>(null);

  useEffect(() => () => {
    objectUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    if (copiedTimerRef.current !== null) window.clearTimeout(copiedTimerRef.current);
  }, []);

  const generate = async (
    imagePrompt = prompt,
    ratio = aspectRatio,
    enhanced = enhancePrompt,
  ) => {
    const trimmedPrompt = imagePrompt.trim();
    if (!trimmedPrompt || generatingRef.current) return;
    generatingRef.current = true;
    setStatus({ kind: "loading", message: "Creating your image with Pollinations…" });

    try {
      const response = await fetch("/api/image/generate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ prompt: trimmedPrompt, aspectRatio: ratio, enhance: enhanced }),
      });
      if (!response.ok) {
        const payload = await response.json().catch(() => ({})) as { error?: string };
        throw new Error(payload.error || "Image generation could not be completed.");
      }

      const contentType = response.headers.get("content-type")?.split(";")[0].trim().toLowerCase() || "";
      if (!supportedImageTypes.has(contentType)) {
        await response.body?.cancel().catch(() => undefined);
        throw new Error("Pollinations returned an unsupported image format.");
      }
      const blob = await response.blob();
      if (!blob.size) throw new Error("Pollinations returned an empty image.");

      const src = URL.createObjectURL(blob);
      objectUrlsRef.current.add(src);
      const generated: GeneratedImage = {
        id: crypto.randomUUID(),
        src,
        prompt: trimmedPrompt,
        aspectRatio: ratio,
        enhanced,
        model: response.headers.get("x-image-model") || "Pollinations image model",
        dimensions: response.headers.get("x-image-dimensions"),
        contentType,
        createdAt: Date.now(),
      };
      const nextImages = [generated, ...imagesRef.current].slice(0, 12);
      const retainedUrls = new Set(nextImages.map((item) => item.src));
      imagesRef.current.forEach((item) => {
        if (!retainedUrls.has(item.src)) {
          URL.revokeObjectURL(item.src);
          objectUrlsRef.current.delete(item.src);
        }
      });
      imagesRef.current = nextImages;
      setImages(nextImages);
      setStatus({ kind: "success", message: "Image created. It is ready to preview and download." });
    } catch (error) {
      setStatus({
        kind: "error",
        message: error instanceof Error ? error.message : "Image generation could not be completed.",
      });
    } finally {
      generatingRef.current = false;
    }
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void generate();
  };

  const copyPrompt = async (image: GeneratedImage) => {
    try {
      await navigator.clipboard.writeText(image.prompt);
      setCopiedId(image.id);
      if (copiedTimerRef.current !== null) window.clearTimeout(copiedTimerRef.current);
      copiedTimerRef.current = window.setTimeout(() => setCopiedId(null), 1500);
    } catch {
      setStatus({ kind: "error", message: "Your browser blocked clipboard access." });
    }
  };

  return (
    <section
      className={`image-generation-page ${visible ? "" : "image-generation-hidden"}`}
      aria-label="Image Generation"
      aria-hidden={!visible}
    >
      <header className="image-generation-header">
        <div>
          <p className="eyebrow">BANGLAAI IMAGE STUDIO</p>
          <h1>Create images with BanglaAI</h1>
          <p className="image-generation-subtitle">Turn your imagination into stunning visuals.</p>
        </div>
        <span className="image-provider-badge"><Sparkles size={14} /> Pollinations only</span>
      </header>

      <div className="image-generation-layout">
        <form className="image-prompt-card" onSubmit={submit}>
          <label htmlFor="image-generation-prompt">Describe the image you want to create</label>
          <textarea
            id="image-generation-prompt"
            value={prompt}
            onChange={(event) => setPrompt(event.target.value)}
            maxLength={4000}
            rows={6}
            placeholder="A cinematic mountain observatory beneath a sky full of stars…"
            required
          />
          <div className="image-prompt-count">{prompt.length.toLocaleString()} / 4,000</div>

          <div className="image-generation-settings">
            <label className="image-aspect-setting" htmlFor="image-aspect-ratio">
              <span>Aspect ratio</span>
              <select
                id="image-aspect-ratio"
                value={aspectRatio}
                onChange={(event) => setAspectRatio(event.target.value as AspectRatio)}
              >
                {aspectRatios.map((ratio) => <option key={ratio.value} value={ratio.value}>{ratio.label}</option>)}
              </select>
            </label>
            <label className="image-enhance-toggle">
              <input
                type="checkbox"
                checked={enhancePrompt}
                onChange={(event) => setEnhancePrompt(event.target.checked)}
              />
              <span className="image-enhance-icon"><WandSparkles size={15} /></span>
              <span><strong>Enhance prompt</strong><small>Add composition and lighting guidance</small></span>
            </label>
          </div>

          <button type="submit" className="button-primary image-generate-button" disabled={!prompt.trim() || status.kind === "loading"}>
            {status.kind === "loading" ? <LoaderCircle size={16} className="spin" /> : <ImagePlus size={16} />}
            {status.kind === "loading" ? "Generating image…" : "Generate Image"}
          </button>
          <p className="image-prompt-note">Your prompt is sent only to Pollinations for image generation.</p>

          {status.message && (
            <div className={`image-generation-status image-status-${status.kind}`} role={status.kind === "error" ? "alert" : "status"} aria-live="polite">
              {status.kind === "loading" && <LoaderCircle size={15} className="spin" />}
              {status.kind === "success" && <Check size={15} />}
              {status.kind === "error" && <span aria-hidden="true">!</span>}
              <span>{status.message}</span>
            </div>
          )}
        </form>

        <section className="image-gallery-section" aria-label="Generated image gallery">
          <div className="image-gallery-heading">
            <div><h2>Generated images</h2><p>Your recent creations in this session</p></div>
            <span>{images.length} / 12</span>
          </div>
          {images.length ? (
            <div className="generated-image-grid">
              {images.map((image, index) => (
                <article className={`generated-image-card ${index === 0 ? "generated-image-featured" : ""}`} key={image.id}>
                  <div className="generated-image-preview" style={{ aspectRatio: image.aspectRatio.replace(":", " / ") }}>
                    <Image src={image.src} alt={image.prompt} fill unoptimized sizes="(max-width: 700px) 100vw, (max-width: 1200px) 50vw, 40vw" />
                  </div>
                  <div className="generated-image-details">
                    <p className="generated-image-prompt">{image.prompt}</p>
                    <div className="generated-image-metadata">
                      <span>{image.model}</span><span>{image.aspectRatio}{image.dimensions ? ` · ${image.dimensions}` : ""}</span>
                      <time dateTime={new Date(image.createdAt).toISOString()}>{new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(image.createdAt)}</time>
                    </div>
                    <div className="generated-image-actions">
                      <a className="button-secondary" href={image.src} download={`banglaai-image-${image.id.slice(0, 8)}.${imageExtension(image.contentType)}`}>
                        <ArrowDownToLine size={14} /> Download
                      </a>
                      <button type="button" className="button-secondary" onClick={() => void generate(image.prompt, image.aspectRatio, image.enhanced)} disabled={status.kind === "loading"}>
                        <RefreshCw size={14} /> Regenerate
                      </button>
                      <button type="button" className="button-secondary image-copy-prompt" onClick={() => void copyPrompt(image)}>
                        {copiedId === image.id ? <Check size={14} /> : <Copy size={14} />}
                        {copiedId === image.id ? "Copied" : "Copy prompt"}
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className="image-gallery-empty">
              <span><ImagePlus size={22} /></span>
              <strong>Your generated images will appear here</strong>
              <p>Write a prompt, choose an aspect ratio, and create your first image.</p>
            </div>
          )}
        </section>
      </div>
    </section>
  );
}
