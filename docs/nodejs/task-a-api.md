# Task A API, queue, and persistence guide

All Task A routes are protected by JWT authentication and the staff guard. API base path: `/api/v1/task-a`.

## Batch endpoints

| Method | Path | Purpose |
|---|---|---|
| GET | `/overview` | Counts for workspace overview |
| POST | `/batches` | Import a CSV and queue analysis |
| GET | `/batches?page=1&pageSize=20&search=&status=` | Paginated batch list |
| GET | `/batches/:id` | Batch metadata and counts |
| GET | `/batches/:id/results` | Source records, analysis, evidence, and findings |
| GET | `/batches/:id/summary` | Analysis counts, aspect/sentiment counts, and saved progress |
| POST | `/batches/:id/analyze` | Queue or retry analysis |

Batch list response shape:

```ts
{
  items: Batch[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}
```

Page size is limited to 100. Search matches batch code, title, and source. Optional status filters include `queueing`, `pending`, `processing`, `completed`, `partially_completed`, and `failed`.

## Finding endpoints

| Method | Path | Purpose |
|---|---|---|
| GET | `/findings?page=1&pageSize=20&search=&reviewStatus=&aspectCode=` | Paginated finding list |
| GET | `/findings/:code` | Finding, supporting feedback, evidence, and review history |
| POST | `/findings/:code/review` | Edit, approve, or reject |
| GET | `/findings/approved-export` | Explicit Task B approved-finding contract projection |

Finding search matches finding code, title, summary, and aspect code. Review status and aspect code can be supplied as additional filters. Only the approved export endpoint creates the public Task B DTO; it does not expose raw Prisma models.

## Queue state transitions

The database batch status is authoritative. Queue operations use the following lifecycle:

1. Import persists the batch and original feedback records with status `queueing`, and pre-allocates/saves the intended BullMQ job ID in PostgreSQL before the queue write.
2. A successful queue add changes status to `pending`, unless the worker has already advanced it. Because the job ID is already stored, a crash between Redis enqueue and the status update can be recovered without creating a duplicate job.
3. The worker atomically claims only queueable states as `processing`. A second worker that cannot claim the status exits without analyzing the same batch concurrently. A duplicate delivery for an already completed batch returns an idempotent completed result. Unexpected errors at any point after claim (including progress writes or consolidation validation) mark the batch failed before the error is rethrown.
4. After each record, the worker persists total records, processed records, analyzed/skipped/failed counts, and progress percentage to `FeedbackBatch.stats`.
5. Completion sets `completed`, `partially_completed`, or `failed`, with `finishedAt`, error details, model/prompt metadata, and final counts saved in PostgreSQL.

An API retry first moves the batch into `queueing` using a conditional update and persists its intended job ID before contacting Redis. This prevents two staff requests from creating two retry jobs. A fresh `queueing` claim is treated as in-flight; a claim older than one minute can be recovered if an API process stopped before enqueue or status finalization. If its pre-allocated job is already active, the retry returns the existing job instead of adding another. Queue errors set the batch to `failed` and return an explicit service-unavailable response. A late API update only changes the job ID; it does not overwrite a worker's newer `processing` or terminal status.

BullMQ is still responsible for whole-job retries. Task A also has a bounded record-level model/evidence retry inside the worker. These are separate retry layers.

## Real Redis integration test

The API Vitest suite includes an opt-in BullMQ/Redis integration test for a successful job round-trip and a persisted failed-job state. GitHub Actions enables it with `TASK_A_QUEUE_INTEGRATION=1` while provisioning Redis as a service. To run the same check locally after `docker compose up -d`, use PowerShell:

```powershell
$env:TASK_A_QUEUE_INTEGRATION = "1"
npm test
Remove-Item Env:TASK_A_QUEUE_INTEGRATION
```

Without this opt-in variable, the Redis integration case is skipped so ordinary unit tests can run without a local Redis service. Service orchestration tests still cover duplicate queue claims, retry handling, and partial failures using mocked Prisma/queue dependencies.

## Persistence and restart behavior

Prisma is the only Task A persistence layer. The worker writes analysis records, mentions, evidence, findings, links, and batch progress. The API reads those records back from PostgreSQL. Redis stores queue state and is not the source of truth for batch status or analysis results. Restarting API/worker services does not remove persisted output.

## Error handling and tests

Service tests cover queue add failure, duplicate active jobs, concurrent queue claim, retry after queue failure, not-found and reviewed-batch conflicts, per-record retry, partial record failure, progress writes, concurrent worker claim, transaction rollback, paginated search, and overview counts. The GitHub Actions job provisions PostgreSQL and Redis, applies migrations to a fresh database, builds the workspaces, and runs the API test suite.

For local smoke testing, run Docker Compose, the API, and the background worker. Upload only synthetic/anonymized data until your institution's data-handling approval and Groq configuration are confirmed.
