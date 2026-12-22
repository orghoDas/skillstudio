# SkillStudio

A place to teach through articles. People pick a topic and explain it in sections, with diagrams, code and math, and anyone can read for free. Staff review an author's first article. After that the author publishes directly.

The whole app, pages and server alike, is in [`web/`](web/README.md): Next.js and TypeScript with PostgreSQL and Drizzle. Start there to run it.

- [web/README.md](web/README.md): setup, tests, accounts, staff access, and who can open what
- [web/DEPLOYMENT.md](web/DEPLOYMENT.md): first launch, releases, backups and rollback
- [web/DESIGN.md](web/DESIGN.md): the visual design

The Django version was removed on 2026-12-22. Its last state is commit `6d45b80`. The audit of it, with the decisions made along the way, was removed later and can be read with `git show f1d6b7d:AUDIT_REPORT.md`.

Until 2026-12-22 this was a course site. Its last state is commit `d2ba848`.
