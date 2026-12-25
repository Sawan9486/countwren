DROP TABLE "outbox_emails" CASCADE;--> statement-breakpoint
ALTER TABLE "audit_events" ALTER COLUMN "action" SET DATA TYPE text;--> statement-breakpoint
DROP TYPE "public"."audit_action";--> statement-breakpoint
CREATE TYPE "public"."audit_action" AS ENUM('upload', 'extract', 'edit', 'status', 'export');--> statement-breakpoint
ALTER TABLE "audit_events" ALTER COLUMN "action" SET DATA TYPE "public"."audit_action" USING "action"::"public"."audit_action";--> statement-breakpoint
ALTER TABLE "clients" DROP COLUMN "sheets_spreadsheet_id";--> statement-breakpoint
ALTER TABLE "extractions" DROP COLUMN "effort";--> statement-breakpoint
ALTER TABLE "usage_daily" DROP COLUMN "rereads";--> statement-breakpoint
DROP TYPE "public"."effort";--> statement-breakpoint
DROP TYPE "public"."email_delivery";--> statement-breakpoint
DROP TYPE "public"."email_kind";