"use client";

import { useSyncExternalStore } from "react";

/** One page is built for every wrong address, so only the browser knows which it was. */
export function WrongAddress() {
  const path = useSyncExternalStore(
    () => () => {},
    () => window.location.pathname,
    () => "",
  );
  return <p className="num mt-2 min-h-5 wrap-anywhere text-rail-text">{path}</p>;
}
