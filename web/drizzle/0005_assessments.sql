CREATE TYPE "public"."answer_release" AS ENUM('after_finished', 'after_submit', 'never');--> statement-breakpoint
CREATE TABLE "assessment_attempts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"assessment_id" uuid NOT NULL,
	"enrollment_id" uuid NOT NULL,
	"number" integer NOT NULL,
	"started_at" timestamp with time zone NOT NULL,
	"deadline" timestamp with time zone,
	"submitted_at" timestamp with time zone,
	"answers" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"correct_count" integer,
	"question_count" integer,
	"passed" boolean,
	CONSTRAINT "attempt_number" UNIQUE("enrollment_id","assessment_id","number"),
	CONSTRAINT "attempt_graded_when_submitted" CHECK (num_nulls("assessment_attempts"."submitted_at", "assessment_attempts"."correct_count", "assessment_attempts"."question_count", "assessment_attempts"."passed") in (0, 4))
);
--> statement-breakpoint
CREATE TABLE "assessment_questions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"assessment_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"prompt" text NOT NULL,
	"options" text[] NOT NULL,
	"correct_option" integer NOT NULL,
	"explanation" text DEFAULT '' NOT NULL,
	CONSTRAINT "assessment_question_order" UNIQUE("assessment_id","position"),
	CONSTRAINT "question_positive_position" CHECK ("assessment_questions"."position" > 0),
	CONSTRAINT "question_option_count" CHECK (cardinality("assessment_questions"."options") between 2 and 6),
	CONSTRAINT "question_correct_option" CHECK ("assessment_questions"."correct_option" >= 0 and "assessment_questions"."correct_option" < cardinality("assessment_questions"."options"))
);
--> statement-breakpoint
CREATE TABLE "assessments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"version_id" uuid NOT NULL,
	"lesson_id" uuid,
	"passing_percent" integer DEFAULT 70 NOT NULL,
	"time_limit_minutes" integer,
	"max_attempts" integer,
	"answer_release" "answer_release" DEFAULT 'after_finished' NOT NULL,
	CONSTRAINT "assessments_lesson_id_unique" UNIQUE("lesson_id"),
	CONSTRAINT "assessment_passing_percent" CHECK ("assessments"."passing_percent" between 1 and 100),
	CONSTRAINT "assessment_time_limit" CHECK ("assessments"."time_limit_minutes" > 0),
	CONSTRAINT "assessment_max_attempts" CHECK ("assessments"."max_attempts" > 0)
);
--> statement-breakpoint
CREATE TABLE "attempt_allowances" (
	"assessment_id" uuid NOT NULL,
	"enrollment_id" uuid NOT NULL,
	"extra" integer NOT NULL,
	CONSTRAINT "attempt_allowances_enrollment_id_assessment_id_pk" PRIMARY KEY("enrollment_id","assessment_id")
);
--> statement-breakpoint
ALTER TABLE "assessment_attempts" ADD CONSTRAINT "assessment_attempts_assessment_id_assessments_id_fk" FOREIGN KEY ("assessment_id") REFERENCES "public"."assessments"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assessment_attempts" ADD CONSTRAINT "assessment_attempts_enrollment_id_enrollments_id_fk" FOREIGN KEY ("enrollment_id") REFERENCES "public"."enrollments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assessment_questions" ADD CONSTRAINT "assessment_questions_assessment_id_assessments_id_fk" FOREIGN KEY ("assessment_id") REFERENCES "public"."assessments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assessments" ADD CONSTRAINT "assessments_version_id_course_versions_id_fk" FOREIGN KEY ("version_id") REFERENCES "public"."course_versions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assessments" ADD CONSTRAINT "assessments_lesson_id_lessons_id_fk" FOREIGN KEY ("lesson_id") REFERENCES "public"."lessons"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attempt_allowances" ADD CONSTRAINT "attempt_allowances_assessment_id_assessments_id_fk" FOREIGN KEY ("assessment_id") REFERENCES "public"."assessments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attempt_allowances" ADD CONSTRAINT "attempt_allowances_enrollment_id_enrollments_id_fk" FOREIGN KEY ("enrollment_id") REFERENCES "public"."enrollments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "one_open_attempt" ON "assessment_attempts" USING btree ("enrollment_id","assessment_id") WHERE "assessment_attempts"."submitted_at" is null;--> statement-breakpoint
CREATE INDEX "assessment_attempts_assessment_idx" ON "assessment_attempts" USING btree ("assessment_id");--> statement-breakpoint
CREATE INDEX "assessments_version_idx" ON "assessments" USING btree ("version_id");--> statement-breakpoint
CREATE UNIQUE INDEX "one_final_exam" ON "assessments" USING btree ("version_id") WHERE "assessments"."lesson_id" is null;