# Student 2 — Student Feedback Intelligence API Guide

All feedback-analysis routes are protected by JWT authentication and the staff guard.

**API base path:** `/api/v1/feedback-intelligence`

The existing implementation is retained internally under `apps/api/src/task-a/` for compatibility. That is an internal source-directory name only; new modules and documentation use Student Feedback Intelligence terminology.

## Endpoints

| Method | Path | Purpose |
|---|---|---|
| GET | `/health` | Service health |
| GET | `/overview` | Workspace summary counts |
| POST | `/batches` | Import CSV and queue analysis |
| GET | `/batches?page=1&pageSize=20&search=&status=` | Paginated batch listing |
| GET | `/batches/:id` | Batch metadata and counts |
| GET | `/batches/:id/results` | Source responses, analysis, evidence and findings |
| GET | `/batches/:id/summary` | Processing counts and progress |
| POST | `/batches/:id/analyze` | Queue or retry analysis |
| DELETE | `/batches/:id` | Delete a batch and its related analysis |
| GET | `/findings?page=1&pageSize=20&search=&reviewStatus=&aspectCode=` | Paginated findings |
| GET | `/findings/:code` | Finding, source feedback, evidence and review history |
| POST | `/findings/:code/review` | Staff edit, approve or reject |
| GET | `/findings/approved-for-form-generation` | Approved finding handoff to Student 1 |

Only findings with `reviewStatus = approved` are returned from the handoff endpoint.

## CSV import format

Required field: `comment_text`.

Optional fields: `feedback_id`, `question_id`, `submitted_at`, and `language_hint`.

Feedback IDs may be generated during import when the CSV contains only comments. Missing question IDs are represented as unavailable. The sample files in `demo/student-2-feedback-intelligence/` illustrate both a full structure and a comments-only structure.

## Queue and persistence

PostgreSQL is the source of truth for batches, original comments, analysis results, evidence, findings, progress and staff review. Redis/BullMQ handles background processing and queue state. Typical batch states are `queueing`, `pending`, `processing`, `completed`, `partially_completed`, and `failed`.

## Two-stage handoff

1. Student 2 analyzes initial Form 1 responses and consolidates findings.
2. Staff reviews the findings through approve, edit or reject.
3. Student 2 identifies issues and proposes respondent-group criteria.
4. Student 1 owns form generation, deterministic respondent eligibility and distribution.
5. Student 1 consumes only approved findings from `GET /api/v1/feedback-intelligence/findings/approved-for-form-generation`.

The shared handoff schema is `approvedFeedbackFindingSchema` in `packages/contracts/src/two-stage-feedback.ts`.

## Local run

After configuring the root `.env`, starting Docker Compose and applying database migrations, run these services in separate terminals:

```powershell
npm run dev:api
npm run dev:worker
npm run dev:web
```

The API runs on port 8001 and the web application on port 3000. Use synthetic or authorized, anonymized feedback only; direct identifiers must not be sent to GroqCloud.
