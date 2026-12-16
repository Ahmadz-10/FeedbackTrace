# FeedbackTrace — Consolidated Pre-Split Archive (Mapped to Student 1 / Student 2 Scope)

This branch is the **single consolidated archive** of the former Task A and Task B Node.js development lines. Its implementation predates the new proposal split, so the legacy source is preserved while its research-component ownership is mapped to the current Student 1 / Student 2 scope.

It is a historical snapshot and is not the active development branch. The active project is now on `main`, with:
- `feature/student-1-adaptive-form-generation`
- `feature/student-2-feedback-intelligence`

## What this archive contains

- **Task A / Student Feedback Intelligence predecessor:** the more complete feedback-analysis implementation from `feature/task-a-feedback-intelligence`, including CSV import, asynchronous analysis, aspect/sentiment/reason extraction, evidence validation, consolidation, minority-view preservation, evaluation fixtures, and staff review.
- **Task B / Decision Intelligence predecessor:** the legacy Task B API and contract, IPA calculation, and the former dashboard pages for Service Priorities, University Documents, and Recommendations.
- **Shared platform:** Node.js/TypeScript monorepo, Next.js, NestJS, PostgreSQL/Prisma, Redis/BullMQ, Groq integration, and staff authentication.

The dashboard and API in this branch keep their former Task A / Task B labels and routes because this branch is the historical pre-split application snapshot. Use the following mapping when comparing it with the current proposal:

| Former implementation | Current proposal scope | Treatment in the active project |
|---|---|---|
| Task A feedback import, AI analysis, evidence, consolidation and staff review | **Student 2 — Student Feedback Intelligence** | Core analysis capability is retained and renamed in the active project. |
| Task B IPA / service-priority calculation | No direct equivalent | Out of scope for the new proposal; preserved here only as historical code. |
| Task B documents and recommendations screens | No direct equivalent | Historical design previews only; not part of either current student's deliverables. |
| Student 1 form generation and adaptive follow-up | **Student 1 — Adaptive Feedback Form Generation** | A new component in the active project; it is not the old IPA module and is developed on the Student 1 branch. |

The Task B document and recommendation screens were design previews; they were not a completed RAG or automated policy-recommendation system.

## Archive provenance

This is a Git merge commit with both original development branch heads as parents:
- `feature/task-a-feedback-intelligence`
- `feature/task-b-decision-intelligence`

The merge tree uses the more complete Task A feedback-analysis implementation and retains Task B's dashboard additions and service-quality module. Both original branch tips remain reachable in Git history. This archive is the canonical combined reference for the pre-Student-1/Student-2 version.

## Running this historical version

Use this branch only when you need to reproduce or inspect the previous application version. For current development, use `main`, `feature/student-1-adaptive-form-generation`, and `feature/student-2-feedback-intelligence`. Follow the historical Node.js setup notes in `docs/nodejs/run-locally.md` only when reproducing this archive.
