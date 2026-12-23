import { sql } from "drizzle-orm";
import {
  bigint, boolean, check, foreignKey, index, integer, jsonb, pgEnum, pgTable, primaryKey, text, timestamp, unique, uniqueIndex, uuid, varchar,
  customType, type AnyPgColumn,
} from "drizzle-orm/pg-core";

export const userRole = pgEnum("user_role", ["member", "admin"]);

export const versionState = pgEnum("version_state", ["draft", "in_review", "published"]);
export const permissions = ["reviews_view", "reviews_decide", "people_view", "people_manage", "audit_view", "articles_moderate", "topics_manage"] as const;
export const staffPermission = pgEnum("staff_permission", permissions);

const searchVector = customType<{ data: string }>({ dataType: () => "tsvector" });

const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = () => timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date());

// Accounts. Better Auth owns the shape of these five tables; see src/auth/options.ts.

export const users = pgTable("users", {
  id: uuid().defaultRandom().primaryKey(),
  name: text().notNull(),
  email: text().notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text(),
  role: userRole().notNull().default("member"),
  disabledAt: timestamp("disabled_at", { withTimezone: true }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (table) => [check("users_lowercase_email", sql`${table.email} = lower(${table.email})`)]);

export const sessions = pgTable("sessions", {
  id: uuid().defaultRandom().primaryKey(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  token: text().notNull().unique(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  // Set when this session passes the staff second-factor check.
  mfaVerifiedAt: timestamp("mfa_verified_at", { withTimezone: true }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (table) => [index("sessions_user_idx").on(table.userId)]);

export const accounts = pgTable("accounts", {
  id: uuid().defaultRandom().primaryKey(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  providerId: text("provider_id").notNull(),
  accountId: text("account_id").notNull(),
  password: text(),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  idToken: text("id_token"),
  accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
  refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
  scope: text(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (table) => [
  unique("account_identity").on(table.providerId, table.accountId),
  index("accounts_user_idx").on(table.userId),
]);

export const verifications = pgTable("verifications", {
  id: uuid().defaultRandom().primaryKey(),
  identifier: text().notNull(),
  value: text().notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (table) => [index("verifications_identifier_idx").on(table.identifier)]);

// Shared by Better Auth and src/security/rate-limit.ts.
export const rateLimits = pgTable("rate_limits", {
  id: uuid().defaultRandom().primaryKey(),
  key: text().notNull().unique(),
  count: integer().notNull(),
  lastRequest: bigint("last_request", { mode: "number" }).notNull(),
});

// Staff. The admin role is the superuser; everyone else needs explicit grants.

export const staffGrants = pgTable("staff_grants", {
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  permission: staffPermission().notNull(),
  createdAt: createdAt(),
}, (table) => [primaryKey({ columns: [table.userId, table.permission] })]);

export const staffAuthenticators = pgTable("staff_authenticators", {
  userId: uuid("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  encryptedSecret: text("encrypted_secret").notNull(),
  confirmedAt: timestamp("confirmed_at", { withTimezone: true }),
  // The last accepted 30-second step, so a code can't be used twice.
  lastStep: integer("last_step").notNull().default(0),
  recoveryHashes: text("recovery_hashes").array().notNull().default(sql`'{}'::text[]`),
});

// Append-only: migration 0004 adds a trigger that rejects updates and deletes.
export const auditEvents = pgTable("audit_events", {
  id: uuid().defaultRandom().primaryKey(),
  // Empty when the setup command made the change.
  actorId: uuid("actor_id").references(() => users.id),
  action: text().notNull(),
  targetType: text("target_type").notNull(),
  targetId: uuid("target_id").notNull(),
  detail: jsonb().$type<Record<string, string | string[] | number>>().notNull().default({}),
  createdAt: createdAt(),
}, (table) => [
  index("audit_events_recent_idx").on(table.createdAt, table.id),
  index("audit_events_target_idx").on(table.targetId),
]);

// Articles. An article keeps one ID and address; its content lives in versions, so
// readers see the published one while its author works on the next.

export const articleStatuses = ["draft", "published", "withdrawn", "removed"] as const;
export const articleStatus = pgEnum("article_status", articleStatuses);
export const trustLevels = ["new", "trusted", "blocked"] as const;
export const authorTrust = pgEnum("author_trust", trustLevels);

export const topics = pgTable("topics", {
  id: uuid().defaultRandom().primaryKey(),
  slug: varchar({ length: 80 }).notNull().unique(),
  name: varchar({ length: 80 }).notNull().unique(),
  position: integer().notNull(),
  // A retired topic keeps its articles but can't be chosen again.
  active: boolean().notNull().default(true),
});

/** What readers see of an author. The account's own name and email are never public. */
export const authorProfiles = pgTable("author_profiles", {
  userId: uuid("user_id").primaryKey().references(() => users.id),
  handle: varchar({ length: 30 }).notNull().unique(),
  publicName: varchar("public_name", { length: 80 }).notNull(),
  bio: varchar({ length: 500 }).notNull().default(""),
  website: varchar({ length: 200 }),
  // New authors need a review, trusted ones publish directly, and blocked ones can't publish.
  trust: authorTrust().notNull().default("new"),
  createdAt: createdAt(),
}, (table) => [check("author_handle_format", sql`${table.handle} ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(${table.handle}) >= 3`)]);

export const articles = pgTable("articles", {
  id: uuid().defaultRandom().primaryKey(),
  authorId: uuid("author_id").notNull().references(() => authorProfiles.userId),
  slug: varchar({ length: 120 }).notNull().unique(),
  status: articleStatus().notNull().default("draft"),
  publishedVersionId: uuid("published_version_id"),
  firstPublishedAt: timestamp("first_published_at", { withTimezone: true }),
  lastPublishedAt: timestamp("last_published_at", { withTimezone: true }),
  removalReason: varchar("removal_reason", { length: 1000 }),
  // Where a removed article returns to, so restoring one its author had taken down doesn't publish it.
  removedFrom: articleStatus("removed_from"),
  // Words of the published version, written when it goes live. Never holds anything from a draft.
  search: searchVector(),
}, (table) => [
  index("articles_search_idx").using("gin", table.search),
  // Everything past the first draft has been published at least once.
  check("articles_published_version", sql`(${table.status} = 'draft') = (${table.publishedVersionId} is null)`),
  check("articles_publication_dates", sql`num_nulls(${table.publishedVersionId}, ${table.firstPublishedAt}, ${table.lastPublishedAt}) in (0, 3)`),
  check("articles_removal", sql`num_nonnulls(${table.removalReason}, ${table.removedFrom}) = case when ${table.status} = 'removed' then 2 else 0 end`),
  foreignKey({
    name: "articles_published_version_fk",
    columns: [table.publishedVersionId, table.id],
    foreignColumns: [articleVersions.id, articleVersions.articleId],
  }),
  index("articles_recent_idx").on(table.firstPublishedAt, table.id).where(sql`${table.status} = 'published'`),
  index("articles_author_idx").on(table.authorId),
]);

export type ArticleCopy = { title: string; summary: string; sections: { key: string; title: string; body: string }[] };

export const articleVersions = pgTable("article_versions", {
  id: uuid().defaultRandom().primaryKey(),
  articleId: uuid("article_id").notNull().references((): AnyPgColumn => articles.id, { onDelete: "cascade" }),
  number: integer().notNull(),
  topicId: uuid("topic_id").notNull().references(() => topics.id),
  title: varchar({ length: 140 }).notNull(),
  summary: varchar({ length: 320 }).notNull().default(""),
  state: versionState().notNull().default("draft"),
  submittedAt: timestamp("submitted_at", { withTimezone: true }),
  reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
  reviewedBy: uuid("reviewed_by").references(() => users.id),
  feedback: varchar({ length: 2000 }).notNull().default(""),
  // What the reviewer read when they sent it back, so the next review can show what changed.
  returnedCopy: jsonb("returned_copy").$type<ArticleCopy>(),
  createdAt: createdAt(),
  /** When its author last changed it. */
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  uniqueIndex("one_working_article_version").on(table.articleId).where(sql`${table.state} <> 'published'`),
  index("article_versions_review_idx").on(table.submittedAt).where(sql`${table.state} = 'in_review'`),
  index("article_versions_topic_idx").on(table.topicId),
  unique("article_version_number").on(table.articleId, table.number),
  unique("article_version_identity").on(table.id, table.articleId),
  check("article_version_positive_number", sql`${table.number} > 0`),
  check("article_version_submission", sql`(${table.state} = 'in_review') <= (${table.submittedAt} is not null)`),
]);

export const articleSections = pgTable("article_sections", {
  id: uuid().defaultRandom().primaryKey(),
  versionId: uuid("version_id").notNull().references(() => articleVersions.id, { onDelete: "cascade" }),
  // The same section in every version, so a reader's place survives an update.
  key: uuid().notNull().defaultRandom(),
  slug: varchar({ length: 120 }).notNull(),
  title: varchar({ length: 140 }).notNull(),
  position: integer().notNull(),
  body: text().notNull().default(""),
  wordCount: integer("word_count").notNull().default(0),
  codeCount: integer("code_count").notNull().default(0),
  diagramCount: integer("diagram_count").notNull().default(0),
  // Goes up with each save, so an old tab can't overwrite newer work.
  revision: integer().notNull().default(1),
}, (table) => [
  unique("article_section_order").on(table.versionId, table.position),
  unique("article_section_slug").on(table.versionId, table.slug),
  unique("article_section_key").on(table.versionId, table.key),
  check("article_section_positive_position", sql`${table.position} > 0`),
]);

/** Drawn once from an author's source and then served as an image, so readers download no diagram code. */
export const diagrams = pgTable("diagrams", {
  // SHA-256 of the source.
  hash: varchar({ length: 64 }).primaryKey(),
  svg: text().notNull(),
  // The same diagram in box characters. Not every kind of diagram has one.
  drawing: text(),
  width: integer().notNull(),
  height: integer().notNull(),
  // Kept for good. Drawings that only a draft has used are cleared after a week, and redrawn if needed.
  published: boolean().notNull().default(false),
  createdAt: createdAt(),
}, (table) => [index("diagrams_unpublished_idx").on(table.createdAt).where(sql`not ${table.published}`)]);

/** The file itself is in the image store; see src/content/image-store.ts. */
export const articleImages = pgTable("article_images", {
  id: uuid().defaultRandom().primaryKey(),
  articleId: uuid("article_id").notNull().references(() => articles.id, { onDelete: "cascade" }),
  width: integer().notNull(),
  height: integer().notNull(),
  bytes: integer().notNull(),
  createdAt: createdAt(),
}, (table) => [index("article_images_article_idx").on(table.articleId)]);

export const savedArticles = pgTable("saved_articles", {
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  articleId: uuid("article_id").notNull().references(() => articles.id, { onDelete: "cascade" }),
  createdAt: createdAt(),
}, (table) => [primaryKey({ columns: [table.userId, table.articleId] }), index("saved_articles_article_idx").on(table.articleId)]);

export const sectionReads = pgTable("section_reads", {
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  articleId: uuid("article_id").notNull().references(() => articles.id, { onDelete: "cascade" }),
  // Not a section's ID, which changes with every version.
  sectionKey: uuid("section_key").notNull(),
  readAt: timestamp("read_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [primaryKey({ columns: [table.userId, table.articleId, table.sectionKey] }), index("section_reads_article_idx").on(table.articleId)]);

export const reportReasons = ["spam", "copied", "wrong", "harmful", "private", "other"] as const;
export const reportReason = pgEnum("report_reason", reportReasons);
export const reportStatus = pgEnum("report_status", ["open", "dismissed", "upheld"]);

/** A reader's report. Reports on one article are decided together. */
export const articleReports = pgTable("article_reports", {
  id: uuid().defaultRandom().primaryKey(),
  articleId: uuid("article_id").notNull().references(() => articles.id, { onDelete: "cascade" }),
  reporterId: uuid("reporter_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  reason: reportReason().notNull(),
  note: varchar({ length: 1000 }).notNull().default(""),
  status: reportStatus().notNull().default("open"),
  decidedAt: timestamp("decided_at", { withTimezone: true }),
  decidedBy: uuid("decided_by").references(() => users.id),
  createdAt: createdAt(),
}, (table) => [
  uniqueIndex("one_open_report").on(table.articleId, table.reporterId).where(sql`${table.status} = 'open'`),
  index("article_reports_open_idx").on(table.createdAt).where(sql`${table.status} = 'open'`),
  index("article_reports_article_idx").on(table.articleId),
  check("article_report_decision", sql`num_nulls(${table.decidedAt}, ${table.decidedBy}) = case when ${table.status} = 'open' then 2 else 0 end`),
]);
