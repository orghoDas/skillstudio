ALTER TABLE "course_modules" DROP CONSTRAINT "course_module_order";--> statement-breakpoint
ALTER TABLE "courses" DROP CONSTRAINT "courses_positive_duration";--> statement-breakpoint
ALTER TABLE "course_modules" DROP CONSTRAINT "course_modules_course_id_courses_id_fk";
--> statement-breakpoint
ALTER TABLE "course_modules" ALTER COLUMN "version_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "course_modules" DROP COLUMN "course_id";--> statement-breakpoint
ALTER TABLE "courses" DROP COLUMN "title";--> statement-breakpoint
ALTER TABLE "courses" DROP COLUMN "summary";--> statement-breakpoint
ALTER TABLE "courses" DROP COLUMN "description";--> statement-breakpoint
ALTER TABLE "courses" DROP COLUMN "level";--> statement-breakpoint
ALTER TABLE "courses" DROP COLUMN "artwork";--> statement-breakpoint
ALTER TABLE "courses" DROP COLUMN "duration_minutes";--> statement-breakpoint
ALTER TABLE "courses" ADD CONSTRAINT "courses_require_published_version" CHECK ("courses"."status" <> 'published' or "courses"."published_version_id" is not null);