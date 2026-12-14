# Student 2 — Student Feedback Intelligence API Guide

All feedback-analysis routes are protected by JWT authentication and the staff guard.

**API base path:** `/api/v1/feedback-intelligence`

The API module, source directory, contracts, and UI are now named Student Feedback Intelligence. The analysis engine is owned by Student 2; the handoff is consumed by Student 1.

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
| GET | `/batches/:id/problem-identification` | Approved findings with traceable follow-up target criteria |
| GET | `/batches/:id/follow-up-assessment` | Follow-up response comparison linked to approved initial findings |
| GET | `/batches/:initialBatchId/integrated-assessment/:followUpBatchId` | Cross-batch two-stage coverage and traceability summary |
| POST | `/batches/:id/analyze` | Queue or retry analysis |
| DELETE | `/batches/:id` | Delete a batch and its related analysis |
| GET | `/findings?page=1&pageSize=20&search=&reviewStatus=&aspectCode=` | Paginated findings |
| GET | `/findings/:code` | Finding, source feedback, evidence and review history |
| POST | `/findings/:code/review` | Staff edit, approve or reject |
| POST | `/feedback-records/:id/relationship-review` | Accept, reclassify or reject a follow-up relationship and record staff review history |
| GET | `/findings/approved-for-form-generation` | Approved finding handoff to Student 1 |

Only findings with `reviewStatus = approved` are returned from the handoff endpoint.

## Batch deletion

A staff user can delete any inactive batch, including batches whose findings have already been approved, edited or rejected. Deletion permanently removes the batch's feedback records, analysis results, evidence, consolidated findings and their review history through the database cascade. Approved findings from that batch will no longer be available through the Student 1 handoff endpoint; any follow-up records referring to those findings may consequently appear unlinked or unresolved.

The dashboard displays a warning and asks for confirmation before sending the delete request. A batch in `queueing`, `pending` or `processing` state, or one with a queued/running BullMQ job, remains protected from deletion. Wait for analysis to finish before deleting it.

## CSV import format

Required field: `comment_text`.

Optional fields: `feedback_id`, `question_id`, `question_text`, `diagnostic_dimension`, `submitted_at`, `language_hint`, `response_stage`, `form_id`, `respondent_group`, `respondent_groups`, `respondent_id`, `group_eligible_counts`, `rating_score`, `rating_scale_min`, `rating_scale_max`, and `related_finding_code`. Only `comment_text` is required. Rating values are stored as numeric survey metadata and are never sent to the language model.

Feedback IDs may be generated during import when the CSV contains only comments. Missing question IDs are represented as unavailable. `form_id` accepts `FORM-1`, `FORM-2A`, `FORM-2B`, and `FORM-2C`; `response_stage` accepts `initial` or `follow_up`. Stage is inferred from `form_id` when omitted, and conflicting stage/form combinations are rejected. `respondent_group` accepts the four shared respondent-group codes. When a score is supplied, the scale defaults to 1–5 unless `rating_scale_min` and `rating_scale_max` are provided; scores outside the declared range are rejected. `related_finding_code` is optional and only valid for `follow_up` responses. When supplied, it must refer to an existing staff-approved finding. This allows Form 2A/2B/2C records to be traced back to their initial issue. Responses without this field remain imported and analyzed but appear as unlinked in the follow-up assessment. Batch-level multipart metadata may include `surveyPeriod`, `serviceDomain`, and `taxonomyVersion`. The sample files in `demo/student-2-feedback-intelligence/` illustrate both a full structure and a comments-only structure.

## Queue and persistence

PostgreSQL is the source of truth for batches, original comments, analysis results, evidence, findings, progress and staff review. Redis/BullMQ handles background processing and queue state. Typical batch states are `queueing`, `pending`, `processing`, `completed`, `partially_completed`, and `failed`.

## Two-stage handoff

1. Student 2 analyzes initial Form 1 responses and consolidates findings.
2. Staff reviews the findings through approve, edit or reject.
3. Student 2 identifies issues and proposes respondent-group criteria.
4. Student 1 owns form generation, deterministic respondent eligibility and distribution.
5. Student 1 consumes only approved findings from `GET /api/v1/feedback-intelligence/findings/approved-for-form-generation`.

The approved-finding handoff schema is `approvedFeedbackFindingSchema` in `packages/contracts/src/two-stage-feedback.ts`. Problem Identification also exposes `followUpTargetCriteriaSchema`-compatible criteria through the batch endpoint. Criteria are derived only from approved findings and observed initial-stage respondent-group metadata. Missing group metadata is reported instead of inventing target groups. Rating context is descriptive only; original questionnaire labels determine score meaning. Student 1 must still enforce deterministic eligibility, consent and distribution.

For question-aware follow-up records, supply the exact `question_text` and optional `diagnostic_dimension` (`condition`, `frequency`, `impact`, `reason`, or `resolution_status`). The extraction stores each dimension as `stated` or `not_stated`; stated values require an exact source quote. A pseudonymous `respondent_id` can match the same participant across stages without names, NIMs or emails. `respondent_groups` accepts a semicolon- or pipe-separated list of the four group codes. `group_eligible_counts` is a JSON object in the CSV cell, for example `{"affected_students":120,"potentially_affected_students":60}`; coverage is only calculated when the denominator is supplied and consistent. The dashboard shows all groups, including zero-response groups. It calculates unique respondents, coverage and the fewer-than-five small-sample warning only when pseudonymous respondent IDs are supplied for all relevant responses. Without complete IDs, unique counts and coverage are marked unavailable rather than inferred from feedback-record counts. That threshold is a caution label, not a statistical significance test.

The follow-up analysis proposes one relationship label per linked response: `confirmed`, `expanded`, `contradicted`, `resolved`, `not_confirmed`, or `new`. Relationship labels are provisional and require staff review. Accept/reclassify/reject actions are audited. A positive sentiment alone is never treated as proof of resolution.
The follow-up assessment endpoint compares Form 2 responses linked by `related_finding_code` with the approved initial finding. The integrated assessment endpoint combines an initial batch and a follow-up batch, reports how many follow-up responses link to findings from the selected initial batch, flags criteria with no linked follow-up responses, and lists new aspects. Link coverage is a workflow traceability measure, not an AI accuracy score. It reports per-group sentiment and diagnostic-value distributions, unique respondent counts, optional coverage, small-sample warnings, relationship classifications and review status, supporting evidence IDs, additional aspects, minority views and unlinked/unresolved responses. The integrated assessment retains the initial finding summary and evidence traceability alongside follow-up analysis. These are descriptive signals only: more positive feedback is not proof of resolution, and negative feedback does not establish causation.

## Local run

After configuring the root `.env`, starting Docker Compose and applying database migrations, run these services in separate terminals:

```powershell
npm run dev:api
npm run dev:worker
npm run dev:web
```

The API runs on port 8001 and the web application on port 3000. Use synthetic or authorized, anonymized feedback only; direct identifiers must not be sent to GroqCloud.
