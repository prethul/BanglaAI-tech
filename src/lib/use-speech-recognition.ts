// src/hooks/use-speech-recognition.ts
"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  getSpeechRecognitionCtor,
  recognitionErrorMessage,
  type SpeechRecognitionLike,
  type VoiceLang,
} from "@/lib/speech";

interface Options {
  lang: VoiceLang;
  /** Called with each finished phrase. Append it to your prompt input. */
  onFinalText: (text: string) => void;
}

const subscribeToSupport = () => () => {};
const getSupportSnapshot = () => getSpeechRecognitionCtor() !== null;

export function useSpeechRecognition({ lang, onFinalText }: Options) {
  const supported = useSyncExternalStore(subscribeToSupport, getSupportSnapshot, () => false);
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState("");
  const [error, setError] = useState<string | null>(null);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const callbackRef = useRef(onFinalText);

  // Always call the latest callback without restarting the microphone.
  useEffect(() => {
    callbackRef.current = onFinalText;
  }, [onFinalText]);

  // Auto-hide error messages.
  useEffect(() => {
    if (!error) return;
    const timer = window.setTimeout(() => setError(null), 5000);
    return () => window.clearTimeout(timer);
  }, [error]);

  const stop = useCallback(() => {
    recognitionRef.current?.stop();
  }, []);

  const start = useCallback(() => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setError(recognitionErrorMessage("language-not-supported", lang));
      return;
    }

    recognitionRef.current?.abort();
    const recognition = new Ctor();
    recognition.lang = lang;
    // false = one phrase per tap, which is the most reliable setting on Android Chrome.
    // Set true if you want it to keep listening until the user taps stop.
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => {
      setError(null);
      setListening(true);
    };

    recognition.onresult = (event) => {
      let interimText = "";
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const result = event.results[i];
        const transcript = result[0]?.transcript ?? "";
        if (result.isFinal) {
          const finalText = transcript.trim();
          if (finalText) callbackRef.current(finalText);
        } else {
          interimText += transcript;
        }
      }
      setInterim(interimText);
    };

    recognition.onerror = (event) => {
      if (event.error !== "aborted") setError(recognitionErrorMessage(event.error, lang));
    };

    recognition.onend = () => {
      setListening(false);
      setInterim("");
      if (recognitionRef.current === recognition) recognitionRef.current = null;
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
    } catch {
      recognitionRef.current = null;
      setListening(false);
      setError(recognitionErrorMessage("unknown", lang));
    }
  }, [lang]);

  const toggle = useCallback(() => {
    if (recognitionRef.current) stop();
    else start();
  }, [start, stop]);

  // Stop listening if the language changes or the component unmounts.
  useEffect(() => {
    return () => {
      recognitionRef.current?.abort();
    };
  }, [lang]);

  return { supported, listening, interim, error, start, stop, toggle };
}