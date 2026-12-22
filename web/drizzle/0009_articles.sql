CREATE TYPE "public"."article_status" AS ENUM('draft', 'published', 'withdrawn', 'removed');--> statement-breakpoint
CREATE TYPE "public"."author_trust" AS ENUM('new', 'trusted', 'blocked');--> statement-breakpoint
ALTER TYPE "public"."staff_permission" ADD VALUE 'articles_moderate';--> statement-breakpoint
ALTER TYPE "public"."staff_permission" ADD VALUE 'topics_manage';--> statement-breakpoint
CREATE TABLE "article_sections" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"version_id" uuid NOT NULL,
	"key" uuid DEFAULT gen_random_uuid() NOT NULL,
	"slug" varchar(120) NOT NULL,
	"title" varchar(140) NOT NULL,
	"position" integer NOT NULL,
	"body" text DEFAULT '' NOT NULL,
	"word_count" integer DEFAULT 0 NOT NULL,
	"revision" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "article_section_order" UNIQUE("version_id","position"),
	CONSTRAINT "article_section_slug" UNIQUE("version_id","slug"),
	CONSTRAINT "article_section_key" UNIQUE("version_id","key"),
	CONSTRAINT "article_section_positive_position" CHECK ("article_sections"."position" > 0)
);
--> statement-breakpoint
CREATE TABLE "article_versions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"article_id" uuid NOT NULL,
	"number" integer NOT NULL,
	"topic_id" uuid NOT NULL,
	"title" varchar(140) NOT NULL,
	"summary" varchar(320) DEFAULT '' NOT NULL,
	"state" "version_state" DEFAULT 'draft' NOT NULL,
	"submitted_at" timestamp with time zone,
	"reviewed_at" timestamp with time zone,
	"reviewed_by" uuid,
	"feedback" varchar(2000) DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "article_version_number" UNIQUE("article_id","number"),
	CONSTRAINT "article_version_identity" UNIQUE("id","article_id"),
	CONSTRAINT "article_version_positive_number" CHECK ("article_versions"."number" > 0),
	CONSTRAINT "article_version_submission" CHECK (("article_versions"."state" = 'in_review') <= ("article_versions"."submitted_at" is not null))
);
--> statement-breakpoint
CREATE TABLE "articles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"author_id" uuid NOT NULL,
	"slug" varchar(120) NOT NULL,
	"status" "article_status" DEFAULT 'draft' NOT NULL,
	"published_version_id" uuid,
	"first_published_at" timestamp with time zone,
	"last_published_at" timestamp with time zone,
	"removal_reason" varchar(1000),
	"removed_from" "article_status",
	CONSTRAINT "articles_slug_unique" UNIQUE("slug"),
	CONSTRAINT "articles_published_version" CHECK (("articles"."status" = 'draft') = ("articles"."published_version_id" is null)),
	CONSTRAINT "articles_publication_dates" CHECK (num_nulls("articles"."published_version_id", "articles"."first_published_at", "articles"."last_published_at") in (0, 3)),
	CONSTRAINT "articles_removal" CHECK (num_nonnulls("articles"."removal_reason", "articles"."removed_from") = case when "articles"."status" = 'removed' then 2 else 0 end)
);
--> statement-breakpoint
CREATE TABLE "author_profiles" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"handle" varchar(30) NOT NULL,
	"public_name" varchar(80) NOT NULL,
	"bio" varchar(500) DEFAULT '' NOT NULL,
	"website" varchar(200),
	"trust" "author_trust" DEFAULT 'new' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "author_profiles_handle_unique" UNIQUE("handle"),
	CONSTRAINT "author_handle_format" CHECK ("author_profiles"."handle" ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length("author_profiles"."handle") >= 3)
);
--> statement-breakpoint
CREATE TABLE "topics" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" varchar(80) NOT NULL,
	"name" varchar(80) NOT NULL,
	"position" integer NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	CONSTRAINT "topics_slug_unique" UNIQUE("slug"),
	CONSTRAINT "topics_name_unique" UNIQUE("name")
);
--> statement-breakpoint
ALTER TABLE "article_sections" ADD CONSTRAINT "article_sections_version_id_article_versions_id_fk" FOREIGN KEY ("version_id") REFERENCES "public"."article_versions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "article_versions" ADD CONSTRAINT "article_versions_article_id_articles_id_fk" FOREIGN KEY ("article_id") REFERENCES "public"."articles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "article_versions" ADD CONSTRAINT "article_versions_topic_id_topics_id_fk" FOREIGN KEY ("topic_id") REFERENCES "public"."topics"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "article_versions" ADD CONSTRAINT "article_versions_reviewed_by_users_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "articles" ADD CONSTRAINT "articles_author_id_author_profiles_user_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."author_profiles"("user_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "articles" ADD CONSTRAINT "articles_published_version_fk" FOREIGN KEY ("published_version_id","id") REFERENCES "public"."article_versions"("id","article_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "author_profiles" ADD CONSTRAINT "author_profiles_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "one_working_article_version" ON "article_versions" USING btree ("article_id") WHERE "article_versions"."state" <> 'published';--> statement-breakpoint
CREATE INDEX "article_versions_review_idx" ON "article_versions" USING btree ("submitted_at") WHERE "article_versions"."state" = 'in_review';--> statement-breakpoint
CREATE INDEX "article_versions_topic_idx" ON "article_versions" USING btree ("topic_id");--> statement-breakpoint
CREATE INDEX "articles_recent_idx" ON "articles" USING btree ("first_published_at","id") WHERE "articles"."status" = 'published';--> statement-breakpoint
CREATE INDEX "articles_author_idx" ON "articles" USING btree ("author_id");--> statement-breakpoint
INSERT INTO "topics" ("position", "slug", "name") VALUES
	(1, 'system-design', 'System design'),
	(2, 'web-development', 'Web development'),
	(3, 'databases', 'Databases'),
	(4, 'infrastructure', 'Infrastructure'),
	(5, 'security', 'Security'),
	(6, 'ai-and-machine-learning', 'AI and machine learning'),
	(7, 'programming-languages', 'Programming languages'),
	(8, 'design', 'Design'),
	(9, 'research', 'Research');
