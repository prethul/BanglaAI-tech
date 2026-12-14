// src/hooks/use-speech-synthesis.ts
"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import {
  chunkForSpeech,
  cleanTextForSpeech,
  isSpeechSynthesisSupported,
  pickVoice,
  type VoiceLang,
} from "@/lib/speech";

/*
 * One shared "player" for the whole app, so only one message speaks at a time
 * and every Speak button always shows the correct state.
 */
let speakingId: string | null = null;
let playToken = 0;
const listeners = new Set<() => void>();

function setSpeakingId(id: string | null) {
  speakingId = id;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function stopSpeaking() {
  playToken += 1;
  if (isSpeechSynthesisSupported()) window.speechSynthesis.cancel();
  setSpeakingId(null);
}

/** Speaks a message. `id` identifies the message so its button can show "playing". */
export function speakText(id: string, text: string, lang: VoiceLang) {
  if (!isSpeechSynthesisSupported()) return;

  const synth = window.speechSynthesis;
  playToken += 1;
  const token = playToken;
  synth.cancel();

  const chunks = chunkForSpeech(cleanTextForSpeech(text));
  if (chunks.length === 0) {
    setSpeakingId(null);
    return;
  }

  const voice = pickVoice(synth.getVoices(), lang);
  setSpeakingId(id);

  chunks.forEach((chunk, index) => {
    const utterance = new SpeechSynthesisUtterance(chunk);
    utterance.lang = voice?.lang ?? lang;
    if (voice) utterance.voice = voice;
    utterance.rate = 0.95;
    utterance.onend = () => {
      if (playToken === token && index === chunks.length - 1) setSpeakingId(null);
    };
    utterance.onerror = () => {
      if (playToken === token) setSpeakingId(null);
    };
    synth.speak(utterance);
  });
}

/** Reactive state for buttons: support, voice availability, and which message is speaking. */
export function useSpeechSynthesisState(lang: VoiceLang) {
  const supported = useSyncExternalStore(
    subscribe,
    isSpeechSynthesisSupported,
    () => false,
  );
  const [voiceAvailable, setVoiceAvailable] = useState(true);
  const currentId = useSyncExternalStore(
    subscribe,
    () => speakingId,
    () => null,
  );

  useEffect(() => {
    if (!supported) return;

    const synth = window.speechSynthesis;
    const refresh = () => {
      const voices = synth.getVoices();
      // Voices load asynchronously; an empty list means "not loaded yet", not "missing".
      setVoiceAvailable(voices.length === 0 ? true : pickVoice(voices, lang) !== null);
    };

    refresh();
    synth.addEventListener("voiceschanged", refresh);
    return () => synth.removeEventListener("voiceschanged", refresh);
  }, [lang, supported]);

  return { supported, voiceAvailable, speakingId: currentId };
}