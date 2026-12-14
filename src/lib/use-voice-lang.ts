// src/hooks/use-voice-lang.ts
"use client";

import { useCallback, useEffect, useState } from "react";
import type { VoiceLang } from "@/lib/speech";

const STORAGE_KEY = "banglaai:voice-lang";

/** Voice language (Bangla by default), remembered per browser. */
export function useVoiceLang() {
  const [lang, setLangState] = useState<VoiceLang>("bn-BD");

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved === "bn-BD" || saved === "en-US") setLangState(saved);
    } catch {
      // Storage can be blocked; the default language is fine.
    }
  }, []);

  const setLang = useCallback((next: VoiceLang) => {
    setLangState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Ignore storage errors.
    }
  }, []);

  return { lang, setLang };
}