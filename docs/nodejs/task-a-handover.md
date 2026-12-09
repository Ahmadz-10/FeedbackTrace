# Task A implementation handover

## Branch and boundary

All Task A code changes are committed to `feature/task-a-feedback-intelligence`. No Task A work in this handover is merged into `main` or Task B's development branch.

Task A owns feedback CSV ingestion, privacy filtering, text preprocessing, aspect/sentiment/reason extraction, evidence verification, deterministic finding consolidation, staff review, and the approved-finding export. Task B owns IPA and downstream decision support. Shared contracts and Prisma schema changes must be coordinated before merging.

## Segment completion summary

| Segment | Scope | Implementation |
|---|---|---|
| 02 | Contracts and database | Central Zod taxonomy/status schemas, DTO parity checks, Prisma schema/migration verification, approved Task B contract |
| 03 | Import, validation, preprocessing, privacy | CSV MIME/extension/size/UTF-8 validation, separate normalized text, conservative PII patterns, quality flags and tests |
| 04 | AI extraction | Versioned Groq prompt, prompt fingerprint, strict output schema, aspect-level sentiment/reason handling, proposed-aspect flags |
| 05 | Schema, references, evidence | Original-source quote/offset validation, feedback reference validator, bounded record retry, partial failure handling |
| 06 | Finding consolidation | Reason-aware deterministic grouping, unique respondent counts, minority preservation, verified-excerpt summaries, deterministic finding IDs |
| 07 | Job processing, API, persistence | Atomic worker claims, queueing-state transitions, persisted progress, paginated/searchable APIs, overview counts, retry/failure handling |
| 08 | Dashboard | Server-side list filtering/pagination, batch progress display, queueing polling, presentation components extracted from page state |
| 09 | Evaluation | Sentiment/aspect baselines plus gold-vs-prediction metrics for reason, quote validity/exactness, feedback reference integrity, grouping, singleton and minority retention |
| 10 | Integration and handover | Approved-only Task B export, contract compatibility tests, real Redis queue test, CI evaluation smoke test, synthetic demo package, Laravel migration plan and runbooks |

## Main Task A endpoints

- `GET /api/v1/task-a/overview`
- `POST /api/v1/task-a/batches`
- `GET /api/v1/task-a/batches?page=1&pageSize=10&search=&status=`
- `GET /api/v1/task-a/batches/:id`
- `GET /api/v1/task-a/batches/:id/results`
- `GET /api/v1/task-a/batches/:id/summary`
- `POST /api/v1/task-a/batches/:id/analyze`
- `GET /api/v1/task-a/findings?page=1&pageSize=10&search=&reviewStatus=&aspectCode=`
- `GET /api/v1/task-a/findings/:code`
- `POST /api/v1/task-a/findings/:code/review`
- `GET /api/v1/task-a/findings/approved-export`

All Task A routes require a valid staff JWT. The approved export is a wrapper with `contract`, `count`, and `findings`; only its `findings` array is the Task B contract payload.

## Local verification checklist

1. Pull `feature/task-a-feedback-intelligence` without overwriting local changes.
2. Configure root `.env` and start PostgreSQL/Redis with Docker Compose.
3. Run `npm install`, `npm run db:generate`, `npm run db:deploy`, and `npm run db:seed:staff`.
4. Run API, worker, and web processes in separate terminals.
5. Test CSV import, a completed analysis, partial failure, retry, staff review, and approved export using synthetic/anonymized data.
6. Run `npm test`, `npm run build`, and the synthetic evaluation CLI command in `docs/nodejs/task-a-evaluation.md`.
7. Confirm the shared `reasonType` Prisma migration with the Task B developer before merging.

## Shared migration coordination

Segment 06 adds a nullable `reason_type` column to `consolidated_findings`. The migration is additive, but it changes the shared Prisma schema. Task B should pull the Task A branch or cherry-pick the shared migration/schema changes according to the team's chosen integration strategy. Resolve schema conflicts once, then regenerate Prisma and re-run the database migration/test pipeline. Do not independently create a competing column or edit migration history.

## CI scope and limits

The Node.js CI workflow provisions PostgreSQL and Redis, installs the workspaces, generates Prisma, applies migrations to a fresh PostgreSQL database, builds the workspaces, and runs the API Vitest suite. Segment 10 adds a synthetic evaluation CLI smoke test. CI uses a placeholder Groq key and does not make live Groq requests. Local staff account creation, Docker Desktop, browser interaction, and real provider credentials still require developer verification.

## Privacy and research integrity

The privacy filter is heuristic and cannot guarantee complete PII removal. Never commit real student feedback, credentials, or `.env`. Evaluation fixtures committed to this repository are explicitly synthetic and must not be reported as empirical accuracy results. Final research metrics require a separately approved, anonymized, manually labeled gold dataset and a reproducible prediction export.
