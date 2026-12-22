CREATE TYPE "public"."report_reason" AS ENUM('spam', 'copied', 'wrong', 'harmful', 'private', 'other');--> statement-breakpoint
CREATE TYPE "public"."report_status" AS ENUM('open', 'dismissed', 'upheld');--> statement-breakpoint
CREATE TABLE "article_reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"article_id" uuid NOT NULL,
	"reporter_id" uuid NOT NULL,
	"reason" "report_reason" NOT NULL,
	"note" varchar(1000) DEFAULT '' NOT NULL,
	"status" "report_status" DEFAULT 'open' NOT NULL,
	"decided_at" timestamp with time zone,
	"decided_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "article_report_decision" CHECK (num_nulls("article_reports"."decided_at", "article_reports"."decided_by") = case when "article_reports"."status" = 'open' then 2 else 0 end)
);
--> statement-breakpoint
ALTER TABLE "article_versions" ADD COLUMN "returned_copy" jsonb;--> statement-breakpoint
ALTER TABLE "article_reports" ADD CONSTRAINT "article_reports_article_id_articles_id_fk" FOREIGN KEY ("article_id") REFERENCES "public"."articles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "article_reports" ADD CONSTRAINT "article_reports_reporter_id_users_id_fk" FOREIGN KEY ("reporter_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "article_reports" ADD CONSTRAINT "article_reports_decided_by_users_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "one_open_report" ON "article_reports" USING btree ("article_id","reporter_id") WHERE "article_reports"."status" = 'open';--> statement-breakpoint
CREATE INDEX "article_reports_open_idx" ON "article_reports" USING btree ("created_at") WHERE "article_reports"."status" = 'open';--> statement-breakpoint
CREATE INDEX "article_reports_article_idx" ON "article_reports" USING btree ("article_id");