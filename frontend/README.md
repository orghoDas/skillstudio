# SkillStudio web

The new SkillStudio app uses Next.js, TypeScript, PostgreSQL, and Drizzle. Phase 1 includes a public home page, a searchable course catalog, and public course details. Every course is free.

## Run locally

Use Node.js 22 or later and a fresh PostgreSQL database. From this directory, create `.env` from `.env.example` and point `DATABASE_URL` at that database.

```sh
npm ci
npm run db:migrate
npm run db:seed
npm run dev
```

Open http://localhost:3000. The seed command loads synthetic courses and can be re-run. It does not overwrite existing course records. Set `DATABASE_MIGRATION_URL` to use a separate database identity for schema changes. For a deployed catalog, grant the app identity read access to the four catalog tables.

## Verify

```sh
npm run typecheck
npm run build
npx playwright install chromium
npm test
```

Use a seeded development or test database for Playwright. The tests start the production build on port 3100.

## Phase 1 access inventory

| Entry point | Access | Data and policy |
| --- | --- | --- |
| `/`, `/courses` | Public | The catalog service selects the public fields of published courses. Topics and result totals follow the same visibility rule. Filter values are validated and queries are parameterized. |
| `/courses/[slug]` | Public | Published details and the ordered curriculum outline. Drafts, archived courses, and unknown slugs return 404. The service projects lesson titles and durations; lesson bodies stay private. |
| Migrations and seed | Local or deployment CLI | No HTTP endpoint. Use a database identity with the privileges required for the command. Synthetic fixtures are for local development and CI. |

Accounts, sessions, enrollment, and privileged actions are planned for later phases. Add those entries to the access inventory as the workflows are built.

The production catalog sets a per-request Content Security Policy that permits its own assets and nonce-authorized Next.js scripts. New routes are covered by default. The browser suite checks the policy alongside direct access and mobile layout.

## Artwork

The landing image `public/images/optical-prism.webp` was generated for SkillStudio. Course covers are CSS geometries and Lucide icons, and the development catalog content is synthetic.
