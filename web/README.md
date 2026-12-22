# SkillStudio web

The new SkillStudio app uses Next.js, TypeScript, PostgreSQL, and Drizzle. People write articles made of sections, with diagrams, code and math, and anyone can read them. Articles are replacing the older course app, which still works until it is removed. That part has a public course catalog, accounts, and a learning workspace with lessons, progress, notes, bookmarks and a wishlist. Instructors write courses in the studio, and staff review and publish them in Operations. Every course is free. Lessons can have a quiz and courses a final exam. Learners who finish a course can get a certificate that anyone can verify. Instructors see reports on their own courses.

## Run locally

Use Node.js 22 or later and a fresh PostgreSQL database. From this directory, create `.env` from `.env.example`, point `DATABASE_URL` at that database, and set `BETTER_AUTH_SECRET`.

```sh
npm ci
npm run db:migrate
npm run db:seed
npm run dev
```

Open http://localhost:3000. The seed command loads sample articles and synthetic courses and can be re-run. It does not overwrite existing records. Set `DATABASE_MIGRATION_URL` to use a separate database identity for schema changes. The app's own identity then needs access to the tables, as DEPLOYMENT.md shows. To put the app online, follow [DEPLOYMENT.md](DEPLOYMENT.md).

## Verify

```sh
npm run typecheck
npm run build
npx playwright install chromium firefox webkit
npm test
```

`npm test` runs the server tests and then the browser tests. Both need a migrated, seeded development or test database, and both add test accounts to it. The browser tests start the production build on port 3100.

## Quizzes and exams

- A lesson can have one quiz, and a course one final exam. Questions have two to six answers and one correct choice, and all count equally.
- Passing a quiz completes its lesson. The exam opens after the last lesson, and passing it finishes the course.
- Quizzes and exams belong to a course version, so publishing freezes them. Attempts are graded against the version the learner started, and a revision gets its own copy.
- The server sets the deadline and does the grading. Answers are saved as they are chosen, and when time runs out the saved ones are graded, even if the learner has left.
- By default, correct answers appear once the learner passes or runs out of attempts. An instructor can allow a learner another attempt from the course page.

The seeded course Interface Systems has a quiz on its third lesson and a timed exam.

## Certificates

- A learner who finishes a course can request its certificate. The name and course title are fixed at that point. Learners can change their name under Account first.
- Certificates are in English. Names and titles need Latin letters, and accents are fine.
- The PDF is drawn on each download from the saved record, so no file storage is needed. It carries a QR code for `/verify/<code>`, built from `BETTER_AUTH_URL`. Set that to the public address before issuing real certificates.
- Staff with the certificates permission can revoke or restore one, with a reason kept in the audit history. A revoked certificate, or one whose enrollment was canceled, can't be downloaded and its public page shows no personal details.

## Accounts and email

Accounts use [Better Auth](https://www.better-auth.com) with sessions stored in PostgreSQL. `.env.example` lists the settings.

- **Email.** With `EMAIL_OUTBOX` set, verification and reset messages are saved as JSON files in that folder, and you can open the link from there. A deployment on Vercel ignores the setting and sends through Mailjet.
- **Google.** The button appears once `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` are set. Register `<BETTER_AUTH_URL>/api/auth/callback/google` as the redirect URL.
- **Roles.** Every signup is a student. A superuser can make someone an instructor or another superuser.

## Staff access

Sign up in the app and verify the email, then make that account the first superuser:

```sh
npm run staff:setup -- you@example.com
```

The command works only while no superuser exists. After that, superusers manage roles and staff permissions under Operations > People. Nobody can change their own access.

Operations asks for an authenticator code once per sign-in session, valid for 12 hours, including after Google sign-in. Setup shows eight single-use recovery codes. If a colleague loses both, a superuser can reset their authenticator. If the only superuser does, run the setup command with `--reset-authenticator`. Changing `BETTER_AUTH_SECRET` makes saved authenticators unreadable, so staff would need a reset too.

Support staff with the permission to deactivate accounts can also sign someone out everywhere. Deactivating needs a reason, which the audit history keeps, and signs the person out at once. It keeps their courses and certificates, and reactivating restores access. Only superusers can do this to other staff.

## Course versions

An instructor edits a draft and submits it. A reviewer publishes it or returns it with feedback. A submitted version can't be edited unless it is withdrawn. Changing a published course starts a revision: new learners get it once it is published, and current learners keep the version they started. Reviewers can't decide on their own courses, but superusers can.

Lesson text is Markdown, including tables and highlighted code blocks. Raw HTML is shown as text, and images are not loaded.

## Reading articles

- An article's page is `/articles/<article>`, and each section has its own page below it. An article with one section is shown whole on its own page.
- `/articles` lists and searches everything published. Search covers titles, summaries, section text, topics and authors. An article's search text is stored when it is published.
- Topics are at `/topics/<topic>` and authors at `/authors/<handle>`. `/feed.xml` is an RSS feed of the 30 newest articles.
- Signed-in readers can save articles. The Next button marks a section as read, and `/library` shows where they stopped. Progress survives an update to the article.
- Reading time assumes 200 words a minute.

## Article content

Anyone signed in with a verified email can write under **Write** (`/write`), after setting up a public profile. The staff review page comes later, so for now a new author's article waits in review.

The editor saves about a second after typing stops. The saved text comes back as the preview, drawn by the same code readers get. If a save fails, the text stays in the page and the editor tries again. If the section was changed in another tab, it refuses to overwrite it.

Sections are Markdown with these additions:

- **Code:** ` ```ts title="cache.ts" {3-5} ` adds a title and marks lines.
- **Diagrams:** a ` ```mermaid title="…" alt="…" ` block becomes a picture: flowchart, sequence, class, state, entity relationship, architecture, Gantt, timeline, mind map or git graph. It is drawn on the server the first time it's needed and kept in the `diagrams` table. Upgrading Mermaid doesn't change the drawings of published articles. Drawings that only drafts used are cleared after a week and redrawn if needed.
- **Math:** `$$…$$`, in a sentence or on its own lines. A single `$` is an ordinary dollar sign.
- **Images:** `![description](/images/<id> "caption")`, for images uploaded to that article. Images from other sites aren't loaded.

Publishing needs every diagram to draw, and every diagram and image to have a description.

Uploads can be PNG, JPEG or WebP up to 4 MB. The server redraws each one as WebP, which removes its location and other details. With `IMAGE_FOLDER` set, images are kept in that folder. A deployment on Vercel ignores the setting and uses Vercel Blob.

## Course reports

Each course in the studio has a Reports page with learners, completion, lesson progress, and quiz and exam results for one version at a time. The learner list covers every version and downloads as CSV. Instructors see learners' names, not their email addresses.

## Access inventory

| Entry point | Access | Data and policy |
| --- | --- | --- |
| `/`, `/articles`, `/topics/[slug]`, `/authors/[handle]`, `/feed.xml` | Public | Published articles and their authors' public profiles only. Filters are validated. |
| `/library` and `src/articles/reader-actions.ts` | Signed in | Only the reader's own saved articles and progress. Limited to 60 changes a minute. |
| `/courses` | Public | Public fields of published courses. Topics and totals follow the same rule. Filters are validated. |
| `/courses/[slug]` | Public | Published details and outline. Drafts, archived courses and unknown slugs return 404. Signed-in users also see their own enrollment and wishlist state. |
| `/courses/[slug]/lessons/[lessonId]` | Preview lessons are public; others need enrollment | `readLesson` decides. Learners read the version they enrolled in, in order, including after the course is archived. Content is loaded only after access is granted. |
| `/assessments/[assessmentId]`, `/attempts/[attemptId]` and `src/assessments/actions.ts` | Enrolled learners | Only the user's own attempts, on their own version, in lesson order. Questions are sent only during an attempt, without their answers. Correct answers follow the release rule. |
| `/certificates`, `/certificates/[certificateId]/pdf` | Signed in | Only the user's own certificates, for finished courses. |
| `/verify`, `/verify/[code]` | Public | Learner name, course and date of a valid certificate, given its 16-character code. Limited per address. |
| `/write/*` and `src/articles/actions.ts` | Signed in, with a verified email | Only the person's own articles. Every write rechecks ownership and the article's state in its transaction. Others get 404. |
| `/articles/[slug]`, `/articles/[slug]/[section]` | Public | Published articles only. Drafts and removed articles return 404. Signed-in users also see their own progress. |
| `/diagrams/[hash].svg`, `/images/[id]` | Public | The address can't be guessed. Each sends its own policy that blocks scripts. Images of a removed article return 404. |
| `/api/articles/[articleId]/images` | The article's author | Same-origin uploads, 40 every ten minutes and 100 an article. The content is checked and redrawn. |
| `/learn`, `/learn/[slug]`, `/saved`, `/account` | Signed in | Only the user's own records. Guests go to sign-in and return afterwards. |
| `/sign-in`, `/sign-up`, `/forgot-password`, `/reset-password` | Public | Responses don't reveal whether an account exists. Return links stay inside the app. |
| `/robots.txt`, `/sitemap.xml`, share images and icons | Public | Published articles and courses only. |
| `/api/health` | Public | Whether the app can reach its database, and nothing else. |
| `/api/auth/*` | Public, handled by Better Auth | Origin checks, and rate limits stored in PostgreSQL. |
| Server Actions in `src/learning/actions.ts` | Signed in | Enroll, complete, note, bookmark and wishlist. Each checks its input, a per-user limit, and access to the record. |
| `/studio/*`, `src/authoring/actions.ts` and `src/authoring/assessment-actions.ts` | Instructors and superusers | Only courses the person owns. Every write rechecks role, ownership and version state in its transaction. Others get 404. |
| `/studio/[courseId]/reports`, `/studio/[courseId]/reports/learners.csv` | The course owner | Learner names, progress and exam scores for that course. No email addresses. |
| `/ops/verify` | Staff | Authenticator setup and codes. Five tries in five minutes. |
| `/ops/reviews/*` | `reviews_view`; deciding needs `reviews_decide` | Submitted versions only, including the course's own history. A decision applies only to the submission the reviewer opened. |
| `/ops/people/*` | `people_view`; deactivating and signing out need `people_manage`; roles and permissions need a superuser | Names, emails, roles, permissions, and enrolled courses with progress. Only superusers can act on staff, and nobody on themselves. |
| `/ops/certificates/*` | `certificates_manage` | Search, revoke and restore. Staff can't change their own, but superusers can. |
| `/ops/audit` | `audit_view` | Staff, support and publishing actions, searchable by person, course, action and date. The database rejects edits and deletions. |
| `npm run staff:setup` | Deployment CLI | First superuser and authenticator recovery. No HTTP endpoint. |
| Migrations and seed | Local or deployment CLI | No HTTP endpoint. Synthetic fixtures are for local development and CI. |

The production catalog sets a per-request Content Security Policy that permits its own assets and nonce-authorized Next.js scripts. New routes are covered by default. The browser suite checks the policy alongside direct access and mobile layout.

## Artwork

The site uses JetBrains Mono, self-hosted in `src/fonts` under the SIL Open Font License (`OFL.txt`). Article and course maps are drawn from their own contents. The share images and icons are drawn in code. The development articles and courses are samples.
