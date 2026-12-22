import { sql } from "drizzle-orm";
import {
  check, index, integer, pgEnum, pgTable, text, timestamp, unique, uuid, varchar,
} from "drizzle-orm/pg-core";

export const levels = ["beginner", "intermediate", "advanced"] as const;
export const courseLevel = pgEnum("course_level", levels);
export const courseStatus = pgEnum("course_status", ["draft", "published", "archived"]);
export const courseArtwork = pgEnum("course_artwork", ["terminal", "design", "data", "cloud"]);

export const categories = pgTable("categories", {
  id: uuid().defaultRandom().primaryKey(),
  slug: varchar({ length: 80 }).notNull().unique(),
  name: varchar({ length: 80 }).notNull(),
});

export const courses = pgTable("courses", {
  id: uuid().defaultRandom().primaryKey(),
  categoryId: uuid("category_id").notNull().references(() => categories.id),
  slug: varchar({ length: 120 }).notNull().unique(),
  title: varchar({ length: 140 }).notNull(),
  summary: varchar({ length: 320 }).notNull(),
  description: text().notNull(),
  level: courseLevel().notNull(),
  artwork: courseArtwork().notNull(),
  status: courseStatus().notNull().default("draft"),
  durationMinutes: integer("duration_minutes").notNull(),
  publishedAt: timestamp("published_at", { withTimezone: true }),
}, (table) => [
  check("courses_positive_duration", sql`${table.durationMinutes} > 0`),
  check("courses_require_publication_date", sql`${table.status} <> 'published' or ${table.publishedAt} is not null`),
  index("courses_catalog_idx").on(table.publishedAt, table.slug).where(sql`${table.status} = 'published'`),
  index("courses_category_idx").on(table.categoryId),
]);

export const courseModules = pgTable("course_modules", {
  id: uuid().defaultRandom().primaryKey(),
  courseId: uuid("course_id").notNull().references(() => courses.id, { onDelete: "cascade" }),
  title: varchar({ length: 140 }).notNull(),
  position: integer().notNull(),
}, (table) => [
  unique("course_module_order").on(table.courseId, table.position),
  check("course_module_positive_position", sql`${table.position} > 0`),
]);

export const lessons = pgTable("lessons", {
  id: uuid().defaultRandom().primaryKey(),
  moduleId: uuid("module_id").notNull().references(() => courseModules.id, { onDelete: "cascade" }),
  title: varchar({ length: 140 }).notNull(),
  position: integer().notNull(),
  durationMinutes: integer("duration_minutes").notNull(),
  body: text().notNull().default(""),
}, (table) => [
  unique("lesson_order").on(table.moduleId, table.position),
  check("lesson_positive_position", sql`${table.position} > 0`),
  check("lesson_positive_duration", sql`${table.durationMinutes} > 0`),
]);
