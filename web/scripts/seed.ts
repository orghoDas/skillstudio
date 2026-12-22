import { loadEnvConfig } from "@next/env";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { assessmentQuestions, assessments, categories, courseModules, courses, courseVersions, lessons } from "../src/db/schema";
import { databaseUrl } from "../src/db/url";

const topics = [
  ["development", "Development"],
  ["design", "Design"],
  ["data", "Data"],
  ["infrastructure", "Infrastructure"],
] as const;

const examples = [
  {
    slug: "typescript-for-real-projects", title: "TypeScript for Real Projects", topic: "development", artwork: "terminal",
    level: "beginner", durationMinutes: 245,
    summary: "Model real data, catch mistakes early, and ship JavaScript with more confidence.",
    description: "Start with ordinary JavaScript and see where types pay for themselves. You’ll model a small application, validate API responses, and turn common runtime surprises into compiler errors.",
    modules: [["Designing with types", "From JavaScript to TypeScript", "Unions and narrowing"], ["Build a typed feature", "Type a network response", "Make invalid states unrepresentable"]],
  },
  {
    slug: "interface-systems", title: "Interface Systems", topic: "design", artwork: "design",
    level: "intermediate", durationMinutes: 290,
    summary: "Create components that stay consistent as your product grows.",
    description: "Build a small design system around actual interface needs. Explore tokens, accessibility, responsive components, and the documentation that makes a library usable by another team.",
    modules: [["Set the foundations", "Typography and spacing tokens", "Design for contrast"], ["Build reusable components", "Structure flexible variants", "Document components with examples"]],
  },
  {
    slug: "sql-for-curious-builders", title: "SQL for Curious Builders", topic: "data", artwork: "data",
    level: "beginner", durationMinutes: 185,
    summary: "Find answers in messy tables with joins, grouping, and window functions.",
    description: "Work through a sample product database and learn to ask better questions about it. You’ll build progressively richer queries and learn to check the answers they return.",
    modules: [["Read the data", "Select, filter, and sort", "Join related tables"], ["Answer product questions", "Aggregate with groups", "Rank rows with window functions"]],
  },
  {
    slug: "ship-a-nextjs-app", title: "Ship a Next.js App", topic: "development", artwork: "terminal",
    level: "intermediate", durationMinutes: 365,
    summary: "Take a small app from local development to a production-ready deploy.",
    description: "Build a small catalog with server-rendered pages, structured data access, and a deployment workflow. Learn to diagnose the boundary between your database, server, and browser.",
    modules: [["Plan the application", "App Router fundamentals", "Server and client components"], ["Prepare for production", "Add loading and error states", "Deploy and verify"]],
  },
  {
    slug: "postgresql-performance", title: "PostgreSQL Performance", topic: "data", artwork: "data",
    level: "advanced", durationMinutes: 320,
    summary: "Read query plans and choose indexes based on how your database actually works.",
    description: "Use a sample reporting workload to compare query plans, measure execution, and decide when an index pays for its upkeep.",
    modules: [["Read the planner", "Interpret EXPLAIN output", "Measure execution"], ["Tune a workload", "Choose useful indexes", "Compare before and after"]],
  },
  {
    slug: "linux-fundamentals", title: "Linux Fundamentals", topic: "infrastructure", artwork: "cloud",
    level: "beginner", durationMinutes: 175,
    summary: "Navigate the shell, inspect a running process, and understand file permissions.",
    description: "Build confidence with the everyday command line. Practice on a local environment and learn to inspect files, processes, and services.",
    modules: [["Use the shell", "Navigate and inspect files", "Compose commands"], ["Understand the system", "Inspect processes", "Read file permissions"]],
  },
  {
    slug: "accessible-ui", title: "Accessible UI Patterns", topic: "design", artwork: "design",
    level: "intermediate", durationMinutes: 135,
    summary: "Build keyboard-friendly forms, dialogs, and navigation with clear semantics.",
    description: "Practice accessibility by improving forms, navigation, and dialogs. Use keyboard and screen reader checks to verify how they behave.",
    modules: [["Build usable controls", "Use semantic form elements", "Manage keyboard focus"], ["Verify your work", "Read a page with assistive tech", "Check layout at zoom"]],
  },
  {
    slug: "container-workflows", title: "Container Workflows", topic: "infrastructure", artwork: "cloud",
    level: "intermediate", durationMinutes: 210,
    summary: "Package a service and run it with its dependencies in a repeatable environment.",
    description: "Take a small application through image creation, local orchestration, and configuration. End with a reproducible development setup.",
    modules: [["Build an image", "Understand image layers", "Set up a development container"], ["Run multiple services", "Connect to a database", "Handle configuration"]],
  },
  {
    slug: "unpublished-instructor-workshop", title: "Unpublished Instructor Workshop", topic: "development", artwork: "terminal",
    level: "advanced", durationMinutes: 60, status: "draft",
    summary: "A draft fixture for verifying catalog visibility.",
    description: "Private draft details.", modules: [],
  },
  {
    slug: "archived-catalog-workshop", title: "Archived Catalog Workshop", topic: "development", artwork: "terminal",
    level: "advanced", durationMinutes: 60, status: "archived",
    summary: "An archived fixture for verifying catalog visibility.",
    description: "Archived workshop details.", modules: [],
  },
] satisfies Array<{
  slug: string; title: string; topic: typeof topics[number][0]; artwork: typeof courseVersions.$inferInsert.artwork;
  level: typeof courseVersions.$inferInsert.level; durationMinutes: number;
  summary: string; description: string; status?: "draft" | "archived"; modules: [string, string, string][];
}>;

/** Interface Systems has a quiz on its third lesson and a timed final exam, so both can be tried locally. */
const checks = {
  slug: "interface-systems",
  quiz: [
    { prompt: "Which prop best describes a button’s purpose?", options: ["variant=\"primary\"", "color=\"#8de9df\"", "style2"], correctOption: 0, explanation: "A name for the purpose survives a redesign. A color doesn’t." },
    { prompt: "When should a component gain a new variant?", options: ["Whenever a page looks different", "When the same need appears in several places"], correctOption: 1 },
  ],
  exam: [
    { prompt: "What does a spacing token replace?", options: ["Repeated pixel values", "Semantic HTML"], correctOption: 0 },
    { prompt: "What is the minimum contrast ratio for normal text at WCAG level AA?", options: ["3:1", "4.5:1", "7:1"], correctOption: 1, explanation: "Large text needs 3:1. Level AAA asks for 7:1." },
  ],
};

async function seed() {
  loadEnvConfig(process.cwd());
  if (process.env.NODE_ENV === "production") throw new Error("Synthetic seed data is for development and test.");
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is required.");
  const client = postgres(databaseUrl(url), { max: 1 });
  const db = drizzle(client);

  try {
    await db.transaction(async (tx) => {
      const topicIds = new Map<string, string>();
      for (const [slug, name] of topics) {
        await tx.insert(categories).values({ slug, name }).onConflictDoNothing();
        const [category] = await tx.select({ id: categories.id }).from(categories).where(eq(categories.slug, slug));
        topicIds.set(slug, category.id);
      }

      for (const [i, example] of examples.entries()) {
        const { slug, modules, topic, status = "published", ...content } = example;
        const categoryId = topicIds.get(topic);
        if (!categoryId) throw new Error(`Missing seed category ${topic}`);
        const [course] = await tx.insert(courses).values({
          slug, categoryId,
        }).onConflictDoNothing().returning({ id: courses.id });
        if (!course) continue;
        const [version] = await tx.insert(courseVersions).values({ ...content, courseId: course.id, number: 1, state: status === "draft" ? "draft" : "published" })
          .returning({ id: courseVersions.id });

        for (const [position, [title, first, second]] of modules.entries()) {
          const [module] = await tx.insert(courseModules).values({
            versionId: version.id, title, position: position + 1,
          }).returning({ id: courseModules.id });
          const made = await tx.insert(lessons).values([first, second].map((lessonTitle, index) => ({
            moduleId: module.id, title: lessonTitle, position: index + 1,
            durationMinutes: Math.floor(example.durationMinutes / (modules.length * 2))
              + (position * 2 + index < example.durationMinutes % (modules.length * 2) ? 1 : 0),
            // The first lesson of each course is open to guests. The second is a video.
            isPreview: position === 0 && index === 0,
            ...(position === 0 && index === 1
              ? { kind: "video" as const, videoUrl: "https://www.youtube.com/watch?v=aqz-KE-bpKQ" }
              : { kind: "article" as const }),
            body: position === 0 && index === 0
              ? `Welcome to ${example.title}.\n\nThis sample lesson is open to everyone. Enroll to unlock the rest of the course and keep your place.`
              : `Private lesson content fixture.\n\n${lessonTitle} is a sample lesson for local development.`,
          }))).returning({ id: lessons.id, position: lessons.position });
          if (slug !== checks.slug || position !== 1) continue;
          const lessonId = made.find((lesson) => lesson.position === 1)!.id;
          for (const [questions, settings] of [[checks.quiz, { lessonId }], [checks.exam, { timeLimitMinutes: 10, maxAttempts: 3 }]] as const) {
            const [assessment] = await tx.insert(assessments).values({ versionId: version.id, ...settings }).returning({ id: assessments.id });
            await tx.insert(assessmentQuestions).values(questions.map((question, index) => ({ ...question, assessmentId: assessment.id, position: index + 1 })));
          }
        }
        if (status !== "draft") {
          await tx.update(courses).set({
            status, publishedVersionId: version.id, publishedAt: new Date(Date.UTC(2026, 0, 31 - i)),
          }).where(eq(courses.id, course.id));
        }
      }
    });
    console.log("SkillStudio example catalog is ready.");
  } finally {
    await client.end();
  }
}

seed().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
