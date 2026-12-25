import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";

export const WIDTHS = [320, 375, 768, 1280, 1440];

/** Headings that break over lines and end with a single word. Words joined by a no-break space count as they read. */
export function looseHeadings(page: Page): Promise<string[]> {
  return page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>("h1, h2, h3")].flatMap((heading) => {
      if (heading.offsetParent === null || heading.closest(".sr-only")) return [];
      const lines = new Map<number, number>();
      const walker = document.createTreeWalker(heading, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const node = walker.currentNode as Text;
        for (const word of node.data.matchAll(/\S+/g)) {
          const range = document.createRange();
          range.setStart(node, word.index);
          range.setEnd(node, word.index + word[0].length);
          const top = Math.round(range.getBoundingClientRect().top / 4);
          lines.set(top, (lines.get(top) ?? 0) + 1);
        }
      }
      const counts = [...lines.entries()].sort(([a], [b]) => a - b).map(([, count]) => count);
      return counts.length > 1 && counts.at(-1) === 1 ? [heading.innerText] : [];
    }),
  );
}

/** Waits for the real page to replace its loading state, for fonts, and for every animation that ends. A colour halfway through a fade isn't a real one. */
export async function settled(page: Page): Promise<void> {
  await page.waitForLoadState("load");
  await page.locator("[data-loading]").waitFor({ state: "detached" });
  await page.evaluate(async () => {
    await document.fonts.ready;
    const ending = () =>
      document
        .getAnimations()
        .filter(
          (animation) =>
            animation.playState === "running" &&
            Number.isFinite(Number(animation.effect?.getComputedTiming().endTime)),
        );
    // One animation can start another, so look again until none is left.
    while (ending().length > 0)
      await Promise.all(ending().map((animation) => animation.finished.catch(() => {})));
  });
}

export async function accessibilityProblems(page: Page): Promise<string[]> {
  await settled(page);
  const { violations } = await new AxeBuilder({ page }).analyze();
  return violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(" | ")}`);
}

export function sidewaysScroll(page: Page): Promise<number> {
  return page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
}

/** The same questions to every page: headings, sideways scrolling and accessibility. */
export async function checkPage(page: Page, path: string) {
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(path);
    await settled(page);
    expect(await looseHeadings(page), `${path} at ${width} px`).toEqual([]);
    expect(await sidewaysScroll(page), `${path} at ${width} px`).toBe(0);
    if (width === 375 || width === 1440)
      expect(await accessibilityProblems(page), `${path} at ${width} px`).toEqual([]);
  }
}
