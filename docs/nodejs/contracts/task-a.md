# Task A data and integration contract

## Scope

Task A owns CSV feedback ingestion, privacy filtering, aspect/sentiment/reason extraction, evidence validation, finding consolidation, and staff review. Task B must consume only findings whose `reviewStatus` is `approved`. IPA, survey imports, document retrieval, RAG, and recommendations remain outside Task A.

## Canonical schemas and versions

The canonical Zod definitions live in `packages/contracts/src/task-a.ts`. Import them from `@feedbacktrace/contracts`; do not create duplicate frontend, worker, or API taxonomies.

- `TASK_A_SCHEMA_VERSION`: `1.0`
- `TASK_A_PROMPT_VERSION`: `extraction_v2`
- `TASK_A_PIPELINE_VERSION`: `task-a-node-1.1.0`

Every analysis record and batch metadata must record the schema, prompt, and pipeline versions used. Bump the relevant version when a change alters the output contract or extraction behavior.

## Taxonomy and status enums

- Sentiment: `positive`, `negative`, `neutral`, `mixed`.
- Sentiment strength: `low`, `medium`, `high`.
- Reason type: `satisfaction_driver`, `dissatisfaction_driver`, `neutral_observation`.
- Finding type: `service_strength`, `service_weakness`, `mixed`, `observation`.
- Review status: `pending_review`, `approved`, `rejected`.
- Batch status: `queueing`, `pending`, `processing`, `completed`, `partially_completed`, `failed`.
- Feedback analysis status: `analyzed`, `skipped`, `failed`.

The taxonomy contains ten aspect codes and eleven reason categories. An unknown aspect may be retained as a proposed label only when the import option enables proposed aspects; it is persisted using aspect code `other` and its explicit proposed label. Unknown reason categories are normalized to `other_reason` by the analysis pipeline and must carry a quality flag.

## CSV input

Required headers: `feedback_id`, `question_id`, and `comment_text`. Optional headers: `submitted_at`, `language_hint`. Feedback IDs must be unique within a batch. Identifier fields are limited to 100 characters, comments to 20,000 characters, language hints to 20 characters, and a batch to 5,000 records. Empty comments are allowed through ingestion so they can be persisted as skipped records with quality flags. Source comment text is retained as supplied; privacy-redacted text is only for third-party inference and must not replace the evidence source.

## Import batch request

`importBatchSchema` validates the optional multipart metadata:

| Field | Type | Rule |
|---|---|---|
| `title` | string | Maximum 255 characters |
| `source` | string | Maximum 100 characters |
| `allowProposedAspects` | boolean | Optional |
| `maxAspectsPerFeedback` | integer | 1–10, optional |

NestJS DTOs transform form-data values before validation. Boolean form values accept only `true` or `false`; malformed strings must fail validation rather than silently becoming false.

## Batch progress and list APIs

The API persists a short-lived `queueing` state while a CSV is being added to BullMQ. The worker advances it to `processing`; the batch then becomes `completed`, `partially_completed`, or `failed`. Progress is stored in the JSON `FeedbackBatch.stats` field, including total/processed/analyzed/skipped/failed record counts and `progressPercent`. The summary endpoint returns this persisted snapshot as `progress`.

Batch and finding list APIs return a page envelope (`items`, `page`, `pageSize`, `total`, `totalPages`) and support server-side search/status filters. The Task A controller also exposes aggregate workspace counts at `GET /api/v1/task-a/overview`.

## Review request

`taskAReviewSchema` and `ReviewFindingDto` accept:

- `approve`: may include an optional note, but no title or summary changes.
- `reject`: may include an optional note, but no title or summary changes.
- `edit`: must change at least one non-empty `issueTitle` (maximum 255 characters) or `issueSummary` (maximum 2,000 characters). An edit keeps the finding in `pending_review`; approval is a separate action.

Review history records reviewer, action, previous/new status, note, and changes.

## Upload, encoding, preprocessing, and privacy

CSV uploads accept a `.csv` filename and a supported CSV MIME type and are limited to 10 MiB. The import boundary also checks the byte limit and decodes UTF-8 strictly; invalid byte sequences, malformed CSV, inconsistent columns, duplicate headers, missing required headers, duplicate feedback IDs, invalid dates, and over-limit records are rejected with an explicit import error.

The original parsed comment is saved unchanged in `FeedbackRecord.commentText`. A separate `normalizedText` copy is created for future analytics/search: NFC Unicode normalization, BOM removal, CRLF normalization, horizontal whitespace collapse, and outer whitespace trimming. Normalized character positions are not evidence positions. The LLM evidence workflow continues to use the original `commentText`, and offsets always refer to that original field.

Privacy filtering is length-preserving for matched patterns and runs before external Groq inference. It currently covers email addresses, explicitly labelled names, labelled student/national identifiers, 16-digit national identifiers, Indonesian mobile numbers, and HTTP(S) URLs. This is heuristic redaction, not exhaustive PII detection; staff must not treat it as a guarantee that all personal data has been removed.

## Evidence rules

An evidence quote is valid only when it is an exact, non-empty substring of the original `commentText`. Character offsets are calculated by Node.js using JavaScript string indexing (UTF-16 code units), never accepted from the model. A quote available only in the redacted outbound text is not proof of a quote in the original source. Invalid evidence must remain marked invalid and must not support a finding. Duplicate, empty, missing, and redaction-only quotes are tested separately.

## Local analysis retry and partial failures

A feedback record receives up to two local analysis attempts for transient provider errors, malformed/empty model output, schema failures, or invalid/missing evidence. Evidence failures trigger a second attempt; if the second attempt still returns invalid evidence, the analysis and invalid evidence are persisted with quality flags, but those mentions do not support a consolidated finding. If the second attempt fails entirely, that feedback record is saved with analysis status `failed`. This per-record retry is separate from BullMQ's whole-batch retry/backoff configuration. Batches with a mixture of successful, skipped, and failed records finish as `partially_completed`.

## Finding references and consolidation

Every finding feedback link must resolve to a record in the same batch, and its feedback ID must match that record. Grouping identity includes aspect identity/proposed label, reason type, and reason category. Counts and sentiment distributions are calculated from distinct feedback records, not raw mention counts. Preserve single-feedback findings and minority viewpoints across separate reason groups for the same aspect. Proposed aspects are represented by the `other` code plus their explicit proposed label. A deterministic finding code is derived from the batch ID, aspect identity/proposed label, reason type, and reason category so a retry of the same batch does not create an alternate identity for the same group. The nullable `reasonType` column was added through an additive Prisma migration; coordinate this shared schema migration with the Task B developer before merging.

## Task B approved-finding payload

The Task A export projection is validated by `taskAApprovedFindingSchema` and is compatible with Task B's `approvedFindingSchema`:

```ts
{
  findingId: string;
  reviewStatus: 'approved';
  aspectCode: string;
  issueTitle: string;
  issueSummary: string;
  uniqueFeedbackCount: number;
  sentimentDistribution: Record<string, number>;
}
```

Only records with `reviewStatus === 'approved'` may be projected into this payload. Task A exposes this projection at `GET /api/v1/task-a/findings/approved-export`, wrapped as `{ contract, count, findings }`. Task B should consume the `findings` array (its validation endpoint accepts an array) and must not consume pending or rejected findings. Keep the contract aligned with `packages/contracts/src/task-b.ts`; coordinate changes to shared contracts with the Task B developer.

## Database and migration

Prisma models and the initial PostgreSQL migration are maintained in `packages/database/prisma/`. The repository CI runs Prisma client generation and applies migrations to a newly provisioned PostgreSQL 17 service before building and testing. Developers should also verify `npm run db:deploy` against a disposable empty local database before release; never reset a database containing real feedback to perform this check.

## Contract tests

`apps/api/src/task-a/task-a-contracts.spec.ts` verifies taxonomy cardinality/uniqueness, CSV schema boundaries, import options, batch/analysis statuses, review cross-field validation, and compatibility of the Task A approved payload with Task B. DTO tests separately verify class-transformer and class-validator behavior for multipart requests.

## Versioning and privacy

Never commit real student identifiers, private feedback exports, credentials, or `.env` files. Privacy redaction is heuristic and is not guaranteed to detect every personally identifying value. Shared schema, Prisma, authentication, and shared AI service changes require coordination with Task B.
