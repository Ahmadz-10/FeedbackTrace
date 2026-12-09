# FeedbackTrace — Archived Task A + Task B Node.js Version

This branch is the **single consolidated archive** of the former Task A and Task B development lines, preserved before the repository was reorganized into Student 1 and Student 2 responsibilities.

It is a historical snapshot and is not the active development branch. The active project is now on `main`, with:
- `feature/student-1-adaptive-form-generation`
- `feature/student-2-feedback-intelligence`

## What this archive contains

- **Task A / Student Feedback Intelligence predecessor:** the more complete feedback-analysis implementation from `feature/task-a-feedback-intelligence`, including CSV import, asynchronous analysis, aspect/sentiment/reason extraction, evidence validation, consolidation, minority-view preservation, evaluation fixtures, and staff review.
- **Task B / Decision Intelligence predecessor:** the legacy Task B API and contract, IPA calculation, and the former dashboard pages for Service Priorities, University Documents, and Recommendations.
- **Shared platform:** Node.js/TypeScript monorepo, Next.js, NestJS, PostgreSQL/Prisma, Redis/BullMQ, Groq integration, and staff authentication.

The dashboard and API in this branch use the old Task A / Task B naming and routes. Their presence is intentional because this branch preserves the earlier project version. The Task B documents and recommendation screens were design previews; they were not a completed RAG or automated policy-recommendation system.

## Archive provenance

This is a Git merge commit with both original development branch heads as parents:
- `feature/task-a-feedback-intelligence`
- `feature/task-b-decision-intelligence`

The merge tree uses the more complete Task A feedback-analysis implementation and retains Task B's dashboard additions and service-quality module. Both original branch tips remain reachable in Git history. This archive is the canonical combined reference for the pre-Student-1/Student-2 version.

## Running this historical version

Use the code and documentation in this branch only when you need to reproduce or inspect the older Task A / Task B version. Follow the historical Node.js setup notes in `docs/nodejs/run-locally.md`. Do not use this branch for new capstone development.
