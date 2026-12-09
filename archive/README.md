# Archived / superseded modules

This directory holds code that is no longer in the active two-student scope but is retained for reference. Nothing is deleted from Git history.

## Legacy Task B — Service Quality Decision Intelligence (IPA)

The previous prototype contained deterministic Importance–Performance Analysis and a dashboard mockup for university documents and recommendations. The latest workload replaces this branch of work with Student 1's Adaptive Feedback Form Generation and Student 2's Student Feedback Intelligence.

Files moved to `archive/legacy-task-b-ipa/`:
- IPA request/response contract.
- Task B controller, module, service and unit test.
- Legacy note and migration rationale.

Do not import or register this archive in the active NestJS application. It is reference code only.

## Retained active infrastructure

The following existing components remain in active use:
- Node.js / TypeScript monorepo and workspace scripts.
- Next.js / React dashboard and staff authentication.
- NestJS API, JWT and StaffGuard.
- PostgreSQL / Prisma database and migrations.
- Redis / BullMQ worker processing.
- Shared GroqCloud inference service.
- Feedback import, aspect/sentiment/reason analysis, evidence validation, consolidation, minority-feedback handling and staff review.

## Historical branches

Old task branches and Laravel/Python branches are left untouched as historical snapshots. Do not force-push or delete them as part of this restructure.
