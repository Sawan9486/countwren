import { and, eq, sql } from "drizzle-orm";
import { getDb, type Transaction } from "./db";
import { auditEvents, documents, workspaces } from "./db/schema";
import { getEnv } from "./env";
import { selectMode } from "./ai/mode";
import { sha256 } from "./files/hash";
import { modelInput } from "./files/image";
import { MAX_FILE_BYTES, MAX_FILE_SIZE, MAX_PDF_PAGES } from "./files/limits";
import { displayName } from "./files/names";
import { checkPdf } from "./files/pdf";
import { deleteStored } from "./files/purge";
import { sampleByHash } from "./files/samples";
import { sniff } from "./files/sniff";
import { getStorage, newKey } from "./files/storage";
import { formatShortDate } from "./format/dates";
import { allowUpload, LIMITS } from "./limits/rules";
import { visibleBeside, visibleTo, type Person } from "./people";

type Reason =
  | "empty"
  | "too_large"
  | "heic"
  | "unsupported"
  | "locked"
  | "broken"
  | "too_many_pages"
  | "not_a_sample"
  | "too_many_today"
  | "storage_full";

export type UploadResult =
  | {
      id: string;
      ref: string;
      filename: string;
      mime: string;
      status: "uploaded";
      sampleId?: string;
    }
  | {
      id: string;
      ref: string;
      filename: string;
      status: "duplicate";
      duplicateOf: { id: string; ref: string; uploadedAt: string };
      message: string;
    }
  | { filename: string; status: "rejected_file"; reason: Reason; message: string };

const MESSAGES: Record<Exclude<Reason, "too_many_pages">, string> = {
  empty: "This file is empty. Choose it again, or export it once more.",
  too_large: `This file is over ${MAX_FILE_SIZE}. Make it smaller and try again.`,
  heic: "HEIC photos aren't supported yet. Export as JPEG and try again.",
  unsupported: "Only PDF, JPEG, PNG and WebP files can be read.",
  locked: "This PDF is protected with a password. Save a copy without one and try again.",
  broken: "This file is damaged and can't be opened. Export it again and retry.",
  not_a_sample:
    "This file isn't one of the 19 samples. In demo mode Countwren reads only the samples. Add your own Anthropic key to read your own documents.",
  too_many_today: `You've added ${LIMITS.uploads} files today, the demo limit. Come back tomorrow.`,
  storage_full: "The demo's storage is full for today. Try a sample, or come back tomorrow.",
};

export interface Upload {
  user: Person;
  batchId: string;
  /** The visitor's tab holds a key of their own. Only this yes or no is ever sent to the server. */
  hasOwnKey: boolean;
  /** Hashed address, for the daily limit. */
  visitor: string;
  file: File;
}

/** Checks one file and adds it as a document. A refused file leaves nothing behind. */
export async function acceptUpload({
  user,
  batchId,
  hasOwnKey,
  visitor,
  file,
}: Upload): Promise<UploadResult> {
  const env = getEnv();
  const filename = displayName(file.name);
  const refuse = (reason: Reason, message = MESSAGES[reason as keyof typeof MESSAGES]) =>
    ({ filename, status: "rejected_file", reason, message }) as const;

  // Cheap checks first. Nothing opens the file until its size and type are known.
  if (file.size === 0) return refuse("empty");
  if (file.size > MAX_FILE_BYTES) return refuse("too_large");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const mime = await sniff(bytes);
  if (mime === "heic" || mime === "unsupported") return refuse(mime);

  const hash = sha256(bytes);
  const seen = await findByHash(user, hash);
  if (seen) return duplicate(filename, seen);

  const common = {
    workspace_id: user.workspace_id,
    batch_id: batchId,
    uploaded_by: user.id,
    filename,
    mime,
    size_bytes: bytes.length,
    sha256: hash,
  };
  const sample = sampleByHash(hash);
  if (sample) {
    const added = await insert({
      ...common,
      source: "sample",
      storage: "bundled_sample",
      sample_id: sample.id,
      page_count: sample.pages,
    });
    if ("id" in added) return { ...added, filename, mime, status: "uploaded", sampleId: sample.id };
    return "taken" in added ? duplicate(filename, added.taken) : refuse("storage_full");
  }

  const allowed = selectMode(env) === "live" || (hasOwnKey && env.NEXT_PUBLIC_ALLOW_BYOK);
  if (!allowed) return refuse("not_a_sample");
  if (!(await allowUpload(visitor))) return refuse("too_many_today");

  let pages = 1;
  let copy: Uint8Array | null = null;
  if (mime === "application/pdf") {
    const pdf = await checkPdf(bytes);
    if (!pdf.ok) return refuse(pdf.reason);
    if (pdf.pages > MAX_PDF_PAGES)
      return refuse(
        "too_many_pages",
        `This PDF has ${pdf.pages} pages. The demo reads up to ${MAX_PDF_PAGES}.`,
      );
    pages = pdf.pages;
  } else {
    copy = await modelInput(bytes);
    if (!copy) return refuse("broken");
  }

  const storage = getStorage();
  const blob_key = newKey();
  const model_input_blob_key = copy && newKey();
  const clean = async () => {
    await storage.delete(blob_key);
    if (model_input_blob_key) await storage.delete(model_input_blob_key);
  };
  try {
    await storage.put(blob_key, bytes);
    if (copy && model_input_blob_key) await storage.put(model_input_blob_key, copy);
    const added = await insert({
      ...common,
      source: "upload",
      storage: "blob",
      private_to: user.visit,
      page_count: pages,
      blob_key,
      model_input_blob_key,
    });
    if ("id" in added) return { ...added, filename, mime, status: "uploaded" };
    await clean();
    return "taken" in added ? duplicate(filename, added.taken) : refuse("storage_full");
  } catch (error) {
    await clean();
    throw error;
  }
}

type Seen = Pick<typeof documents.$inferSelect, "id" | "ref" | "uploaded_at">;

function duplicate(filename: string, seen: Seen): UploadResult {
  const uploadedAt = seen.uploaded_at.toISOString();
  return {
    id: seen.id,
    ref: seen.ref,
    filename,
    status: "duplicate",
    duplicateOf: { id: seen.id, ref: seen.ref, uploadedAt },
    message: `Already uploaded on ${formatShortDate(uploadedAt)} as ${seen.ref}.`,
  };
}

async function findByHash(user: Person, hash: string): Promise<Seen | undefined> {
  const found = await getDb().query.documents.findFirst({
    where: and(visibleTo(user), eq(documents.sha256, hash)),
  });
  if (!found) return undefined;
  if (found.storage === "blob" && found.expires_at && found.expires_at <= new Date()) {
    // Its time is up and the hourly clean-up hasn't come by yet.
    await deleteStored(getDb(), getStorage(), found);
    return undefined;
  }
  return found;
}

type NewDocument = Omit<typeof documents.$inferInsert, "ref">;

/** Adds the row and its history. The workspace row is locked, so refs and the size total are exact. */
async function insert(
  values: NewDocument,
): Promise<{ id: string; ref: string } | { taken: Seen } | { full: true }> {
  const env = getEnv();
  return getDb().transaction(async (tx) => {
    // One lock for every workspace, because the storage limit covers all of them.
    if (values.storage === "blob") await tx.execute(sql`select pg_advisory_xact_lock(40417)`);
    const [workspace] = await tx
      .select({ days: workspaces.retention_days })
      .from(workspaces)
      .where(eq(workspaces.id, values.workspace_id))
      .for("update");

    const taken = await tx.query.documents.findFirst({
      where: and(
        visibleBeside({ workspace_id: values.workspace_id, private_to: values.private_to ?? null }),
        eq(documents.sha256, values.sha256),
      ),
    });
    if (taken) return { taken };

    let expires_at: Date | null = null;
    if (values.storage === "blob") {
      if ((await storedBytes(tx)) + values.size_bytes > env.DEMO_STORAGE_CAP_MB * 1024 * 1024)
        return { full: true };
      const hours = env.PUBLIC_DEMO ? env.UPLOAD_TTL_HOURS : workspace!.days * 24;
      expires_at = new Date(Date.now() + hours * 3_600_000);
    }

    const [last] = await tx
      .select({ number: sql<number>`coalesce(max(substring(${documents.ref} from 3)::int), 0)` })
      .from(documents)
      .where(eq(documents.workspace_id, values.workspace_id));
    const ref = `D-${String(last!.number + 1).padStart(4, "0")}`;
    const [row] = await tx
      .insert(documents)
      .values({ ...values, ref, expires_at })
      .returning({ id: documents.id });
    await tx.insert(auditEvents).values({
      document_id: row!.id,
      user_id: values.uploaded_by,
      action: "upload",
      note: values.filename,
    });
    return { id: row!.id, ref };
  });
}

async function storedBytes(tx: Transaction): Promise<number> {
  const [sum] = await tx
    .select({ bytes: sql<string>`coalesce(sum(${documents.size_bytes}), 0)` })
    .from(documents)
    .where(eq(documents.storage, "blob"));
  return Number(sum!.bytes);
}
