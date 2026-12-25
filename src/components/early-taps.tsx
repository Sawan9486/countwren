"use client";

import { useLayoutEffect } from "react";
import "@/lib/early-taps";

function press(button: HTMLButtonElement) {
  if (!button.isConnected || button.disabled) return;
  // Tabs and selects listen for the press, not the click, so repeat the whole tap.
  const init = { bubbles: true, cancelable: true, button: 0 };
  button.dispatchEvent(new PointerEvent("pointerdown", { ...init, pointerType: "mouse" }));
  button.dispatchEvent(new MouseEvent("mousedown", init));
  button.focus({ preventScroll: true });
  button.click();
}

/** Repeats the taps made before the page was ready. Goes last in the body. */
export function EarlyTaps() {
  useLayoutEffect(() => {
    const taps = window.takeEarlyTaps?.() ?? [];
    const files = [...document.querySelectorAll<HTMLInputElement>("input[type=file]")];
    // After the other components have finished setting up.
    setTimeout(() => {
      taps.forEach(press);
      for (const input of files)
        if (input.files?.length) input.dispatchEvent(new Event("change", { bubbles: true }));
    });
  }, []);
  return null;
}
