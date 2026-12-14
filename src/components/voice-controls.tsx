// src/components/voice-controls.tsx
"use client";

import { useEffect } from "react";
import { Mic, Square, Volume2 } from "lucide-react";
import { useSpeechRecognition } from "@/lib/use-speech-recognition";
import {
  speakText,
  stopSpeaking,
  useSpeechSynthesisState,
} from "@/lib/use-speech-synthesis";
import type { VoiceLang } from "@/lib/speech";

/* ------------------------------------------------------------------ */
/* Mic button: put it next to the prompt box                           */
/* ------------------------------------------------------------------ */

interface VoiceInputButtonProps {
  lang: VoiceLang;
  /** Receives each recognised phrase. Append it to your input value. */
  onText: (text: string) => void;
  disabled?: boolean;
}

export function VoiceInputButton({ lang, onText, disabled }: VoiceInputButtonProps) {
  const { supported, listening, interim, error, toggle } = useSpeechRecognition({
    lang,
    onFinalText: onText,
  });
  const bn = lang === "bn-BD";

  useEffect(() => {
    if (disabled && listening) toggle();
  }, [disabled, listening, toggle]);

  // Firefox and some browsers have no speech recognition, so the button is hidden there.
  if (!supported) return null;

  const label = listening
    ? bn ? "রেকর্ডিং বন্ধ করুন" : "Stop recording"
    : bn ? "বাংলায় বলুন" : "Speak your prompt";

  return (
    <span className="voice-input">
      <button
        type="button"
        className={`voice-btn${listening ? " is-listening" : ""}`}
        onClick={toggle}
        disabled={disabled}
        aria-pressed={listening}
        aria-label={label}
        title={label}
      >
        {listening ? <Square size={16} aria-hidden /> : <Mic size={18} aria-hidden />}
      </button>

      {(listening || error) && (
        <span className={`voice-status${error ? " is-error" : ""}`} role="status" aria-live="polite">
          {error ?? (interim || (bn ? "শুনছি..." : "Listening..."))}
        </span>
      )}
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* Speaker button: put it under each assistant message                 */
/* ------------------------------------------------------------------ */

interface SpeakButtonProps {
  /** Unique message id, so only the playing message shows the stop icon. */
  id: string;
  /** The assistant message text (Markdown is cleaned automatically). */
  text: string;
  lang: VoiceLang;
}

export function SpeakButton({ id, text, lang }: SpeakButtonProps) {
  const { supported, voiceAvailable, speakingId } = useSpeechSynthesisState(lang);
  const bn = lang === "bn-BD";
  const active = speakingId === id;

  if (!supported || !text.trim()) return null;

  const label = active
    ? bn ? "পড়া বন্ধ করুন" : "Stop reading"
    : bn ? "জোরে পড়ুন" : "Read aloud";
  const warning = !voiceAvailable
    ? bn
      ? "এই ডিভাইসে বাংলা ভয়েস পাওয়া যায়নি। অন্য ব্রাউজার (Edge/Chrome) বা ডিভাইস চেষ্টা করুন।"
      : "No voice for this language was found on this device."
    : null;

  return (
    <button
      type="button"
      className={`voice-btn voice-btn--small${active ? " is-listening" : ""}${warning ? " no-voice" : ""}`}
      onClick={() => (active ? stopSpeaking() : speakText(id, text, lang))}
      aria-pressed={active}
      aria-label={label}
      title={warning ?? label}
    >
      {active ? <Square size={14} aria-hidden /> : <Volume2 size={16} aria-hidden />}
    </button>
  );
}

/* ------------------------------------------------------------------ */
/* Language toggle: Bangla / English                                    */
/* ------------------------------------------------------------------ */

interface VoiceLangToggleProps {
  lang: VoiceLang;
  onChange: (lang: VoiceLang) => void;
}

export function VoiceLangToggle({ lang, onChange }: VoiceLangToggleProps) {
  return (
    <span className="voice-lang" role="group" aria-label={lang === "bn-BD" ? "ভয়েসের ভাষা" : "Voice language"}>
      <button
        type="button"
        className={lang === "bn-BD" ? "is-active" : ""}
        onClick={() => onChange("bn-BD")}
        aria-pressed={lang === "bn-BD"}
      >
        বাংলা
      </button>
      <button
        type="button"
        className={lang === "en-US" ? "is-active" : ""}
        onClick={() => onChange("en-US")}
        aria-pressed={lang === "en-US"}
      >
        EN
      </button>
    </span>
  );
}