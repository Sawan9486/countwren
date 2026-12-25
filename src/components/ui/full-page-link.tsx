import type { AnchorHTMLAttributes } from "react";

/**
 * For links from a public page into the app. The app's pages get a content policy of their own,
 * which only a full page load brings, so these must not go through the router.
 */
export const FullPageLink = (props: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => (
  <a {...props} />
);
