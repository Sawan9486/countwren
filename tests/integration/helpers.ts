import { randomInt, randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { PDFDocument } from "pdf-lib";
import { eq } from "drizzle-orm";
import { getAuth } from "@/lib/auth";
import { hashPassword } from "@/lib/auth/password";
import { getDb } from "@/lib/db";
import * as t from "@/lib/db/schema";
import { POST as upload } from "@/app/api/uploads/route";
import type { UploadResult } from "@/lib/uploads";
import checksums from "../../scripts/samples/checksums.json";

export const APP = "http://localhost:3201";
const PASSWORD = "a-password-for-tests";
let hash: string | undefined;

export interface Visitor {
  id: string;
  workspace: string;
  email: string;
  cookie: string;
  /** Limits are counted by address, so everybody gets their own. */
  ip: string;
}

const address = () => [203, 0, randomInt(256), randomInt(256)].join(".");
export const from = (visitor: Visitor | null): Record<string, string> =>
  visitor ? { cookie: visitor.cookie, "x-forwarded-for": visitor.ip } : {};

/** A person in a workspace of their own, signed in for real. */
export async function newVisitor(role: "bookkeeper" | "demo" = "bookkeeper"): Promise<Visitor> {
  const db = getDb();
  const [workspace] = await db.insert(t.workspaces).values({ name: "Test" }).returning();
  const email = `${randomUUID()}@example.com`;
  const [user] = await db
    .insert(t.users)
    .values({ workspace_id: workspace!.id, email, name: "Test", role })
    .returning();
  hash ??= await hashPassword(PASSWORD);
  await db.insert(t.accounts).values({
    user_id: user!.id,
    account_id: user!.id,
    provider_id: "credential",
    password: hash,
  });
  return { id: user!.id, workspace: workspace!.id, ...(await visit(email)) };
}

/** One more visit to the same account, as when two people open the demo. */
export async function visit(email: string): Promise<Pick<Visitor, "email" | "cookie" | "ip">> {
  const { headers } = await getAuth().api.signInEmail({
    body: { email, password: PASSWORD },
    returnHeaders: true,
  });
  const cookie = headers
    .getSetCookie()
    .map((line) => line.split(";")[0])
    .join("; ");
  return { email, cookie, ip: address() };
}

export async function send(
  visitor: Visitor | null,
  files: File[],
  headers: Record<string, string> = {},
): Promise<{ status: number; documents: UploadResult[]; text: string }> {
  const form = new FormData();
  for (const file of files) form.append("files", file);
  const response = await upload(
    new Request(`${APP}/api/uploads`, {
      method: "POST",
      body: form,
      headers: { ...from(visitor), ...headers },
    }),
    undefined,
  );
  const text = await response.text();
  const body = JSON.parse(text) as { documents?: UploadResult[] };
  return { status: response.status, documents: body.documents ?? [], text };
}

export const OWN_KEY = { "X-Countwren-Byok": "1" };

export const sampleFile = (id: keyof typeof checksums): File => {
  const { path } = checksums[id];
  return new File([readFileSync(path)], path.split("/").at(-1)!);
};

export async function pdf(pages: number, name = "bill.pdf"): Promise<File> {
  const doc = await PDFDocument.create();
  doc.setTitle(randomUUID());
  for (let i = 0; i < pages; i++) doc.addPage();
  return new File([new Uint8Array(await doc.save())], name, { type: "application/pdf" });
}

export const storedFiles = () => {
  try {
    return readdirSync(process.env.LOCAL_STORAGE_DIR!);
  } catch {
    return [];
  }
};

export const documentsOf = (visitor: Visitor) =>
  getDb().query.documents.findMany({ where: eq(t.documents.workspace_id, visitor.workspace) });
