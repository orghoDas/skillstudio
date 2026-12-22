import { loadEnvConfig } from "@next/env";
import { eq } from "drizzle-orm";
import * as service from "../src/articles/service";
import { database } from "../src/db/client";
import { articles, authorProfiles, users } from "../src/db/schema";

loadEnvConfig(process.cwd());

const examples: { slug: string; topic: string; title: string; summary: string; sections: [string, string][] }[] = [
  {
    slug: "why-a-flex-item-wont-shrink", topic: "web-development", title: "Why a flex item won’t shrink",
    summary: "One long word can push a whole layout off the screen. The cause is a default you can change in one line.",
    sections: [["The fix", `A flex item has \`min-width: auto\`. It means the item refuses to get narrower than its longest word, whatever \`flex-shrink\` says.

\`\`\`css title="card.css" {3}
.card > .text {
  flex: 1;
  min-width: 0;
}
\`\`\`

## When you'll meet it

- A file name or a URL inside a card
- A code block inside a column
- A table beside a sidebar

## The same thing in grid

A \`1fr\` column has the same limit. Use \`minmax(0, 1fr)\` instead.`]],
  },
  {
    slug: "reading-a-query-plan", topic: "databases", title: "Reading a PostgreSQL query plan",
    summary: "EXPLAIN looks like noise until you know which three numbers to read first.",
    sections: [
      ["Ask for the plan", `\`EXPLAIN\` shows what PostgreSQL intends to do. \`ANALYZE\` runs the query and shows what happened.

\`\`\`sql title="plan.sql"
EXPLAIN (ANALYZE, BUFFERS)
SELECT * FROM orders WHERE customer_id = 42;
\`\`\`

Don't run \`ANALYZE\` on an \`UPDATE\` or \`DELETE\` you don't mean, because it really runs[^1].

[^1]: Wrap it in a transaction and roll back.`],
      ["Three numbers", `| Number | What it tells you |
|:--|:--|
| Estimated rows | What the planner believed |
| Actual rows | What was true |
| Loops | How many times the step ran |

When the first two are far apart, the planner chose with bad information. Start there.

\`\`\`mermaid title="Where to look first" alt="If estimates are far from the actual rows, refresh statistics. If not, look at the slowest step."
flowchart LR
  A[Read the plan] --> B{Estimates close?}
  B -->|no| C[Run ANALYZE]
  B -->|yes| D[Find the slowest step]
\`\`\``],
    ],
  },
  {
    slug: "system-design-from-scratch", topic: "system-design", title: "System design from scratch",
    summary: "Start with one server and add each piece only when something breaks: a cache, a queue, then more servers.",
    sections: [
      ["Start with one server", `Most systems should begin as one program and one database. You can hold it in your head, and you can fix it at 3 am.

\`\`\`mermaid title="The whole system" alt="A browser talks to one app server, which talks to one database"
flowchart LR
  A[Browser] --> B[App server] --> C[(Database)]
\`\`\`

## Know your limits

Before adding anything, estimate the load. One hundred thousand people making ten requests a day is:

$$
\\frac{100{,}000 \\times 10}{86{,}400} \\approx 12 \\text{ requests per second}
$$

One server handles that easily. **Measure before you build.**`],
      ["Add a cache", `The database is usually the first thing to struggle, because many people ask it the same question.

\`\`\`mermaid title="A read with a cache" alt="The app asks the cache first. On a miss it asks the database and stores the answer in the cache."
sequenceDiagram
  participant A as App
  participant C as Cache
  participant D as Database
  A->>C: Get product 7
  C-->>A: Miss
  A->>D: Select product 7
  D-->>A: Row
  A->>C: Store for 60 seconds
\`\`\`

## What to do on a miss

\`\`\`ts title="read.ts" {3,5}
export async function product(id: number) {
  const key = \`product:\${id}\`;
  const hit = await cache.get(key);
  if (hit) return JSON.parse(hit);
  const row = await db.product(id);
  await cache.set(key, JSON.stringify(row), { ttl: 60 });
  return row;
}
\`\`\`

## What can go wrong

Readers can see data that is a minute old. Decide whether that matters for each kind of data, not once for the whole system.`],
      ["Move slow work to a queue", `Sending an email takes a second. Nobody should wait for it.

\`\`\`mermaid title="Work that can wait" alt="The app puts a job in a queue and answers at once. A worker takes the job and sends the email."
flowchart LR
  A[App] -->|add job| B[[Queue]]
  B --> C[Worker]
  C --> D[Email service]
\`\`\`

A worker can crash halfway through, so the same job may run twice. Make it safe to repeat:

\`\`\`ts title="worker.ts"
if (await alreadySent(job.id)) return;
await sendEmail(job);
await markSent(job.id);
\`\`\`

> A queue doesn't make work faster. It lets the person stop waiting for it.`],
    ],
  },
];

/** Publishes the examples through the same rules as anyone's article. */
async function main() {
  if (process.env.NODE_ENV === "production") throw new Error("Synthetic seed data is for development and test.");
  const db = database();
  const email = "sample-author@example.test";
  await db.insert(users).values({ name: "Sample Author", email, emailVerified: true }).onConflictDoNothing();
  const [{ id: author }] = await db.select({ id: users.id }).from(users).where(eq(users.email, email));
  if (!await service.getProfile(author)) await service.saveProfile(author, { handle: "sample-author", publicName: "Sample Author", bio: "Writes the example articles that come with a development copy of SkillStudio.", website: null });
  await db.update(authorProfiles).set({ trust: "trusted" }).where(eq(authorProfiles.userId, author));
  const topics = await service.activeTopics();
  for (const { slug, topic, title, summary, sections } of examples) {
    const [existing] = await db.select({ id: articles.id }).from(articles).where(eq(articles.slug, slug));
    if (existing) continue;
    const topicId = topics.find((item) => item.slug === topic)!.id;
    const id = await service.createArticle(author, { title, topicId });
    await service.updateDetails(author, id, { title, summary, topicId, slug });
    for (const [name, body] of sections) await service.updateSection(author, id, await service.addSection(author, id, name), 1, { title: name, body });
    await service.publishDraft(author, id);
  }
  await db.$client.end();
  console.log("SkillStudio example articles are ready.");
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
