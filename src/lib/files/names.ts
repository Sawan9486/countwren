/** A file name that is safe to keep and show: no folders, control or direction-changing characters. */
export function displayName(name: string): string {
  const base = name.normalize("NFC").split(/[/\\]/).at(-1)!;
  const clean = base
    .replace(/[\p{Cc}\p{Cf}\p{Co}\p{Cs}]/gu, "")
    .replace(/\s+/g, " ")
    .trim();
  if (/^\.*$/.test(clean)) return "document";
  const letters = [...clean];
  // Keeps the ending, which tells people what kind of file it is.
  return letters.length <= 120
    ? clean
    : `${letters.slice(0, 107).join("")}…${letters.slice(-12).join("")}`;
}

/** Header value that saves the file under its own name, whatever letters are in it. */
export function attachment(name: string): string {
  const ascii = name.replace(/[^\w.() -]/g, "_");
  const encoded = encodeURIComponent(name).replace(
    /['()*]/g,
    (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
  );
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encoded}`;
}
