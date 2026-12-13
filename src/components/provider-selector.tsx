"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { Check, ChevronDown } from "lucide-react";
import Image from "next/image";
import type { ProviderInfo } from "@/lib/ai/providers";

const providerLogos: Record<ProviderInfo["id"], string> = {
  gemini: "/provider-logos/gemini.svg",
  groq: "/provider-logos/groq.svg",
  apivale: "/provider-logos/apivale.svg",
  mistral: "/provider-logos/mistral.svg",
};

function nextEnabledIndex(providers: ProviderInfo[], start: number, direction: 1 | -1) {
  for (let offset = 1; offset <= providers.length; offset += 1) {
    const index = (start + direction * offset + providers.length) % providers.length;
    if (providers[index].enabled) return index;
  }
  return start;
}

export function ProviderSelector({
  providers, provider, onProviderChange,
}: {
  providers: ProviderInfo[];
  provider: string;
  onProviderChange: (provider: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const listboxId = useId();
  const selectedIndex = providers.findIndex((item) => item.id === provider);
  const selected = providers[selectedIndex];

  useEffect(() => {
    if (!open) return;
    const closeOnOutsidePointer = (event: PointerEvent) => {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener("pointerdown", closeOnOutsidePointer);
    return () => document.removeEventListener("pointerdown", closeOnOutsidePointer);
  }, [open]);

  const showMenu = () => {
    const firstEnabled = providers.findIndex((item) => item.enabled);
    setActiveIndex(selectedIndex >= 0 && providers[selectedIndex].enabled ? selectedIndex : Math.max(firstEnabled, 0));
    setOpen(true);
  };

  const chooseProvider = (item: ProviderInfo) => {
    if (!item.enabled) return;
    onProviderChange(item.id);
    setOpen(false);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === "Escape") {
      setOpen(false);
      return;
    }
    if (!open) {
      if (event.key === "ArrowDown" || event.key === "ArrowUp" || event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        showMenu();
      }
      return;
    }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((index) => nextEnabledIndex(providers, index, event.key === "ArrowDown" ? 1 : -1));
    } else if (event.key === "Home" || event.key === "End") {
      event.preventDefault();
      const indices = providers.map((item, index) => item.enabled ? index : -1).filter((index) => index >= 0);
      if (indices.length) setActiveIndex(event.key === "Home" ? indices[0] : indices[indices.length - 1]);
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      const item = providers[activeIndex];
      if (item) chooseProvider(item);
    } else if (event.key === "Tab") {
      setOpen(false);
    }
  };

  return (
    <div ref={rootRef} className="provider-selector">
      <button
        type="button"
        role="combobox"
        className="provider-selector-trigger"
        aria-label={`AI provider: ${selected?.name || "Select provider"}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listboxId}
        aria-activedescendant={open ? `${listboxId}-option-${activeIndex}` : undefined}
        onClick={() => open ? setOpen(false) : showMenu()}
        onKeyDown={handleKeyDown}
      >
        {selected && <Image className="provider-logo" src={providerLogos[selected.id]} width={24} height={24} alt="" aria-hidden="true" />}
        <span className="provider-selector-name">{selected?.name || "Select provider"}</span>
        <ChevronDown className="provider-selector-chevron" size={13} aria-hidden="true" />
      </button>
      {open && (
        <div id={listboxId} className="provider-selector-options" role="listbox" aria-label="AI provider">
          {providers.map((item, index) => (
            <button
              key={item.id}
              id={`${listboxId}-option-${index}`}
              type="button"
              role="option"
              aria-selected={item.id === provider}
              aria-disabled={!item.enabled}
              tabIndex={-1}
              className={`provider-selector-option ${item.id === provider ? "provider-selector-option-selected" : ""} ${index === activeIndex && item.enabled ? "provider-selector-option-active" : ""}`}
              disabled={!item.enabled}
              onMouseDown={(event) => event.preventDefault()}
              onMouseMove={() => { if (item.enabled) setActiveIndex(index); }}
              onClick={() => chooseProvider(item)}
            >
              <Image className="provider-logo" src={providerLogos[item.id]} width={24} height={24} alt="" aria-hidden="true" />
              <span className="provider-option-copy">
                <span className="provider-option-name">{item.name}</span>
                <span className="provider-option-status">{item.enabled ? "Available" : "Not configured"}</span>
              </span>
              {item.id === provider && <Check className="provider-option-check" size={15} aria-hidden="true" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
