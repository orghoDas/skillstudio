# SkillStudio web

The new SkillStudio app uses Next.js, TypeScript, PostgreSQL, and Drizzle. It has a public course catalog, accounts, and a learning workspace with lessons, progress, notes, bookmarks and a wishlist. Every course is free. Course authoring, assessments, certificates and staff tools are not built yet.

## Run locally

Use Node.js 22 or later and a fresh PostgreSQL database. From this directory, create `.env` from `.env.example` point `DATABASE_URL` at that database, and set `BETTER_AUTH_SECRET`.

```sh
npm ci
npm run db:migrate
npm run db:seed
npm run dev
```

Open http://localhost:3000. The seed command loads synthetic courses and can be re-run. It does not overwrite existing course records. Set `DATABASE_MIGRATION_URL` to use a separate database identity for schema changes. For a deployed catalog, give the app identity read access to the catalog tables and read and write access to the account and learning tables.

## Verify

```sh
npm run typecheck
npm run build
npx playwright install chromium
npm test
```

`npm test` runs the server tests and then the browser tests. Both need a migrated, seeded development or test database, and both add test accounts to it. The browser tests start the production build on port 3100.

## Accounts and email

Accounts use [Better Auth](https://www.better-auth.com) with sessions stored in PostgreSQL. `.env.example` lists the settings.

- **Email.** With `EMAIL_OUTBOX` set, verification and reset messages are saved as JSON files in that folder, and you can open the link from there. A deployment on Vercel ignores the setting and sends through Mailjet.
- **Google.** The button appears once `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` are set. Register `<BETTER_AUTH_URL>/api/auth/callback/google` as the redirect URL.
- **Roles.** Every signup is a student. Only the server can change a role.

## Access inventory

| Entry point | Access | Data and policy |
| --- | --- | --- |
| `/`, `/courses` | Public | Public fields of published courses. Topics and totals follow the same rule. Filters are validated. |
| `/courses/[slug]` | Public | Published details and outline. Drafts, archived courses and unknown slugs return 404. Signed-in users also see their own enrollment and wishlist state. |
| `/courses/[slug]/lessons/[lessonId]` | Preview lessons are public; others need enrollment | `readLesson` decides. Learners read the version they enrolled in, in order, including after the course is archived. Content is loaded only after access is granted. |
| `/learn`, `/learn/[slug]`, `/saved`, `/account` | Signed in | Only the user's own records. Guests go to sign-in and return afterwards. |
| `/sign-in`, `/sign-up`, `/forgot-password`, `/reset-password` | Public | Responses don't reveal whether an account exists. Return links stay inside the app. |
| `/api/auth/*` | Public, handled by Better Auth | Origin checks, and rate limits stored in PostgreSQL. |
| Server Actions in `src/learning/actions.ts` | Signed in | Enroll, complete, note, bookmark and wishlist. Each checks its input, a per-user limit, and access to the record. |
| Migrations and seed | Local or deployment CLI | No HTTP endpoint. Synthetic fixtures are for local development and CI. |

The production catalog sets a per-request Content Security Policy that permits its own assets and nonce-authorized Next.js scripts. New routes are covered by default. The browser suite checks the policy alongside direct access and mobile layout.

## Artwork

The landing image `public/images/optical-prism.webp` was generated for SkillStudio. Course covers are CSS geometries and Lucide icons, and the development catalog content is synthetic.
