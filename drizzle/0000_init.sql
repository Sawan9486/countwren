CREATE TYPE "public"."ai_mode" AS ENUM('fixture', 'byok', 'live');--> statement-breakpoint
CREATE TYPE "public"."audit_action" AS ENUM('upload', 'extract', 'edit', 'status', 'export', 'sheets');--> statement-breakpoint
CREATE TYPE "public"."document_source" AS ENUM('upload', 'sample', 'seed');--> statement-breakpoint
CREATE TYPE "public"."document_status" AS ENUM('uploaded', 'extracting', 'failed', 'needs_review', 'ready', 'exported', 'rejected');--> statement-breakpoint
CREATE TYPE "public"."document_storage" AS ENUM('bundled_sample', 'blob');--> statement-breakpoint
CREATE TYPE "public"."document_type" AS ENUM('invoice', 'receipt', 'credit_note', 'other');--> statement-breakpoint
CREATE TYPE "public"."effort" AS ENUM('medium', 'high');--> statement-breakpoint
CREATE TYPE "public"."email_delivery" AS ENUM('outbox_only', 'copy_sent', 'copy_failed');--> statement-breakpoint
CREATE TYPE "public"."email_kind" AS ENUM('batch_read', 'export_ready');--> statement-breakpoint
CREATE TYPE "public"."export_format" AS ENUM('csv_documents', 'csv_lines', 'xlsx');--> statement-breakpoint
CREATE TYPE "public"."extraction_mode" AS ENUM('direct', 'batch');--> statement-breakpoint
CREATE TYPE "public"."extraction_outcome" AS ENUM('ok', 'refusal', 'max_tokens', 'invalid', 'error');--> statement-breakpoint
CREATE TYPE "public"."flag_severity" AS ENUM('error', 'warning');--> statement-breakpoint
CREATE TYPE "public"."reject_reason" AS ENUM('duplicate', 'not_an_invoice', 'not_needed', 'other');--> statement-breakpoint
CREATE TYPE "public"."usage_source" AS ENUM('api', 'fixture_estimate', 'browser_reported');--> statement-breakpoint
CREATE TYPE "public"."user_role" AS ENUM('owner', 'bookkeeper', 'demo');--> statement-breakpoint
CREATE TABLE "accounts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_id" text NOT NULL,
	"provider_id" text NOT NULL,
	"user_id" uuid NOT NULL,
	"access_token" text,
	"refresh_token" text,
	"id_token" text,
	"access_token_expires_at" timestamp with time zone,
	"refresh_token_expires_at" timestamp with time zone,
	"scope" text,
	"password" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "accounts_provider_id_account_id_unique" UNIQUE("provider_id","account_id")
);
--> statement-breakpoint
CREATE TABLE "audit_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"document_id" uuid NOT NULL,
	"user_id" uuid,
	"action" "audit_action" NOT NULL,
	"field" text,
	"old_value" text,
	"new_value" text,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "clients" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"name" text NOT NULL,
	"country" char(2) NOT NULL,
	"tax_id" text,
	"aliases" text[] DEFAULT '{}'::text[] NOT NULL,
	"sheets_spreadsheet_id" text,
	CONSTRAINT "clients_workspace_id_name_unique" UNIQUE("workspace_id","name")
);
--> statement-breakpoint
CREATE TABLE "documents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"client_id" uuid,
	"ref" text NOT NULL,
	"status" "document_status" DEFAULT 'uploaded' NOT NULL,
	"source" "document_source" NOT NULL,
	"storage" "document_storage" NOT NULL,
	"sample_id" text,
	"batch_id" uuid,
	"expires_at" timestamp with time zone,
	"filename" text NOT NULL,
	"mime" text NOT NULL,
	"size_bytes" integer NOT NULL,
	"page_count" smallint DEFAULT 1 NOT NULL,
	"sha256" char(64) NOT NULL,
	"blob_key" text,
	"model_input_blob_key" text,
	"current_extraction_id" uuid,
	"document_type" "document_type",
	"supplier_name" text,
	"supplier_name_norm" text,
	"supplier_address" text,
	"supplier_tax_id" text,
	"supplier_country" char(2),
	"buyer_name" text,
	"buyer_tax_id" text,
	"invoice_number" text,
	"invoice_number_norm" text,
	"issue_date" date,
	"due_date" date,
	"date_as_printed" text,
	"currency" char(3),
	"amounts_include_tax" boolean DEFAULT false NOT NULL,
	"subtotal" numeric(14, 2),
	"discount_total" numeric(14, 2),
	"shipping_total" numeric(14, 2),
	"tax_total" numeric(14, 2),
	"rounding_adjustment" numeric(14, 2),
	"total" numeric(14, 2),
	"amount_paid" numeric(14, 2),
	"amount_due" numeric(14, 2),
	"payment_terms" text,
	"error_count" smallint DEFAULT 0 NOT NULL,
	"warning_count" smallint DEFAULT 0 NOT NULL,
	"override_note" text,
	"reject_reason" "reject_reason",
	"uploaded_by" uuid,
	"approved_by" uuid,
	"uploaded_at" timestamp with time zone DEFAULT now() NOT NULL,
	"extracted_at" timestamp with time zone,
	"approved_at" timestamp with time zone,
	"exported_at" timestamp with time zone,
	CONSTRAINT "documents_workspace_id_ref_unique" UNIQUE("workspace_id","ref"),
	CONSTRAINT "documents_blob_has_key" CHECK ("documents"."storage" <> 'blob' or "documents"."blob_key" is not null),
	CONSTRAINT "documents_sample_has_id" CHECK ("documents"."storage" <> 'bundled_sample' or "documents"."sample_id" is not null)
);
--> statement-breakpoint
CREATE TABLE "export_documents" (
	"export_id" uuid NOT NULL,
	"document_id" uuid NOT NULL,
	CONSTRAINT "export_documents_export_id_document_id_pk" PRIMARY KEY("export_id","document_id")
);
--> statement-breakpoint
CREATE TABLE "exports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"ref" text NOT NULL,
	"format" "export_format" NOT NULL,
	"document_count" integer NOT NULL,
	"filter" jsonb,
	"blob_key" text,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	CONSTRAINT "exports_workspace_id_ref_unique" UNIQUE("workspace_id","ref")
);
--> statement-breakpoint
CREATE TABLE "extractions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"document_id" uuid NOT NULL,
	"model" text NOT NULL,
	"effort" "effort" DEFAULT 'medium' NOT NULL,
	"ai_mode" "ai_mode" NOT NULL,
	"fixture_id" text,
	"mode" "extraction_mode" DEFAULT 'direct' NOT NULL,
	"outcome" "extraction_outcome" NOT NULL,
	"stop_reason" text,
	"output" jsonb,
	"confidence" jsonb,
	"issues" jsonb,
	"input_tokens" integer DEFAULT 0 NOT NULL,
	"output_tokens" integer DEFAULT 0 NOT NULL,
	"cache_read_tokens" integer DEFAULT 0 NOT NULL,
	"cache_write_tokens" integer DEFAULT 0 NOT NULL,
	"usage_source" "usage_source" NOT NULL,
	"cost_usd" numeric(10, 5) DEFAULT '0' NOT NULL,
	"est_live_cost_usd" numeric(10, 5) DEFAULT '0' NOT NULL,
	"duration_ms" integer DEFAULT 0 NOT NULL,
	"error_message" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "flags" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"document_id" uuid NOT NULL,
	"position" smallint NOT NULL,
	"code" text NOT NULL,
	"severity" "flag_severity" NOT NULL,
	"fields" text[] NOT NULL,
	"expected" text,
	"found" text,
	"message" text NOT NULL,
	"related_document_id" uuid
);
--> statement-breakpoint
CREATE TABLE "line_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"document_id" uuid NOT NULL,
	"position" smallint NOT NULL,
	"description" text NOT NULL,
	"code" text,
	"quantity" numeric(14, 4),
	"unit_price" numeric(14, 4),
	"tax_rate" numeric(6, 3),
	"amount" numeric(14, 2),
	CONSTRAINT "line_items_document_id_position_unique" UNIQUE("document_id","position")
);
--> statement-breakpoint
CREATE TABLE "outbox_emails" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"kind" "email_kind" NOT NULL,
	"to_address" text NOT NULL,
	"from_address" text NOT NULL,
	"subject" text NOT NULL,
	"text_body" text NOT NULL,
	"html_body" text NOT NULL,
	"batch_id" uuid,
	"export_id" uuid,
	"delivery" "email_delivery" DEFAULT 'outbox_only' NOT NULL,
	"resend_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"token" text NOT NULL,
	"user_id" uuid NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"ip_address" text,
	"user_agent" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sessions_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "tax_lines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"document_id" uuid NOT NULL,
	"position" smallint NOT NULL,
	"label" text NOT NULL,
	"rate" numeric(6, 3),
	"taxable_amount" numeric(14, 2),
	"amount" numeric(14, 2),
	CONSTRAINT "tax_lines_document_id_position_unique" UNIQUE("document_id","position")
);
--> statement-breakpoint
CREATE TABLE "usage_daily" (
	"workspace_id" uuid NOT NULL,
	"day" date NOT NULL,
	"ai_mode" "ai_mode" NOT NULL,
	"documents" integer DEFAULT 0 NOT NULL,
	"extractions" integer DEFAULT 0 NOT NULL,
	"rereads" integer DEFAULT 0 NOT NULL,
	"input_tokens" bigint DEFAULT 0 NOT NULL,
	"output_tokens" bigint DEFAULT 0 NOT NULL,
	"cache_read_tokens" bigint DEFAULT 0 NOT NULL,
	"cache_write_tokens" bigint DEFAULT 0 NOT NULL,
	"cost_usd" numeric(10, 4) DEFAULT '0' NOT NULL,
	"est_live_cost_usd" numeric(10, 4) DEFAULT '0' NOT NULL,
	"avg_duration_ms" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "usage_daily_workspace_id_day_ai_mode_pk" PRIMARY KEY("workspace_id","day","ai_mode")
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"email" text NOT NULL,
	"email_verified" boolean DEFAULT false NOT NULL,
	"name" text NOT NULL,
	"image" text,
	"role" "user_role" DEFAULT 'demo' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "verifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"identifier" text NOT NULL,
	"value" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "workspaces" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"timezone" text DEFAULT 'Europe/London' NOT NULL,
	"retention_days" integer DEFAULT 30 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "accounts" ADD CONSTRAINT "accounts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_events" ADD CONSTRAINT "audit_events_document_id_documents_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."documents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_events" ADD CONSTRAINT "audit_events_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "clients" ADD CONSTRAINT "clients_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documents" ADD CONSTRAINT "documents_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documents" ADD CONSTRAINT "documents_client_id_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."clients"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documents" ADD CONSTRAINT "documents_current_extraction_id_extractions_id_fk" FOREIGN KEY ("current_extraction_id") REFERENCES "public"."extractions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documents" ADD CONSTRAINT "documents_uploaded_by_users_id_fk" FOREIGN KEY ("uploaded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documents" ADD CONSTRAINT "documents_approved_by_users_id_fk" FOREIGN KEY ("approved_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "export_documents" ADD CONSTRAINT "export_documents_export_id_exports_id_fk" FOREIGN KEY ("export_id") REFERENCES "public"."exports"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "export_documents" ADD CONSTRAINT "export_documents_document_id_documents_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."documents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exports" ADD CONSTRAINT "exports_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exports" ADD CONSTRAINT "exports_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "extractions" ADD CONSTRAINT "extractions_document_id_documents_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."documents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "flags" ADD CONSTRAINT "flags_document_id_documents_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."documents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "flags" ADD CONSTRAINT "flags_related_document_id_documents_id_fk" FOREIGN KEY ("related_document_id") REFERENCES "public"."documents"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "line_items" ADD CONSTRAINT "line_items_document_id_documents_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."documents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "outbox_emails" ADD CONSTRAINT "outbox_emails_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "outbox_emails" ADD CONSTRAINT "outbox_emails_export_id_exports_id_fk" FOREIGN KEY ("export_id") REFERENCES "public"."exports"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tax_lines" ADD CONSTRAINT "tax_lines_document_id_documents_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."documents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "usage_daily" ADD CONSTRAINT "usage_daily_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "accounts_user_id_index" ON "accounts" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "audit_events_document_id_created_at_index" ON "audit_events" USING btree ("document_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "documents_workspace_id_sha256_index" ON "documents" USING btree ("workspace_id","sha256");--> statement-breakpoint
CREATE INDEX "documents_workspace_id_supplier_name_norm_invoice_number_norm_index" ON "documents" USING btree ("workspace_id","supplier_name_norm","invoice_number_norm");--> statement-breakpoint
CREATE INDEX "documents_workspace_id_status_uploaded_at_index" ON "documents" USING btree ("workspace_id","status","uploaded_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "documents_expires_at_index" ON "documents" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "extractions_document_id_index" ON "extractions" USING btree ("document_id");--> statement-breakpoint
CREATE INDEX "flags_document_id_index" ON "flags" USING btree ("document_id");--> statement-breakpoint
CREATE INDEX "outbox_emails_workspace_id_created_at_index" ON "outbox_emails" USING btree ("workspace_id","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "sessions_user_id_index" ON "sessions" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "verifications_identifier_index" ON "verifications" USING btree ("identifier");