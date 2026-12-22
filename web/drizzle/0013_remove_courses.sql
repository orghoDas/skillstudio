ALTER TABLE "assessment_attempts" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "assessment_questions" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "assessments" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "attempt_allowances" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "categories" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "certificates" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "course_modules" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "course_versions" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "courses" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "enrollments" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "lesson_bookmarks" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "lesson_completions" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "lesson_notes" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "lessons" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "wishlist_items" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
DROP TABLE "assessment_attempts" CASCADE;--> statement-breakpoint
DROP TABLE "assessment_questions" CASCADE;--> statement-breakpoint
DROP TABLE "assessments" CASCADE;--> statement-breakpoint
DROP TABLE "attempt_allowances" CASCADE;--> statement-breakpoint
DROP TABLE "categories" CASCADE;--> statement-breakpoint
DROP TABLE "certificates" CASCADE;--> statement-breakpoint
DROP TABLE "course_modules" CASCADE;--> statement-breakpoint
DROP TABLE "course_versions" CASCADE;--> statement-breakpoint
DROP TABLE "courses" CASCADE;--> statement-breakpoint
DROP TABLE "enrollments" CASCADE;--> statement-breakpoint
DROP TABLE "lesson_bookmarks" CASCADE;--> statement-breakpoint
DROP TABLE "lesson_completions" CASCADE;--> statement-breakpoint
DROP TABLE "lesson_notes" CASCADE;--> statement-breakpoint
DROP TABLE "lessons" CASCADE;--> statement-breakpoint
DROP TABLE "wishlist_items" CASCADE;--> statement-breakpoint
ALTER TABLE "staff_grants" ALTER COLUMN "permission" SET DATA TYPE text;--> statement-breakpoint
DELETE FROM "staff_grants" WHERE "permission" = 'certificates_manage';--> statement-breakpoint
DROP TYPE "public"."staff_permission";--> statement-breakpoint
CREATE TYPE "public"."staff_permission" AS ENUM('reviews_view', 'reviews_decide', 'people_view', 'people_manage', 'audit_view', 'articles_moderate', 'topics_manage');--> statement-breakpoint
ALTER TABLE "staff_grants" ALTER COLUMN "permission" SET DATA TYPE "public"."staff_permission" USING "permission"::"public"."staff_permission";--> statement-breakpoint
ALTER TABLE "users" ALTER COLUMN "role" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "users" ALTER COLUMN "role" SET DEFAULT 'member'::text;--> statement-breakpoint
UPDATE "users" SET "role" = 'member' WHERE "role" <> 'admin';--> statement-breakpoint
DROP TYPE "public"."user_role";--> statement-breakpoint
CREATE TYPE "public"."user_role" AS ENUM('member', 'admin');--> statement-breakpoint
ALTER TABLE "users" ALTER COLUMN "role" SET DEFAULT 'member'::"public"."user_role";--> statement-breakpoint
ALTER TABLE "users" ALTER COLUMN "role" SET DATA TYPE "public"."user_role" USING "role"::"public"."user_role";--> statement-breakpoint
DROP TYPE "public"."answer_release";--> statement-breakpoint
DROP TYPE "public"."course_artwork";--> statement-breakpoint
DROP TYPE "public"."course_level";--> statement-breakpoint
DROP TYPE "public"."course_status";--> statement-breakpoint
DROP TYPE "public"."enrollment_status";--> statement-breakpoint
DROP TYPE "public"."lesson_kind";