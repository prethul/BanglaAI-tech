// src/hooks/use-voice-lang.ts
"use client";

import { useCallback, useSyncExternalStore } from "react";
import type { VoiceLang } from "@/lib/speech";

const STORAGE_KEY = "banglaai:voice-lang";
const DEFAULT_VOICE_LANG: VoiceLang = "bn-BD";
const listeners = new Set<() => void>();

function getStoredVoiceLang(): VoiceLang {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === "bn-BD" || saved === "en-US") return saved;
  } catch {
    // Storage can be blocked; use the default language.
  }
  return DEFAULT_VOICE_LANG;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

/** Voice language (Bangla by default), remembered per browser. */
export function useVoiceLang() {
  const lang = useSyncExternalStore(subscribe, getStoredVoiceLang, () => DEFAULT_VOICE_LANG);

  const setLang = useCallback((next: VoiceLang) => {
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Ignore storage errors.
    }
    listeners.forEach((listener) => listener());
  }, []);

  return { lang, setLang };
}