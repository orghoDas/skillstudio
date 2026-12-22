# SkillStudio

A place to take free courses. Learners work through lessons and quizzes, pass a final exam, and earn a certificate anyone can verify. Instructors write courses in a studio, and staff review them before they are published.

The whole app, pages and server alike, is in [`web/`](web/README.md): Next.js and TypeScript with PostgreSQL and Drizzle. Start there to run it.

- [web/README.md](web/README.md): setup, tests, accounts, staff access, and who can open what
- [web/DEPLOYMENT.md](web/DEPLOYMENT.md): first launch, releases, backups and rollback
- [web/DESIGN.md](web/DESIGN.md): the visual design

The Django version was removed on 2026-12-22. Its last state is commit `6d45b80`. The audit of it, with the decisions made along the way, was removed later and can be read with `git show f1d6b7d:AUDIT_REPORT.md`.
