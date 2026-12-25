import type { ExtractionAdapter } from "../adapter.ts";
import { byokAdapter } from "./adapter.ts";

// Only the reader is kept, in this tab's memory. The key is inside it and can't be read back out.
let reader: ExtractionAdapter | null = null;
const listeners = new Set<() => void>();

function set(next: ExtractionAdapter | null) {
  reader = next;
  listeners.forEach((listener) => listener());
}

export const ownKey = {
  use: (key: string) => set(byokAdapter(key)),
  forget: () => set(null),
  reader: () => reader,
  isHeld: () => reader !== null,
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  },
};

// A page that is left can be kept whole by the browser for the Back button. The key goes first.
if (typeof window !== "undefined") window.addEventListener("pagehide", ownKey.forget);
