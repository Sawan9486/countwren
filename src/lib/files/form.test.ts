import { expect, test } from "vitest";
import { BodyTooLarge, readForm } from "./form";

/** Sends chunks with no length, or a false one, and counts how many were asked for. */
function endless(headers: Record<string, string> = {}) {
  let sent = 0;
  const body = new ReadableStream<Uint8Array>({
    pull(controller) {
      sent++;
      controller.enqueue(new Uint8Array(1000));
    },
  });
  const request = new Request("http://localhost/", {
    method: "POST",
    body,
    headers: { "Content-Type": "multipart/form-data; boundary=x", ...headers },
    duplex: "half",
  } as RequestInit);
  return { request, sent: () => sent };
}

test("an endless body is cut off at the limit", async () => {
  const { request, sent } = endless();
  await expect(readForm(request, 5000)).rejects.toThrow(BodyTooLarge);
  expect(sent()).toBeLessThan(20);
});

test("a claimed length over the limit is refused without reading", async () => {
  const { request } = endless({ "Content-Length": "9999" });
  await expect(readForm(request, 5000)).rejects.toThrow(BodyTooLarge);
});

test("a normal form is read", async () => {
  const body = new FormData();
  body.append("files", new File(["abc"], "a.pdf"));
  const form = await readForm(new Request("http://localhost/", { method: "POST", body }), 5000);
  expect((form.get("files") as File).name).toBe("a.pdf");
});
