import seedrandom from "seedrandom";
import { esc } from "./html.ts";

/** An 8 whose loop doesn't close at the top, as a hurried hand writes it. It could be read as a 3. */
const OPEN_EIGHT = `<svg width="19" height="31" viewBox="0 0 19 31" style="display:inline-block;vertical-align:-6px"><path d="M10.5 3.5C5.5 2.5 2.5 6.5 5 10.5 7.5 14.5 14.5 15.5 15 21.5 15.3 27.5 6 29.5 3.8 24.5 2 19.5 10 15.5 16.5 5.5" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round"/></svg>`;

/** Writes text by hand: each letter turns and sits a little differently, the same way every run. */
export function handwriter(seed: string) {
  const random = seedrandom(seed);
  const spread = (size: number) => (random() * 2 - 1) * size;
  const letter = (body: string) =>
    `<span style="display:inline-block;transform:translateY(${spread(1.5).toFixed(2)}px) rotate(${spread(2).toFixed(2)}deg)">${body}</span>`;
  return {
    write: (text: string) => [...text].map((c) => (c === " " ? "&nbsp;" : letter(esc(c)))).join(""),
    openEight: () => letter(OPEN_EIGHT),
    drift: () => spread(2.5).toFixed(2),
  };
}
