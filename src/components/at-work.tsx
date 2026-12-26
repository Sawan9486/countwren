"use client";

import { useEffect } from "react";

const MINUTE = 60_000;
const SIGNS = ["pointerdown", "pointermove", "keydown", "scroll"] as const;

/**
 * Reading a long document or filling in a field sends nothing to the server, which could then take
 * the demo for unused and put it back. So a page in use says so, once a minute at most.
 */
export function AtWork() {
  useEffect(() => {
    // Loading the page counted already.
    let last = Date.now();
    const say = () => {
      if (Date.now() - last < MINUTE) return;
      last = Date.now();
      fetch("/api/active", { method: "POST" }).catch(() => {});
    };
    const how = { capture: true, passive: true };
    for (const sign of SIGNS) document.addEventListener(sign, say, how);
    return () => {
      for (const sign of SIGNS) document.removeEventListener(sign, say, how);
    };
  }, []);
  return null;
}
