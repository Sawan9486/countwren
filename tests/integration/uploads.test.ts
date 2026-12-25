import { randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import sharp from "sharp";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { GET as purge } from "@/app/api/cron/purge-uploads/route";
import { PATCH as edit } from "@/app/api/documents/[id]/route";
import { GET as download } from "@/app/api/documents/[id]/file/route";
import { getDb } from "@/lib/db";
import { auditEvents, documents, sessions } from "@/lib/db/schema";
import { listInbox } from "@/lib/documents";
import { getEnv } from "@/lib/env";
import {
  APP,
  documentsOf,
  from,
  newVisitor,
  OWN_KEY,
  pdf,
  sampleFile,
  send,
  storedFiles,
  visit,
  type Visitor,
} from "./helpers";

let visitor: Visitor;
beforeEach(async () => {
  await getDb().delete(documents);
  visitor = await newVisitor();
});

const getFile = (who: Visitor | null, id: string, variant = "original") =>
  download(
    new Request(`${APP}/api/documents/${id}/file?variant=${variant}`, {
      headers: who ? { cookie: who.cookie } : {},
    }),
    { params: Promise.resolve({ id }) },
  );
const callPurge = (authorization?: string) =>
  purge(
    new Request(`${APP}/api/cron/purge-uploads`, {
      headers: { ...(authorization && { authorization }) },
    }),
  );

async function photo(options: { width?: number; height?: number } = {}) {
  const { width = 3000, height = 2000 } = options;
  const bytes = await sharp({ create: { width, height, channels: 3, background: "white" } })
    .jpeg()
    // Lying on its side, taken at a known place.
    .withExif({ IFD0: { Make: "Secretcam" }, IFD3: { GPSLatitude: "53/1 48/1 0/1" } })
    .withMetadata({ orientation: 6 })
    .toBuffer();
  return new File([new Uint8Array(bytes)], "photo.jpg");
}

describe("what is accepted", () => {
  test("a sample is linked to the bundled file and nothing is stored", async () => {
    const before = storedFiles().length;
    const { status, documents: list } = await send(visitor, [sampleFile("S01")]);
    expect(status).toBe(201);
    expect(list[0]).toMatchObject({ status: "uploaded", sampleId: "S01", ref: "D-0001" });
    const [row] = await documentsOf(visitor);
    expect(row).toMatchObject({
      storage: "bundled_sample",
      source: "sample",
      page_count: 2,
      blob_key: null,
      expires_at: null,
      status: "uploaded",
    });
    expect(storedFiles()).toHaveLength(before);
    const events = await getDb()
      .select()
      .from(auditEvents)
      .where(eq(auditEvents.document_id, row!.id));
    expect(events).toMatchObject([{ action: "upload", user_id: visitor.id }]);
  });

  test("another file without a key is refused, and nothing is stored", async () => {
    const before = storedFiles().length;
    const { status, documents: list } = await send(visitor, [await pdf(1)]);
    expect(status).toBe(200);
    expect(list[0]).toMatchObject({ status: "rejected_file", reason: "not_a_sample" });
    expect((list[0] as { message: string }).message).toContain("isn't one of the 19 samples");
    expect(await documentsOf(visitor)).toHaveLength(0);
    expect(storedFiles()).toHaveLength(before);
  });

  test("with a key it is stored for 24 hours under a random name", async () => {
    const file = await pdf(10, "my bill.pdf");
    const { documents: list } = await send(visitor, [file], OWN_KEY);
    expect(list[0]).toMatchObject({ status: "uploaded", filename: "my bill.pdf" });
    const [row] = await documentsOf(visitor);
    expect(row).toMatchObject({ storage: "blob", source: "upload", page_count: 10 });
    expect(row!.blob_key).toMatch(/^[0-9a-f]{64}$/);
    expect(storedFiles()).toContain(row!.blob_key);
    const hours = (row!.expires_at!.getTime() - Date.now()) / 3_600_000;
    expect(hours).toBeGreaterThan(23.9);
    expect(hours).toBeLessThanOrEqual(24);
  });

  test("a photo gets an upright, smaller copy without the camera's hidden data", async () => {
    await send(visitor, [await photo()], OWN_KEY);
    const [row] = await documentsOf(visitor);
    const response = await getFile(visitor, row!.id, "model-input");
    const copy = Buffer.from(await response.arrayBuffer());
    const meta = await sharp(copy).metadata();
    expect([meta.width, meta.height]).toEqual([1067, 1600]);
    expect(meta.exif).toBeUndefined();
    expect(copy.includes("Secretcam")).toBe(false);
  });

  test("the same file twice points at the first, also inside one batch", async () => {
    const file = await pdf(1);
    const { documents: list } = await send(visitor, [file, file], OWN_KEY);
    const again = await send(visitor, [file], OWN_KEY);
    for (const result of [list[1], again.documents[0]])
      expect(result).toMatchObject({
        status: "duplicate",
        duplicateOf: { id: (list[0] as { id: string }).id, ref: "D-0001" },
      });
    expect(await documentsOf(visitor)).toHaveLength(1);
  });

  test("the same file sent twice at the same moment is added once", async () => {
    const before = storedFiles().length;
    const file = await pdf(1);
    const results = await Promise.all([1, 2, 3].map(() => send(visitor, [file], OWN_KEY)));
    const statuses = results.map((result) => result.documents[0]!.status).toSorted();
    expect(statuses).toEqual(["duplicate", "duplicate", "uploaded"]);
    expect(storedFiles()).toHaveLength(before + 1);
  });
});

describe("what is refused", () => {
  const heic = Buffer.concat([
    Buffer.from([0, 0, 0, 24]),
    Buffer.from("ftypheic\0\0\0\0heicmif1"),
    randomBytes(64),
  ]);
  test.each([
    ["HEIC", heic, "a.heic", "HEIC photos aren't supported yet. Export as JPEG and try again."],
    [
      "HEIC named .jpg",
      heic,
      "a.jpg",
      "HEIC photos aren't supported yet. Export as JPEG and try again.",
    ],
    [
      "HTML named .pdf",
      "<!doctype html><script>alert(1)</script>",
      "a.pdf",
      "Only PDF, JPEG, PNG and WebP",
    ],
    [
      "SVG named .png",
      '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>',
      "a.png",
      "Only PDF",
    ],
    [
      "a program named .jpg",
      Buffer.concat([Buffer.from("MZ"), randomBytes(200)]),
      "a.jpg",
      "Only PDF",
    ],
    ["an empty file", "", "a.pdf", "This file is empty"],
    ["a broken PDF", `%PDF-1.7\n${"x".repeat(500)}`, "a.pdf", "damaged"],
    [
      "a broken JPEG",
      Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), randomBytes(300)]),
      "a.jpg",
      "damaged",
    ],
  ])("%s", async (_, body, name, message) => {
    const before = storedFiles().length;
    // The browser's claim about the type is a lie here on purpose.
    const file = new File([body as string], name, { type: "application/pdf" });
    const { documents: list } = await send(visitor, [file], OWN_KEY);
    expect(list[0]).toMatchObject({ status: "rejected_file" });
    expect((list[0] as { message: string }).message).toContain(message);
    expect(await documentsOf(visitor)).toHaveLength(0);
    expect(storedFiles()).toHaveLength(before);
  });

  test("a PDF of 11 pages", async () => {
    const { documents: list } = await send(visitor, [await pdf(11)], OWN_KEY);
    expect(list[0]).toMatchObject({
      reason: "too_many_pages",
      message: "This PDF has 11 pages. The demo reads up to 10.",
    });
  });

  test("a file over 4 MB is refused before anything looks inside", async () => {
    const big = new File([new Uint8Array(4 * 1024 * 1024 + 1)], "big.pdf");
    const { documents: list } = await send(visitor, [big], OWN_KEY);
    expect(list[0]).toMatchObject({ reason: "too_large" });
  });

  test("a small photo that unpacks into a huge one", async () => {
    const bomb = await sharp({
      create: { width: 9000, height: 9000, channels: 3, background: "white" },
    })
      .png({ compressionLevel: 9 })
      .toBuffer();
    expect(bomb.length).toBeLessThan(1024 * 1024);
    const { documents: list } = await send(
      visitor,
      [new File([new Uint8Array(bomb)], "bomb.png")],
      OWN_KEY,
    );
    expect(list[0]).toMatchObject({ reason: "broken" });
  });

  test("more than 20 files", async () => {
    const files = Array.from({ length: 21 }, (_, i) => new File(["x"], `${i}.pdf`));
    expect((await send(visitor, files)).status).toBe(413);
  });

  test("a visitor who isn't signed in", async () => {
    expect((await send(null, [sampleFile("S01")])).status).toBe(401);
  });

  test("when the storage is full, with the file cleaned up", async () => {
    const before = storedFiles().length;
    const env = getEnv();
    const cap = env.DEMO_STORAGE_CAP_MB;
    env.DEMO_STORAGE_CAP_MB = 0.0001;
    const { documents: list } = await send(visitor, [await pdf(1)], OWN_KEY);
    const sample = await send(visitor, [sampleFile("S02")], OWN_KEY);
    env.DEMO_STORAGE_CAP_MB = cap;
    expect(list[0]).toMatchObject({ reason: "storage_full" });
    expect(storedFiles()).toHaveLength(before);
    expect(sample.documents[0]).toMatchObject({ status: "uploaded" });
  });
});

describe("names", () => {
  test.each([
    ["../../etc/passwd.pdf", "passwd.pdf"],
    ["C:\\Users\\me\\bill.pdf", "bill.pdf"],
    ["bill\u202Efdp.exe\u0000.pdf", "billfdp.exe.pdf"],
    ['"><img src=x onerror=alert(1)>.pdf', '"><img src=x onerror=alert(1)>.pdf'],
    ["..", "document"],
  ])("%j is kept as %j and can't change the headers", async (name, kept) => {
    const file = new File([await (await pdf(1)).arrayBuffer()], name);
    // Sent straight to the function: the form encoding of a test would clean some of these.
    const { acceptUpload } = await import("@/lib/uploads");
    const result = await acceptUpload({
      user: { id: visitor.id, workspace_id: visitor.workspace, visit: null },
      batchId: crypto.randomUUID(),
      hasOwnKey: true,
      visitor: visitor.ip,
      file,
    });
    expect(result).toMatchObject({ status: "uploaded", filename: kept });
    const [row] = await documentsOf(visitor);
    const disposition = (await getFile(visitor, row!.id)).headers.get("content-disposition")!;
    expect(disposition).toMatch(
      /^attachment; filename="[\w.() -]+"; filename\*=UTF-8''[\w.%~!-]+$/,
    );
  });
});

describe("the file route", () => {
  test("serves the exact file with a fixed type and nothing a browser would run", async () => {
    const file = await pdf(1);
    await send(visitor, [file], OWN_KEY);
    const [row] = await documentsOf(visitor);
    const response = await getFile(visitor, row!.id);
    expect(response.status).toBe(200);
    expect(Buffer.from(await response.arrayBuffer())).toEqual(
      Buffer.from(await file.arrayBuffer()),
    );
    const header = (name: string) => response.headers.get(name);
    expect(header("content-type")).toBe("application/pdf");
    expect(header("x-content-type-options")).toBe("nosniff");
    expect(header("content-disposition")).toMatch(/^attachment/);
    expect(header("content-security-policy")).toContain("sandbox");
    expect(header("cache-control")).toBe("private, no-store");
  });

  test("a type that isn't on the list is never sent as itself", async () => {
    await send(visitor, [await pdf(1)], OWN_KEY);
    const [row] = await documentsOf(visitor);
    await getDb().update(documents).set({ mime: "text/html" }).where(eq(documents.id, row!.id));
    const response = await getFile(visitor, row!.id);
    expect(response.headers.get("content-type")).toBe("application/octet-stream");
  });

  test("another workspace and a stranger get nothing", async () => {
    const file = await pdf(1);
    await send(visitor, [file], OWN_KEY);
    const [row] = await documentsOf(visitor);
    const other = await newVisitor();
    for (const variant of ["original", "preview", "model-input"])
      expect((await getFile(other, row!.id, variant)).status).toBe(404);
    expect((await getFile(null, row!.id)).status).toBe(401);
    // The same file in another workspace is its own document, not a hint that somebody has it.
    const theirs = await send(other, [file], OWN_KEY);
    expect(theirs.documents[0]).toMatchObject({ status: "uploaded", ref: "D-0001" });
  });

  test("ids and variants that make no sense are just not found", async () => {
    expect((await getFile(visitor, "../../etc/passwd")).status).toBe(404);
    expect((await getFile(visitor, crypto.randomUUID(), "raw")).status).toBe(404);
  });

  test("serves a bundled sample", async () => {
    await send(visitor, [sampleFile("S06")]);
    const [row] = await documentsOf(visitor);
    const response = await getFile(visitor, row!.id);
    expect(response.headers.get("content-type")).toBe("image/jpeg");
    expect(Buffer.from(await response.arrayBuffer())).toEqual(
      Buffer.from(await sampleFile("S06").arrayBuffer()),
    );
  });
});

describe("deletion after 24 hours", () => {
  const age = async (hours: number) => {
    const { documents: list } = await send(visitor, [await photo({ width: 400 + hours })], OWN_KEY);
    const { id } = list[0] as { id: string };
    const uploaded_at = new Date(Date.now() - hours * 3_600_000);
    const expires_at = new Date(uploaded_at.getTime() + 24 * 3_600_000);
    await getDb().update(documents).set({ uploaded_at, expires_at }).where(eq(documents.id, id));
    return (await getDb().query.documents.findFirst({ where: eq(documents.id, id) }))!;
  };

  test("the purge deletes a 25-hour-old upload with its copy and keeps a 23-hour-old one", async () => {
    const [young, old] = [await age(23), await age(25)];
    await send(visitor, [sampleFile("S01")]);
    expect((await getFile(visitor, young.id)).status).toBe(200);

    const response = await callPurge(`Bearer ${process.env.CRON_SECRET}`);
    expect(response.status).toBe(204);
    const left = await documentsOf(visitor);
    expect(left.map((doc) => doc.id)).toContain(young.id);
    expect(left.map((doc) => doc.sample_id)).toContain("S01");
    expect(left).toHaveLength(2);
    const files = storedFiles();
    expect(files).not.toContain(old.blob_key);
    expect(files).not.toContain(old.model_input_blob_key);
    expect(files).toContain(young.blob_key);
  });

  test("no schedule needed: opening the old file, or adding another, deletes it too", async () => {
    const [young, first] = [await age(23), await age(25)];
    expect((await getFile(visitor, first.id)).status).toBe(410);
    expect((await documentsOf(visitor)).map((doc) => doc.id)).toEqual([young.id]);
    expect(storedFiles()).not.toContain(first.blob_key);

    const second = await age(26);
    const somebodyElse = await newVisitor();
    await send(somebodyElse, [sampleFile("S01")]);
    expect((await documentsOf(visitor)).map((doc) => doc.id)).toEqual([young.id]);
    expect(storedFiles()).not.toContain(second.blob_key);
  });

  test("only the schedule can call it", async () => {
    await age(25);
    for (const header of [undefined, "Bearer ", "Bearer wrong", `Basic ${process.env.CRON_SECRET}`])
      expect((await callPurge(header)).status).toBe(401);
    expect(await documentsOf(visitor)).toHaveLength(1);
  });

  test("an expired file that is sent again counts as new", async () => {
    const old = await age(25);
    const { documents: list } = await send(visitor, [await photo({ width: 425 })], OWN_KEY);
    expect(list[0]).toMatchObject({ status: "uploaded" });
    expect(storedFiles()).not.toContain(old.blob_key);
  });
});

test("a key sent by mistake is not stored, logged or repeated", async () => {
  const key = `visitor-key-${randomBytes(20).toString("hex")}`;
  const logs = (["log", "info", "warn", "error"] as const).map((name) =>
    vi.spyOn(console, name).mockImplementation(() => {}),
  );
  const { text } = await send(visitor, [await pdf(1)], {
    "X-Countwren-Byok": key,
    "X-Api-Key": key,
    Authorization: `Bearer ${key}`,
  });
  const flagged = await send(visitor, [await pdf(2)], { ...OWN_KEY, "X-Api-Key": key });
  const said = JSON.stringify(logs.flatMap((log) => log.mock.calls));
  logs.forEach((log) => log.mockRestore());
  expect(text + flagged.text + said).not.toContain(key);
  // Anything but the plain flag is not a yes.
  expect(text).toContain("not_a_sample");
  const rows = await getDb().query.documents.findMany();
  const events = await getDb().select().from(auditEvents);
  expect(JSON.stringify([rows, events])).not.toContain(key);
});

describe("two visitors of the open demo, who share its account", () => {
  test("neither can see, open, change or learn about the other's upload", async () => {
    const first = await newVisitor("demo");
    const second = { ...first, ...(await visit(first.email)) };
    const file = await pdf(1);
    const { documents: mine } = await send(first, [file], OWN_KEY);
    const { id } = mine[0] as { id: string };

    const status = async (who: Visitor) => (await getFile(who, id)).status;
    expect(await status(first)).toBe(200);
    expect(await status(second)).toBe(404);
    const change = await edit(
      new Request(`${APP}/api/documents/${id}`, {
        method: "PATCH",
        headers: from(second),
        body: "{}",
      }),
      { params: Promise.resolve({ id }) },
    );
    expect(change.status).toBe(404);

    const person = { id: first.id, workspace_id: first.workspace };
    const visits = await getDb().select().from(sessions).where(eq(sessions.user_id, first.id));
    const lists = await Promise.all(
      [...visits.map((row) => row.id), null].map((one) => listInbox({ ...person, visit: one })),
    );
    expect(lists.map((list) => list.length).toSorted()).toEqual([0, 0, 1]);

    // The same file from the second visitor is new to them, not "already uploaded".
    const { documents: theirs } = await send(second, [file], OWN_KEY);
    expect(theirs[0]).toMatchObject({ status: "uploaded" });
    expect((await send(second, [file], OWN_KEY)).documents[0]).toMatchObject({
      status: "duplicate",
    });
  });
});
