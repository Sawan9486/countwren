import { relations, sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  char,
  check,
  customType,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  unique,
  uuid,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";
import type { Extraction } from "../ai/extraction-schema.ts";

const id = () => uuid().primaryKey().defaultRandom();
const at = () => timestamp({ withTimezone: true });
const createdAt = () => at().notNull().defaultNow();
const bytes = customType<{ data: Uint8Array; driverData: Buffer }>({
  dataType: () => "bytea",
  toDriver: (value) => Buffer.from(value),
});
const money = () => numeric({ precision: 14, scale: 2 });
const measure = () => numeric({ precision: 14, scale: 4 });
const rate = () => numeric({ precision: 6, scale: 3 });

export const userRole = pgEnum("user_role", ["owner", "bookkeeper", "demo"]);
export const documentStatus = pgEnum("document_status", [
  "uploaded",
  "extracting",
  "failed",
  "needs_review",
  "ready",
  "exported",
  "rejected",
]);
export const documentSource = pgEnum("document_source", ["upload", "sample", "seed"]);
export const documentStorage = pgEnum("document_storage", ["bundled_sample", "blob"]);
export const documentType = pgEnum("document_type", ["invoice", "receipt", "credit_note", "other"]);
export const rejectReason = pgEnum("reject_reason", [
  "duplicate",
  "not_an_invoice",
  "not_needed",
  "other",
]);
export const aiMode = pgEnum("ai_mode", ["fixture", "byok", "live"]);
export const extractionMode = pgEnum("extraction_mode", ["direct", "batch"]);
export const extractionOutcome = pgEnum("extraction_outcome", [
  "ok",
  "refusal",
  "max_tokens",
  "invalid",
  "error",
]);
export const usageSource = pgEnum("usage_source", ["api", "fixture_estimate", "browser_reported"]);
export const flagSeverity = pgEnum("flag_severity", ["error", "warning"]);
export const auditAction = pgEnum("audit_action", [
  "upload",
  "extract",
  "edit",
  "status",
  "export",
]);
export const exportFormat = pgEnum("export_format", ["csv_documents", "csv_lines", "xlsx"]);

export const workspaces = pgTable("workspaces", {
  id: id(),
  name: text().notNull(),
  timezone: text().notNull().default("Europe/London"),
  retention_days: integer().notNull().default(30),
  created_at: createdAt(),
});

/** Also the sign-in library's user table. Passwords live in `accounts`, hashed. */
export const users = pgTable("users", {
  id: id(),
  workspace_id: uuid()
    .notNull()
    .references(() => workspaces.id),
  email: text().notNull().unique(),
  email_verified: boolean().notNull().default(false),
  name: text().notNull(),
  image: text(),
  role: userRole().notNull().default("demo"),
  created_at: createdAt(),
  updated_at: createdAt(),
});

export const sessions = pgTable(
  "sessions",
  {
    id: id(),
    token: text().notNull().unique(),
    user_id: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expires_at: at().notNull(),
    ip_address: text(),
    user_agent: text(),
    created_at: createdAt(),
    updated_at: createdAt(),
  },
  (t) => [index().on(t.user_id)],
);

export const accounts = pgTable(
  "accounts",
  {
    id: id(),
    account_id: text().notNull(),
    provider_id: text().notNull(),
    user_id: uuid()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    access_token: text(),
    refresh_token: text(),
    id_token: text(),
    access_token_expires_at: at(),
    refresh_token_expires_at: at(),
    scope: text(),
    password: text(),
    created_at: createdAt(),
    updated_at: createdAt(),
  },
  (t) => [index().on(t.user_id), unique().on(t.provider_id, t.account_id)],
);

export const verifications = pgTable(
  "verifications",
  {
    id: id(),
    identifier: text().notNull(),
    value: text().notNull(),
    expires_at: at().notNull(),
    created_at: createdAt(),
    updated_at: createdAt(),
  },
  (t) => [index().on(t.identifier)],
);

export const clients = pgTable(
  "clients",
  {
    id: id(),
    workspace_id: uuid()
      .notNull()
      .references(() => workspaces.id),
    name: text().notNull(),
    country: char({ length: 2 }).notNull(),
    tax_id: text(),
    aliases: text()
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
  },
  (t) => [unique().on(t.workspace_id, t.name)],
);

/** One row per file, holding the current values, edits included. Null means not on the document. */
export const documents = pgTable(
  "documents",
  {
    id: id(),
    workspace_id: uuid()
      .notNull()
      .references(() => workspaces.id),
    client_id: uuid().references(() => clients.id, { onDelete: "set null" }),
    ref: text().notNull(),
    status: documentStatus().notNull().default("uploaded"),
    source: documentSource().notNull(),
    storage: documentStorage().notNull(),
    sample_id: text(),
    batch_id: uuid(),
    /** The visit an upload belongs to, in the open demo. Null: the whole workspace sees it. */
    private_to: uuid(),
    expires_at: at(),
    filename: text().notNull(),
    mime: text().notNull(),
    size_bytes: integer().notNull(),
    page_count: smallint().notNull().default(1),
    sha256: char({ length: 64 }).notNull(),
    blob_key: text(),
    model_input_blob_key: text(),
    current_extraction_id: uuid().references((): AnyPgColumn => extractions.id, {
      onDelete: "set null",
    }),
    document_type: documentType(),
    supplier_name: text(),
    supplier_name_norm: text(),
    supplier_address: text(),
    supplier_tax_id: text(),
    supplier_country: char({ length: 2 }),
    buyer_name: text(),
    buyer_tax_id: text(),
    invoice_number: text(),
    invoice_number_norm: text(),
    issue_date: date({ mode: "string" }),
    due_date: date({ mode: "string" }),
    date_as_printed: text(),
    currency: char({ length: 3 }),
    amounts_include_tax: boolean().notNull().default(false),
    subtotal: money(),
    discount_total: money(),
    shipping_total: money(),
    tax_total: money(),
    rounding_adjustment: money(),
    total: money(),
    amount_paid: money(),
    amount_due: money(),
    payment_terms: text(),
    error_count: smallint().notNull().default(0),
    warning_count: smallint().notNull().default(0),
    override_note: text(),
    reject_reason: rejectReason(),
    uploaded_by: uuid().references(() => users.id),
    approved_by: uuid().references(() => users.id),
    uploaded_at: createdAt(),
    extracted_at: at(),
    approved_at: at(),
    exported_at: at(),
  },
  (t) => [
    unique().on(t.workspace_id, t.ref),
    unique("documents_once_per_viewer")
      .on(t.workspace_id, t.sha256, t.private_to)
      .nullsNotDistinct(),
    index().on(t.workspace_id, t.supplier_name_norm, t.invoice_number_norm),
    index().on(t.workspace_id, t.status, t.uploaded_at.desc()),
    index().on(t.expires_at),
    // Bundled samples are served from the app itself; only real uploads have a stored file.
    check("documents_blob_has_key", sql`${t.storage} <> 'blob' or ${t.blob_key} is not null`),
    check(
      "documents_sample_has_id",
      sql`${t.storage} <> 'bundled_sample' or ${t.sample_id} is not null`,
    ),
  ],
);

export const lineItems = pgTable(
  "line_items",
  {
    id: id(),
    document_id: uuid()
      .notNull()
      .references(() => documents.id, { onDelete: "cascade" }),
    position: smallint().notNull(),
    description: text().notNull(),
    code: text(),
    quantity: measure(),
    unit_price: measure(),
    tax_rate: rate(),
    amount: money(),
  },
  (t) => [unique().on(t.document_id, t.position)],
);

export const taxLines = pgTable(
  "tax_lines",
  {
    id: id(),
    document_id: uuid()
      .notNull()
      .references(() => documents.id, { onDelete: "cascade" }),
    position: smallint().notNull(),
    label: text().notNull(),
    rate: rate(),
    taxable_amount: money(),
    amount: money(),
  },
  (t) => [unique().on(t.document_id, t.position)],
);

/** Every reading of a document, kept for the record. */
export const extractions = pgTable(
  "extractions",
  {
    id: id(),
    document_id: uuid()
      .notNull()
      .references(() => documents.id, { onDelete: "cascade" }),
    model: text().notNull(),
    ai_mode: aiMode().notNull(),
    fixture_id: text(),
    mode: extractionMode().notNull().default("direct"),
    outcome: extractionOutcome().notNull(),
    stop_reason: text(),
    output: jsonb().$type<unknown>(),
    confidence: jsonb().$type<Extraction["confidence"]>(),
    issues: jsonb().$type<Extraction["issues"]>(),
    input_tokens: integer().notNull().default(0),
    output_tokens: integer().notNull().default(0),
    cache_read_tokens: integer().notNull().default(0),
    cache_write_tokens: integer().notNull().default(0),
    usage_source: usageSource().notNull(),
    cost_usd: numeric({ precision: 10, scale: 5 }).notNull().default("0"),
    est_live_cost_usd: numeric({ precision: 10, scale: 5 }).notNull().default("0"),
    duration_ms: integer().notNull().default(0),
    error_message: text(),
    created_at: createdAt(),
  },
  (t) => [index().on(t.document_id)],
);

/** Replaced as a set every time the checks run. */
export const flags = pgTable(
  "flags",
  {
    id: id(),
    document_id: uuid()
      .notNull()
      .references(() => documents.id, { onDelete: "cascade" }),
    position: smallint().notNull(),
    code: text().notNull(),
    severity: flagSeverity().notNull(),
    fields: text().array().notNull(),
    expected: text(),
    found: text(),
    message: text().notNull(),
    related_document_id: uuid().references(() => documents.id, { onDelete: "set null" }),
  },
  (t) => [index().on(t.document_id)],
);

export const auditEvents = pgTable(
  "audit_events",
  {
    id: id(),
    document_id: uuid()
      .notNull()
      .references(() => documents.id, { onDelete: "cascade" }),
    user_id: uuid().references(() => users.id),
    action: auditAction().notNull(),
    field: text(),
    old_value: text(),
    new_value: text(),
    note: text(),
    created_at: createdAt(),
  },
  (t) => [index().on(t.document_id, t.created_at)],
);

export const exports_ = pgTable(
  "exports",
  {
    id: id(),
    workspace_id: uuid()
      .notNull()
      .references(() => workspaces.id),
    ref: text().notNull(),
    format: exportFormat().notNull(),
    document_count: integer().notNull(),
    filter: jsonb().$type<Record<string, unknown>>(),
    /** Set for visitors of the open demo, as on documents: their exports are theirs alone. */
    private_to: uuid(),
    created_by: uuid().references(() => users.id),
    created_at: createdAt(),
    expires_at: at().notNull(),
  },
  (t) => [unique().on(t.workspace_id, t.ref)],
);

export const exportDocuments = pgTable(
  "export_documents",
  {
    export_id: uuid()
      .notNull()
      .references(() => exports_.id, { onDelete: "cascade" }),
    document_id: uuid()
      .notNull()
      .references(() => documents.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.export_id, t.document_id] })],
);

/** Uploaded files, where the app has no disk of its own. Only the file route hands them out. */
export const storedFiles = pgTable("stored_files", {
  key: text().primaryKey(),
  bytes: bytes().notNull(),
  created_at: createdAt(),
});

export const usageDaily = pgTable(
  "usage_daily",
  {
    workspace_id: uuid()
      .notNull()
      .references(() => workspaces.id),
    day: date({ mode: "string" }).notNull(),
    ai_mode: aiMode().notNull(),
    documents: integer().notNull().default(0),
    extractions: integer().notNull().default(0),
    input_tokens: bigint({ mode: "number" }).notNull().default(0),
    output_tokens: bigint({ mode: "number" }).notNull().default(0),
    cache_read_tokens: bigint({ mode: "number" }).notNull().default(0),
    cache_write_tokens: bigint({ mode: "number" }).notNull().default(0),
    cost_usd: numeric({ precision: 10, scale: 4 }).notNull().default("0"),
    est_live_cost_usd: numeric({ precision: 10, scale: 4 }).notNull().default("0"),
    avg_duration_ms: integer().notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.workspace_id, t.day, t.ai_mode] })],
);

export const documentRelations = relations(documents, ({ many }) => ({
  lineItems: many(lineItems),
  taxLines: many(taxLines),
  flags: many(flags, { relationName: "document" }),
}));
export const lineItemRelations = relations(lineItems, ({ one }) => ({
  document: one(documents, { fields: [lineItems.document_id], references: [documents.id] }),
}));
export const taxLineRelations = relations(taxLines, ({ one }) => ({
  document: one(documents, { fields: [taxLines.document_id], references: [documents.id] }),
}));
export const flagRelations = relations(flags, ({ one }) => ({
  document: one(documents, {
    fields: [flags.document_id],
    references: [documents.id],
    relationName: "document",
  }),
}));
