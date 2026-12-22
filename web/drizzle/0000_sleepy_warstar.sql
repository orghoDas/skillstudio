CREATE TYPE "public"."course_artwork" AS ENUM('terminal', 'design', 'data', 'cloud');--> statement-breakpoint
CREATE TYPE "public"."course_level" AS ENUM('beginner', 'intermediate', 'advanced');--> statement-breakpoint
CREATE TYPE "public"."course_status" AS ENUM('draft', 'published', 'archived');--> statement-breakpoint
CREATE TABLE "categories" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" varchar(80) NOT NULL,
	"name" varchar(80) NOT NULL,
	CONSTRAINT "categories_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "course_modules" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"course_id" uuid NOT NULL,
	"title" varchar(140) NOT NULL,
	"position" integer NOT NULL,
	CONSTRAINT "course_module_order" UNIQUE("course_id","position"),
	CONSTRAINT "course_module_positive_position" CHECK ("course_modules"."position" > 0)
);
--> statement-breakpoint
CREATE TABLE "courses" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"category_id" uuid NOT NULL,
	"slug" varchar(120) NOT NULL,
	"title" varchar(140) NOT NULL,
	"summary" varchar(320) NOT NULL,
	"description" text NOT NULL,
	"level" "course_level" NOT NULL,
	"artwork" "course_artwork" NOT NULL,
	"status" "course_status" DEFAULT 'draft' NOT NULL,
	"price_cents" integer DEFAULT 0 NOT NULL,
	"duration_minutes" integer NOT NULL,
	"published_at" timestamp with time zone,
	CONSTRAINT "courses_slug_unique" UNIQUE("slug"),
	CONSTRAINT "courses_nonnegative_price" CHECK ("courses"."price_cents" >= 0),
	CONSTRAINT "courses_positive_duration" CHECK ("courses"."duration_minutes" > 0),
	CONSTRAINT "courses_require_publication_date" CHECK ("courses"."status" <> 'published' or "courses"."published_at" is not null)
);
--> statement-breakpoint
CREATE TABLE "lessons" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"module_id" uuid NOT NULL,
	"title" varchar(140) NOT NULL,
	"position" integer NOT NULL,
	"duration_minutes" integer NOT NULL,
	"body" text DEFAULT '' NOT NULL,
	CONSTRAINT "lesson_order" UNIQUE("module_id","position"),
	CONSTRAINT "lesson_positive_position" CHECK ("lessons"."position" > 0),
	CONSTRAINT "lesson_positive_duration" CHECK ("lessons"."duration_minutes" > 0)
);
--> statement-breakpoint
ALTER TABLE "course_modules" ADD CONSTRAINT "course_modules_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "courses" ADD CONSTRAINT "courses_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lessons" ADD CONSTRAINT "lessons_module_id_course_modules_id_fk" FOREIGN KEY ("module_id") REFERENCES "public"."course_modules"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "courses_catalog_idx" ON "courses" USING btree ("published_at","slug") WHERE "courses"."status" = 'published';--> statement-breakpoint
CREATE INDEX "courses_category_idx" ON "courses" USING btree ("category_id");