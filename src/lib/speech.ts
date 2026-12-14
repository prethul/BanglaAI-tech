
export type VoiceLang = "bn-BD" | "en-US";

/* ---------- Minimal SpeechRecognition typings (TS lib.dom does not ship them reliably) ---------- */

export interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence?: number;
}

export interface SpeechRecognitionResultLike extends ArrayLike<SpeechRecognitionAlternativeLike> {
  isFinal: boolean;
}

export interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

export interface SpeechRecognitionErrorEventLike {
  error: string;
}

export interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

export function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function isSpeechSynthesisSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    "speechSynthesis" in window &&
    "SpeechSynthesisUtterance" in window
  );
}

/* ---------- Friendly error messages ---------- */

export function recognitionErrorMessage(code: string, lang: VoiceLang): string {
  const bn = lang === "bn-BD";
  switch (code) {
    case "not-allowed":
    case "service-not-allowed":
      return bn
        ? "মাইক্রোফোনের অনুমতি দেওয়া হয়নি। ব্রাউজার সেটিংস থেকে অনুমতি দিন।"
        : "Microphone permission was denied. Allow it in your browser settings.";
    case "no-speech":
      return bn ? "কিছু শোনা যায়নি, আবার চেষ্টা করুন।" : "No speech detected. Please try again.";
    case "audio-capture":
      return bn ? "কোনো মাইক্রোফোন পাওয়া যায়নি।" : "No microphone was found.";
    case "network":
      return bn
        ? "নেটওয়ার্ক সমস্যা। ইন্টারনেট সংযোগ দেখুন।"
        : "Network error. Check your internet connection.";
    case "language-not-supported":
      return bn ? "এই ব্রাউজারে বাংলা ভয়েস ইনপুট সাপোর্ট করে না।" : "This language is not supported.";
    default:
      return bn ? "ভয়েস ইনপুটে সমস্যা হয়েছে। আবার চেষ্টা করুন।" : "Voice input failed. Please try again.";
  }
}



/** Strips Markdown so the voice does not read symbols, URLs, or code blocks. */
export function cleanTextForSpeech(markdown: string): string {
  return markdown
    .replace(/```[\s\S]*?```/g, " ") // fenced code blocks are skipped
    .replace(/`([^`]*)`/g, "$1")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ") // images
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1") // links -> link text
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/^\s{0,3}#{1,6}\s+/gm, "") // headings
    .replace(/^\s*>\s?/gm, "") // blockquotes
    .replace(/^\s*[-*+]\s+/gm, "") // bullets
    .replace(/^\s*\d+[.)]\s+/gm, "") // numbered lists
    .replace(/^\s*\|?[\s:-]+\|[\s|:-]*$/gm, " ") // table separator rows
    .replace(/\|/g, ", ")
    .replace(/\[\d+\]/g, "") // citation markers like [1]
    .replace(/(\*\*|__|\*|_|~~)/g, "")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{2,}/g, "\n")
    .trim();
}

/**
 * Chrome stops long utterances after roughly 15 seconds, so text is split into
 * short sentence-based chunks that are queued one after another.
 */
export function chunkForSpeech(text: string, maxLen = 180): string[] {
  const sentences = text.match(/[^।.!?\n]+[।.!?]*/g)?.map((s) => s.trim()).filter(Boolean) ?? [];
  const chunks: string[] = [];
  let current = "";

  const pushWords = (sentence: string) => {
    let buffer = "";
    for (const word of sentence.split(/\s+/)) {
      if ((buffer + " " + word).trim().length > maxLen) {
        if (buffer) chunks.push(buffer);
        buffer = word;
      } else {
        buffer = (buffer + " " + word).trim();
      }
    }
    return buffer;
  };

  for (const sentence of sentences) {
    const joined = (current + " " + sentence).trim();
    if (joined.length <= maxLen) {
      current = joined;
      continue;
    }
    if (current) chunks.push(current);
    current = sentence.length <= maxLen ? sentence : pushWords(sentence);
  }
  if (current) chunks.push(current);
  return chunks;
}

/* ---------- Voice selection ---------- */

const normalizeLang = (value: string) => value.toLowerCase().replace("_", "-");

/** Prefers an exact match (bn-BD), then any voice of the same language (bn-IN, bn). */
export function pickVoice(
  voices: SpeechSynthesisVoice[],
  lang: string,
): SpeechSynthesisVoice | null {
  const target = normalizeLang(lang);
  const prefix = target.split("-")[0];
  return (
    voices.find((voice) => normalizeLang(voice.lang) === target) ??
    voices.find((voice) => normalizeLang(voice.lang).startsWith(prefix)) ??
    null
  );
}