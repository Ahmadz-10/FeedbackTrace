# Legacy Laravel data migration plan

## Current state
The Node.js edition uses PostgreSQL through Prisma. The repository does not include an automatic migration from the previous Laravel/MySQL database. The safe initial path is a controlled re-import from an approved, anonymized CSV export. A direct database migration should be a separate, reviewed project because IDs, user accounts, enums, review history, and evidence offsets can differ.

## Recommended approach: controlled CSV re-import
1. Freeze the source export and record its extraction date, source table/query, and row count.
2. Obtain approval to export and process feedback fields. Remove or mask direct identifiers before creating a migration file.
3. Map the legacy feedback primary key to a stable feedback_id; retain question_id, original comment_text, optional submitted_at, and language_hint if known.
4. Export UTF-8 CSV with required headers feedback_id, question_id, comment_text. Do not reuse legacy DB IDs as PostgreSQL autoincrement IDs.
5. Import into a fresh or designated migration batch. Task A enforces unique feedback_id values within each batch, so split or deduplicate exports deliberately and preserve a documented mapping.
6. Re-run Task A analysis rather than copying unverified model mentions/evidence into the new database. Original text must remain the source of evidence verification.
7. Reconcile source and destination counts by batch and import outcome (analyzed, skipped, failed). Save a migration report containing only aggregate counts and non-sensitive identifiers.
8. Obtain staff sign-off before treating migrated findings as approved. Recomputed findings should begin at pending_review unless a separately approved review-history migration is implemented.

## Field mapping guide
| Legacy concept | PostgreSQL / Task A destination | Notes |
|---|---|---|
| Legacy feedback row primary key | FeedbackRecord.feedbackId | Map to stable external ID string; do not reuse integer PK |
| Question / survey prompt ID | FeedbackRecord.questionId | Preserve as a string |
| Free-text response | FeedbackRecord.commentText | Keep source text unchanged |
| Submitted timestamp | FeedbackRecord.submittedAt | Convert timezone explicitly and validate |
| Cleaned response | FeedbackRecord.normalizedText | Regenerate via Node.js preprocessing |
| Legacy aspect label | FeedbackAspectMention.aspectCode or proposed aspect | Map only through approved taxonomy mapping |
| Legacy sentiment | FeedbackAspectMention.sentiment | Re-validate against current enum |
| Legacy quote | FeedbackEvidence.quote | Re-run exact substring validation against original text |
| Legacy finding | ConsolidatedFinding | Rebuild with current consolidation pipeline |
| Legacy staff review | FindingReview | Requires explicit reviewer identity and event mapping; not copied automatically |

## Direct database migration (only if CSV re-import is unsuitable)
Use a separate versioned migration script with dry-run mode, idempotent external-ID mapping, row-count checks, foreign-key validation, rollback/restore procedure, and audit log. Test on a copy of the legacy database first. Do not alter the source database during migration. Do not manually insert legacy integer IDs into PostgreSQL without checking sequences and referential integrity.

## Cutover and rollback
- Keep Laravel source read-only and backed up until reconciliation and acceptance are complete.
- Import to a separate Node.js database or clearly labeled migration batch.
- Verify counts, null/empty records, duplicate IDs, dates, anonymization, and taxonomy mapping.
- Run analysis and human review in Node.js. Never silently carry over old approvals as current approvals.
- If reconciliation fails, discard the disposable destination batch/database and repeat from the frozen export; do not mutate the source.
- Only switch users to Node.js after the owner accepts counts, permissions, review process, and retention requirements.
