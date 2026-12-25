DROP INDEX "documents_workspace_id_sha256_index";--> statement-breakpoint
ALTER TABLE "documents" ADD COLUMN "private_to" uuid;--> statement-breakpoint
ALTER TABLE "documents" ADD CONSTRAINT "documents_once_per_viewer" UNIQUE NULLS NOT DISTINCT("workspace_id","sha256","private_to");