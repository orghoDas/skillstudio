# Deploying SkillStudio

The app runs on Vercel with a hosted PostgreSQL database. Email goes through Mailjet, and Google sign-in is optional. Images in articles are kept in Vercel Blob.

Keep passwords and keys in the host's settings or a password manager, never in the repository.

## First launch

### 1. Database

Create an empty PostgreSQL 16 or later database, in the same region as the app. Use one role that owns the tables and runs migrations, and a second, limited role for the app.

Create the app's role with a strong password. On Neon, do this in the SQL editor, because roles made in the console get broader rights.

```sql
CREATE ROLE skillstudio_app LOGIN PASSWORD '<generated password>';
```

There are two connection links:

| Setting | Role | Connection | Used by |
| --- | --- | --- | --- |
| `DATABASE_URL` | `skillstudio_app` | Pooled | The app |
| `DATABASE_MIGRATION_URL` | The owner | Direct | Migrations and backups, from your computer |

End both with `sslmode=verify-full`, for example `?sslmode=verify-full`. With `sslmode=require` the app encrypts the connection but doesn't check it is talking to the right server.

Run the migrations from `web/`. `read -rs` waits for you to paste the link and keeps it out of your shell history.

```sh
npm ci
read -rs DATABASE_MIGRATION_URL && export DATABASE_MIGRATION_URL
npm run db:migrate
```

Then, as the owner, give the app its access. The last statement covers tables added by later migrations.

```sql
GRANT USAGE ON SCHEMA public TO skillstudio_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO skillstudio_app;
REVOKE UPDATE, DELETE ON audit_events FROM skillstudio_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO skillstudio_app;
```

The migrations add a first list of topics, which staff can change later. Don't run `npm run db:seed`, which loads sample articles for development.

**Upgrading a database from the course version:** migration `0013_remove_courses` deletes every course, enrollment, result and certificate, and makes everyone except superusers a member. Back up first. The course version of the app can't run afterwards, so it can't be rolled back to.

### 2. Email and Google

- **Mailjet:** verify the sending domain, including its SPF and DKIM records, and create an API key.
- **Google:** create an OAuth client of type Web application, with `https://<domain>/api/auth/callback/google` as its redirect URI. Publish the consent screen so people outside your test list can sign in.

### 3. Vercel

Import the repository, set the root directory to `web`, and choose Node.js 22 or later. Set the function region to the database's region. Add these settings for the **Production** environment only:

| Setting | Value |
| --- | --- |
| `DATABASE_URL` | The app role's pooled link |
| `BETTER_AUTH_URL` | `https://<domain>`, with no slash at the end. Emails, the feed and share links use it. |
| `BETTER_AUTH_SECRET` | Output of `openssl rand -base64 32`. Keep a copy: changing it signs everyone out and resets staff authenticators. |
| `MAILJET_API_KEY`, `MAILJET_SECRET_KEY` | From Mailjet |
| `EMAIL_FROM` | An address on the verified domain |
| `CONTACT_EMAIL` | An address you read. It is shown on the rules, terms and privacy pages. |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | From Google. Leave both out to hide Google sign-in. |

Don't add `DATABASE_MIGRATION_URL`, since the app doesn't need it. If you use preview deployments, give them their own database and secret.

Under Storage, create a **Blob** store with **private** access and connect it to the project for Production. Vercel adds the settings the app needs. Images reach readers only through the app, which stops serving them when their article is removed.

Under Settings > Environments > Production, turn off **Auto-assign Custom Production Domains**. A new build then waits until you promote it, which leaves time to run migrations first. Its own URL already uses the live database, so be careful what you try there.

### 4. First superuser

Promote the deployment, sign up on the live site, and verify the email. Then, from `web/`:

```sh
read -rs DATABASE_URL && export DATABASE_URL
npm run staff:setup -- you@example.com
```

Open `/ops`, set up the authenticator, and store the recovery codes somewhere safe. Add a second superuser soon, so one lost phone doesn't lock everyone out.

### 5. Check the live site

- [ ] `/api/health` returns `{"status":"ok"}`. Point an uptime monitor at it. It returns 503 when the database can't be reached.
- [ ] Sign-up and password reset emails arrive, and not in spam. Their links open the live domain.
- [ ] Google sign-in works for a new person, and for someone who already has a verified account with that address.
- [ ] A new account can write an article with an uploaded image and a diagram, and submit it. A reviewer can publish it, and the author gets the email.
- [ ] A signed-out reader can open the article, its image and its diagram, and find it by searching.
- [ ] A reader can report it. A moderator can remove it, and its page and image then return 404.
- [ ] An ordinary member gets a 404 from `/ops`.
- [ ] You have read `/rules`, `/terms` and `/privacy`, a lawyer has checked them, and they show your contact address.

## Each release

1. Wait for the GitHub checks to pass.
2. If `drizzle/` changed, back up the database, then run `npm run db:migrate` with the owner's direct link.
3. Promote the new deployment.
4. Check `/api/health`, sign in, and open an article.

Between steps 2 and 3 the old version runs on the new tables, and it does again after a rollback. Migrations must therefore keep working with the previous version. Add columns and tables first, and remove old ones in a later release, once nothing uses them.

## Backups

A database backup doesn't include the images in the Blob store. See [Images](#images).

Turn on the database host's automatic backups, and check how far back your plan can restore. Also keep a copy somewhere else, such as before each migration. Use a `pg_dump` at least as new as the server. `PGSSLROOTCERT=system` lets it check the server's certificate. Set it this way rather than in the link, because the app can't use links that contain it.

```sh
PGSSLROOTCERT=system pg_dump --format=custom --no-owner --no-privileges --file=skillstudio.dump "$DATABASE_MIGRATION_URL"
```

The file holds names, email addresses and password hashes, so store it encrypted. Authenticator secrets and Google tokens in it can only be read with the same `BETTER_AUTH_SECRET`, so back that up separately.

### Images

Copy the images out of the Blob store right after each database backup. From `web/`, with the app's `DATABASE_URL` and the store's read-write token:

```sh
read -rs DATABASE_URL && export DATABASE_URL
read -rs BLOB_READ_WRITE_TOKEN && export BLOB_READ_WRITE_TOKEN
IMAGE_FOLDER= npm run images -- save <backup folder>
```

It copies only what isn't in the folder yet, and names any image it can't find. The empty `IMAGE_FOLDER` makes it use the Blob store even if your `.env` names a local folder.

### Restore

Restore into a new, empty database. The damaged one stays available until you know the copy is good.

```sh
read -rs RESTORE_URL
PGSSLROOTCERT=system pg_restore --no-owner --no-privileges --exit-on-error --single-transaction --dbname="$RESTORE_URL" skillstudio.dump
```

1. Run the four access statements from [Database](#1-database) on the new database. If it is on another server, create the app role there first.
2. Compare a few row counts with what you expect, such as `users`, `articles` and `article_sections`.
3. If images were lost too, run `npm run images -- restore <backup folder>` with the same settings, pointed at the new database and store.
4. Change `DATABASE_URL` in Vercel, redeploy, and check `/api/health`.

Anything saved after the backup is lost. Practice this once before launch and a few times a year.

## Roll back a release

On the project's overview in Vercel, choose **Instant Rollback** and the last good deployment. It needs no build. The free plan can only go back to the previous deployment.

- **Leave the database as it is.** The previous version runs on the newer tables, and undoing a migration by hand risks losing data. Fix problems with a new migration.
- **Settings don't change.** An older deployment uses the settings it was built with. If a password has changed since, redeploy that version instead.
- **Afterwards,** promote a fixed build to go forward again. That also turns automatic domain assignment back on, so switch it off again.

Restore a backup only when data is damaged, not to undo a code change.

## When something is wrong

| What you see | Where to look |
| --- | --- |
| `/api/health` returns 503 | The log line `Health check failed` gives the reason. Check the database's status and `DATABASE_URL`. |
| `permission denied for table …` | Run the four access statements again. |
| Emails don't arrive | The log line `Email failed` gives Mailjet's response. Check the keys and that `EMAIL_FROM` is verified. |
| Sign-in fails with an origin error | `BETTER_AUTH_URL` must match the address people use, including `www`. |
| A password or key has leaked | Replace it at the provider, update Vercel, and redeploy. |
