# Task A data and integration contract

## Scope

Task A owns CSV feedback ingestion, privacy filtering, aspect/sentiment/reason extraction, evidence validation, finding consolidation, and staff review. Task B must consume only findings whose `reviewStatus` is `approved`. IPA, survey imports, document retrieval, RAG, and recommendations remain outside Task A.

## Shared taxonomy and enums

The canonical Zod definitions live in `packages/contracts/src/task-a.ts`.

- Sentiment: `positive`, `negative`, `neutral`, `mixed`.
- Strength: `low`, `medium`, `high`.
- Reason type: `satisfaction_driver`, `dissatisfaction_driver`, `neutral_observation`.
- Finding type: `service_strength`, `service_weakness`, `mixed`, `observation`.
- Review status: `pending_review`, `approved`, `rejected`.

The file also owns the ten aspect codes and eleven reason categories. Do not redefine these lists in the web app or worker.

## CSV input

Required headers: `feedback_id`, `question_id`, and `comment_text`. Optional headers: `submitted_at`, `language_hint`. Feedback IDs must be unique within a batch. Source comment text is retained as supplied; privacy-redacted text is only for third-party inference and must not replace the evidence source.

## Evidence rules

An evidence quote is valid only when it is an exact, non-empty substring of the original `commentText`. Character offsets are calculated by Node.js using JavaScript string indexing (UTF-16 code units), never accepted from the model. A quote available only in the redacted outbound text is not proof of a quote in the original source. Invalid evidence must remain marked invalid and must not support a finding.

## Finding references and consolidation

Every finding feedback link must resolve to a record in the same batch, and its feedback ID must match that record. Counts and sentiment distributions are calculated from distinct feedback records, not raw mention counts. Preserve single-feedback findings and minority viewpoints. Proposed aspects are represented by the `other` code plus their explicit proposed label.

## Review and Task B handoff

Staff actions are `approve`, `edit`, or `reject`. An edit must change a title or summary; only approved findings are eligible for downstream Task B consumption. Review history records reviewer, action, previous/new status, note, and changes.

## Versioning and privacy

Pipeline and prompt versions are recorded with analysis metadata. Never commit real student identifiers, private feedback exports, credentials, or `.env` files. Shared schema, Prisma, authentication, and shared AI service changes require coordination with Task B.
