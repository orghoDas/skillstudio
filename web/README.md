# SkillStudio web

SkillStudio is a site for teaching through articles, built with Next.js, TypeScript, PostgreSQL, and Drizzle. People write articles made of sections, with diagrams, code and math. Anyone can read them without an account. Staff review an author's first article, and after that the author publishes directly.

## Run locally

Use Node.js 22 or later and a fresh PostgreSQL database. From this directory, create `.env` from `.env.example`, point `DATABASE_URL` at that database, and set `BETTER_AUTH_SECRET`.

```sh
npm ci
npm run db:migrate
npm run db:seed
npm run dev
```

Open http://localhost:3000. The seed command loads sample articles and can be re-run. It does not overwrite existing records. Set `DATABASE_MIGRATION_URL` to use a separate database identity for schema changes. The app's own identity then needs access to the tables, as DEPLOYMENT.md shows. To put the app online, follow [DEPLOYMENT.md](DEPLOYMENT.md).

## Verify

```sh
npm run typecheck
npm run build
npx playwright install chromium firefox webkit
npm test
```

`npm test` runs the server tests and then the browser tests. Both need a migrated, seeded development or test database, and both add test accounts to it. The browser tests start the production build on port 3100.

## Accounts and email

Accounts use [Better Auth](https://www.better-auth.com) with sessions stored in PostgreSQL. `.env.example` lists the settings.

- **Email.** With `EMAIL_OUTBOX` set, verification and reset messages are saved as JSON files in that folder, and you can open the link from there. A deployment on Vercel ignores the setting and sends through Mailjet.
- **Google.** The button appears once `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` are set. Register `<BETTER_AUTH_URL>/api/auth/callback/google` as the redirect URL.
- **Roles.** Every signup is a member, who can read and write. A superuser can make someone else a superuser, or give a member single staff permissions.

## Staff access

Sign up in the app and verify the email, then make that account the first superuser:

```sh
npm run staff:setup -- you@example.com
```

The command works only while no superuser exists. After that, superusers manage roles and staff permissions under Operations > People. Nobody can change their own access.

Operations asks for an authenticator code once per sign-in session, valid for 12 hours, including after Google sign-in. Setup shows eight single-use recovery codes. If a colleague loses both, a superuser can reset their authenticator. If the only superuser does, run the setup command with `--reset-authenticator`. Changing `BETTER_AUTH_SECRET` makes saved authenticators unreadable, so staff would need a reset too.

Support staff with the permission to deactivate accounts can also sign someone out everywhere. Deactivating needs a reason, which the audit history keeps, and signs the person out at once. Their published articles stay up, and reactivating restores access. Only superusers can do this to other staff.

## Reading articles

- An article's page is `/articles/<article>`, and each section has its own page below it. An article with one section is shown whole on its own page.
- `/articles` lists and searches everything published. Search covers titles, summaries, section text, topics and authors. An article's search text is stored when it is published.
- Topics are at `/topics/<topic>` and authors at `/authors/<handle>`. `/feed.xml` is an RSS feed of the 30 newest articles.
- Signed-in readers can save articles. The Next button marks a section as read, and `/library` shows where they stopped. Progress survives an update to the article.
- Reading time assumes 200 words a minute.

## Article content

Anyone signed in with a verified email can write under **Write** (`/write`), after setting up a public profile.

The editor saves about a second after typing stops. The saved text comes back as the preview, drawn by the same code readers get. If a save fails, the text stays in the page and the editor tries again. If the section was changed in another tab, it refuses to overwrite it.

Sections are Markdown with these additions:

- **Code:** ` ```ts title="cache.ts" {3-5} ` adds a title and marks lines.
- **Diagrams:** a ` ```mermaid title="…" alt="…" ` block becomes a picture: flowchart, sequence, class, state, entity relationship, architecture, Gantt, timeline, mind map or git graph. It is drawn on the server the first time it's needed and kept in the `diagrams` table. Upgrading Mermaid doesn't change the drawings of published articles. Drawings that only drafts used are cleared after a week and redrawn if needed.
- **Math:** `$$…$$`, in a sentence or on its own lines. A single `$` is an ordinary dollar sign.
- **Images:** `![description](/images/<id> "caption")`, for images uploaded to that article. Images from other sites aren't loaded.

Publishing needs every diagram to draw, and every diagram and image to have a description.

Uploads can be PNG, JPEG or WebP up to 4 MB. The server redraws each one as WebP, which removes its location and other details. With `IMAGE_FOLDER` set, images are kept in that folder. A deployment on Vercel ignores the setting and uses Vercel Blob.

## Review and moderation

- **Review.** An author's first article waits under Operations > Reviews. A reviewer publishes it, which makes the author trusted, or returns it with feedback. Feedback that hasn't been sent is kept in the reviewer's browser. When it comes back, the reviewer sees what changed. A new author can have one article in review at a time.
- **Updates.** Editing a published article makes a new version. Readers keep seeing the published one until the update goes live.
- **Reports.** Signed-in readers can report an article, up to 10 times a day. Authors aren't told who reported them.
- **Removal.** Moderators can remove any article with a reason. It leaves its page, search, topics, feed, sitemap and images at once, and can be restored.
- **Publishing rights.** Moderators can make an author trusted, send them back to review, or block them. Blocking leaves their published articles up.
- **Emails.** Authors are told when an article is approved, returned, removed or restored.
- **Topics.** Staff can add, rename, reorder and retire topics. A retired topic keeps its articles.

Staff can't review or moderate their own articles, but superusers can. Every decision is in the audit history.

The content rules, terms and privacy pages are in `src/app/(legal)`. Update them when the app stores something new. `CONTACT_EMAIL` is shown on them.

## Access inventory

| Entry point | Access | Data and policy |
| --- | --- | --- |
| `/`, `/articles`, `/topics/[slug]`, `/authors/[handle]`, `/feed.xml` | Public | Published articles and their authors' public profiles only. Filters are validated. |
| `/library` and `src/articles/reader-actions.ts` | Signed in | Only the reader's own saved articles and progress. Limited to 60 changes a minute. |
| `/write` | Public | For guests, a page about how writing here works. Signed in, the person's own articles. |
| `/find` | Public | Search results for the go-to box, from published articles only. |
| `/write/*` (including `/preview`) and `src/articles/actions.ts` | Signed in, with a verified email | Only the person's own articles. Every write rechecks ownership and the article's state in its transaction. Others get 404. |
| `/articles/[slug]`, `/articles/[slug]/[section]` | Public | Published articles only. Drafts and removed articles return 404. Signed-in users also see their own progress. |
| `/diagrams/[hash].svg`, `/images/[id]` | Public | The address can't be guessed. Each sends its own policy that blocks scripts. Images of a removed article return 404, except to moderators. |
| `/api/articles/[articleId]/images` | The article's author | Same-origin uploads, 40 every ten minutes and 100 an article. The content is checked and redrawn. |
| `/account` | Signed in | Only the user's own records. Guests go to sign-in and return afterwards. |
| `/report/[slug]` | Signed in | Published articles only. 10 reports a day. |
| `/rules`, `/terms`, `/privacy` | Public | Fixed text and the contact address. |
| `/sign-in`, `/sign-up`, `/forgot-password`, `/reset-password` | Public | Responses don't reveal whether an account exists. Return links stay inside the app. |
| `/robots.txt`, `/sitemap.xml`, share images and icons | Public | Published articles only. |
| `/api/health` | Public | Whether the app can reach its database, and nothing else. |
| `/api/auth/*` | Public, handled by Better Auth | Origin checks, and rate limits stored in PostgreSQL. |
| `/ops/verify` | Staff | Authenticator setup and codes. Five tries in five minutes. |
| `/ops/reviews/*` | `reviews_view`; deciding needs `reviews_decide` | Submitted versions only, including the article's own history. A decision applies only to the submission the reviewer opened. |
| `/ops/reports`, `/ops/articles/[articleId]` | `articles_moderate` | Open reports with the reporter's email, and articles that are or were published. Remove, restore, dismiss reports, and change publishing rights. |
| `/ops/topics` | `topics_manage` | Add, rename, reorder and retire topics. |
| `/ops/people/*` | `people_view`; deactivating and signing out need `people_manage`; publishing rights need `articles_moderate`; roles and permissions need a superuser | Names, emails, roles, permissions, and the person's published articles. Only superusers can act on staff, and nobody on themselves. |
| `/ops/audit` | `audit_view` | Staff, support and publishing actions, searchable by person, article, action and date. The database rejects edits and deletions. |
| `npm run staff:setup` | Deployment CLI | First superuser and authenticator recovery. No HTTP endpoint. |
| Migrations and seed | Local or deployment CLI | No HTTP endpoint. Synthetic fixtures are for local development and CI. |

The production app sets a per-request Content Security Policy that permits its own assets and nonce-authorized Next.js scripts. New routes are covered by default. The browser suite checks the policy alongside direct access and mobile layout.

## Artwork

The site uses JetBrains Mono for headings, code and controls, and IBM Plex Mono for text to read. Both are self-hosted in `src/fonts` under the SIL Open Font License (`OFL.txt`). Article maps are drawn from their own contents. The share images and icons are drawn in code. The development articles are samples.
