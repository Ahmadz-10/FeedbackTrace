# Student 2 — Student Feedback Intelligence

**Research component:** Sistem Pengelolaan Umpan Balik untuk Quality Assurance yang Berkesinambungan: Komponen Analisis dan Penilaian Umpan Balik Berbasis Kecerdasan Buatan.

**Branch:** `feature/student-2-feedback-intelligence`

## Latest progress update — live development batch tested

The actual Groq-powered Student 2 analysis pipeline has now been run locally against the 25 adjudicated development comments. The observed batch completed with **25/25 analyzed, 0 failed/skipped, and 14 consolidated findings**. A manual spot-check of the three records visible in the supplied screenshots (S2-SYN-101 to S2-SYN-103) matched the reference aspect, sentiment, reason and evidence annotations. A database-to-JSONL prediction exporter has been implemented and used to compare all 25 live predictions with the adjudicated gold annotations. The prediction and gold files matched exactly by feedback ID and original source text. Pipeline results: sentiment 25/25 exact, reason labels 25/25 exact, aspect sets 21/25 exact (micro F1 91.8%), and evidence quotes 18/29 exact with all 29/29 quotes valid source excerpts.

The follow-up assessment reported all 25 responses as unlinked. This is expected because the development extraction-test CSV intentionally left `related_finding_code` blank; it tested analysis extraction, not Form 1-to-Form 2 linkage.

## Follow-up intelligence expansion — v7 implementation

**Implementation status: code committed to the Student 2 branch; local build, migration and test execution still need to be run.**

- **Question-aware extraction:** CSV records can carry exact `question_text` and an optional diagnostic dimension. Follow-up analysis extracts condition, frequency, impact, reason and resolution status with explicit `stated` / `not_stated` values. Stated values require source quotes; absent or unverified evidence is flagged for staff attention.
- **Finding relationship classification:** linked follow-up comments receive one of six provisional labels: `confirmed`, `expanded`, `contradicted`, `resolved`, `not_confirmed` or `new`. A positive sentiment cannot establish resolution. Staff can accept, reject or reclassify each result, with review history persisted.
- **Group-impact refinement:** CSV import accepts multiple groups, optional pseudonymous respondent IDs and optional eligible/invited denominators. The assessment reports all four cohorts including zero-response groups, verified unique respondent counts, response coverage only when complete pseudonymous IDs and consistent eligible denominators are available, small-sample warnings and group-level diagnostic value distributions.
- **Integrated QA assessment:** the existing cross-batch endpoint enriches each compared finding with original issue context, follow-up criteria, initial and follow-up evidence references, group comparisons, minority views, diagnostic summaries and relationship review status.
- **Compatibility:** all new CSV fields remain optional. Existing comments-only and Form 1 imports continue to use the original aspect/sentiment/reason/evidence pipeline; the existing Form 1 prompt is not given follow-up diagnostic context unless follow-up metadata is present.

**Pending verification:** regenerate Prisma Client, apply the new migration to a development database, run API tests and web/API builds, manually verify a complete Form 1 → approved finding → Form 2 run, and repeat the live evaluation with prompt v7. The prior 25-record measurements above are from the earlier extraction baseline and must not be attributed to v7. The sample-size warning threshold (fewer than five unique respondents) is a descriptive caution, not a significance test. No institutional conclusions should be drawn from synthetic data.
## Progress at repository restructure

<badge>Existing analysis foundation available · two-stage expansion still required</badge>

The repository contains a Node.js feedback-analysis engine with CSV import, privacy filtering, Groq-based aspect/sentiment/reason extraction, evidence/reference validation, deterministic consolidation, minority-view handling, staff review, synthetic evaluation fixtures, baseline utilities and a bilingual staff dashboard. Student 2 now also has deterministic Problem Identification, approved-finding follow-up links, follow-up group comparison and a cross-batch two-stage assessment view. Remaining work includes a larger human-annotated training/held-out evaluation set, a repeat live evaluation of v7, target-criteria review and direct Student 1 integration, plus a verified end-to-end Form 1-to-Form 2 run. A passing code build is not equivalent to validated research performance.

## Segment checklist

### Segment 1 — Dataset and Analysis Preparation
**Status: Automated dataset verification passed; annotation materials and human validation deferred to final evaluation**

- [x] Initial aspect and reason taxonomies exist in the shared contracts.
- [x] Sentiment labels include positive, negative, neutral and mixed.
- [x] Synthetic evaluation fixtures exist.
- [x] Prepare a 150-record Indonesian synthetic dataset (100 initial, 50 follow-up) for pipeline development; expand to 150–300 distinct comments after annotation review.
- [x] Create the annotation guide and two-annotator workbook; the guide is in the repository and the adjudicated development workbook has been used to produce the 25-row gold file.
- [x] Produce adjudicated development ground-truth labels for 25 records; training and held-out test gold labels remain outstanding.
- [x] Double-annotate and adjudicate the 25-record development subset; annotate training and held-out test subsets before formal research evaluation.
- [x] Add train/development/test splits (100/25/25) and a respondent-disjoint split manifest with a validator.
- [ ] Keep real student data out of Git and use it only with permission and anonymization.

**Automated verification passed:** 150 rows, 100/25/25 split, 100 initial + 50 follow-up records, unique feedback/respondent IDs, no split leakage, valid stage/form values, valid taxonomy codes and source-backed evidence quotations. The 25-record development subset has two-annotator adjudicated labels and a gold JSONL file. The wider synthetic training/test labels remain provisional; synthetic adjudicated results are development diagnostics, not evidence of real UMB performance.

### Segment 2 — Initial Feedback Intelligence
**Status: Core pipeline and automated regression tests implemented; live Groq run and full 25-record comparison completed; prompt refinement is awaiting a repeat live evaluation**

- [x] CSV import accepts comment text and can generate missing feedback IDs.
- [x] Preprocessing preserves source text; privacy filtering runs before LLM submission.
- [x] Groq-based aspect extraction, aspect-level sentiment and reason extraction are implemented.
- [x] Batch jobs are processed using BullMQ.
- [x] Bind response metadata to stage, form ID, respondent group, survey period, service domain and taxonomy version.
- [x] Extend CSV and orchestration regression tests for rating ranges, alternate scales, stage/form consistency, respondent-group codes, metadata persistence and separation of rating values from text-model input. Existing analysis tests cover multi-aspect, mixed/neutral output, empty text and unknown aspects.
- [ ] Expand edge-case evaluation with a human-annotated development set, including negation and informal language.
- [x] Persist optional rating scores and scale bounds alongside comments; display record ratings, rated-response count and normalized mean in batch details; keep numeric ratings out of LLM text payloads.
- [x] Run and persist a live Groq analysis batch for the 25 adjudicated development records (25 analyzed, 0 failed/skipped); full comparison against all gold labels remains pending.

**Verification note:** API-level tests cover metadata persistence and rating isolation from the LLM input. The web form submits survey period and service domain, explains stage/form/group metadata, and labels normalized ratings as scale positions rather than satisfaction percentages. The live prediction comparison found 25/25 exact overall sentiment and reason matches, 21/25 exact aspect-set matches, and 18/29 exact evidence quote matches (29/29 valid source excerpts). Those historical measurements were produced by the earlier prompt baseline. Prompt v7 retains the aspect/evidence refinements and adds question-aware follow-up diagnostics and relationship labels; a new live batch is required to evaluate v7. CI for the latest prompt commits has not yet been confirmed.

**Acceptance:** each initial comment produces schema-valid aspect mentions with reason and evidence metadata; skipped/failed records are visible and do not disappear silently. Rating metadata is stored and shown separately from model-generated text analysis. Human-annotated reliability evaluation remains outstanding.

### Segment 3 — Consolidation and Evidence Traceability
**Status: Core grouping, source validation, minority preservation and edge-case unit tests implemented; annotated-data comparison deferred**

- [x] Exact evidence quotes are checked against original comments.
- [x] Feedback references are checked against the source batch.
- [x] Deterministic finding grouping/aggregation and minority-view preservation exist.
- [x] Staff can approve, edit or reject findings with review history.
- [ ] Verify unique respondent counts and sentiment distributions against ground truth.
- [x] Add tests for paraphrases sharing taxonomy identity, similar issues with different reason categories, and contradictory mentions from one feedback record.
- [x] Preserve single-feedback findings and flag `singleFeedbackSupport`; retain alternative sentiment views.
- [x] Add repeatable coverage for invalid evidence exclusion, generated/missing IDs, duplicate mentions without inflated support, and contradictory sentiment handling.
- [x] Publish only staff-approved findings through the existing shared form-generation endpoint.

**Acceptance:** every accepted finding has at least one verified source quote and valid source reference; counts are computed by application code; minority feedback is retained; review history is auditable.

### Segment 4 — Problem Identification
**Status: Deterministic API output and staff-facing batch detail panel implemented; Student 1 integration remains**

- [x] Include declared rating context alongside approved comment-derived aspect, sentiment and reason findings; rating meaning/direction is not inferred.
- [x] Identify weaknesses and mixed findings for follow-up based on finding type and supporting records, not frequency alone.
- [x] Distinguish service strengths, weaknesses, mixed experiences and observations in the structured output.
- [x] Generate structured follow-up target criteria from approved findings when group metadata is available.
- [x] Derive target groups only from observed initial-response respondent-group metadata; do not invent missing groups.
- [x] Attach source finding IDs, verified evidence IDs, source feedback IDs, group counts and rationale to each available target criterion.
- [ ] Add a dedicated staff review surface and integration test for the target-criteria handoff to Student 1; Student 1 must continue to apply deterministic eligibility and consent rules.

**Current output:** `GET /api/v1/feedback-intelligence/batches/:id/problem-identification` returns approved finding summaries and traceable target criteria. Findings without respondent-group metadata are explicitly marked and receive no fabricated target groups. The batch detail panel displays approved findings, proposed target groups, rationale, and source/evidence references. Target criteria are read-only suggestions derived from already approved findings; Student 1 handoff testing and deterministic eligibility integration remain outstanding.

### Segment 5 — Detailed Feedback Intelligence
**Status: Follow-up linkage, shared analysis pipeline, group comparison and additional-aspect visibility implemented; richer question-aware extraction remains**

- [x] Ingest responses from Form 2A/2B/2C with stage, form, optional approved initial finding reference and respondent-group metadata.
- [x] Reuse the same initial aspect/sentiment/reason/evidence analysis pipeline for follow-up records.
- [ ] Extend question-aware extraction for specific condition, frequency, impact and explicit resolution status. Current outputs reuse general aspect/sentiment/reason extraction and do not infer details absent from the comment.
- [x] Compare follow-up sentiment distributions and response counts by the four respondent groups without exposing respondent identity.
- [x] Link follow-up records to existing staff-approved initial findings using optional `related_finding_code`; return original finding, source feedback IDs and verified evidence IDs.
- [x] Report more-positive, issue-persists or mixed/inconclusive follow-up signals, and retain unlinked or unresolved references. These signals are descriptive and do not prove resolution or causation.
- [x] Preserve additional aspects emerging in follow-up comments in the comparison output; existing consolidation continues to retain single-feedback and minority views.

**Current output:** `GET /api/v1/feedback-intelligence/batches/:id/follow-up-assessment` compares follow-up records linked by `related_finding_code` with approved initial findings. Links are validated at import. Responses without a link remain visible and are reported separately. The current comparison is descriptive; stronger question-specific diagnostic extraction and Student 1 form-to-finding linking remain outstanding.

### Segment 6 — Integrated Assessment and Evaluation
**Status: Cross-batch assessment, actual Groq development batch and 25-record quantitative comparison completed; broader evaluation and end-to-end demonstration remain**

- [x] Initial analysis and finding review UI exists.
- [x] Baseline/evaluation utilities and synthetic test fixtures exist.
- [x] Run the actual Groq analysis on the 25 adjudicated development feedback rows; observed 25 analyzed, 0 failed/skipped and 14 consolidated findings.
- [x] Add a cross-batch assessment endpoint that combines an initial batch with a follow-up batch and reports traceability/link coverage. Full demo execution with approved real pipeline output remains pending.
- [x] Reuse existing aspect/sentiment/reason/evidence/consolidation metric utilities; add descriptive two-stage measures for follow-up link coverage, unlinked responses, unmatched initial criteria and newly observed aspects. These are workflow diagnostics, not model accuracy metrics.
- [ ] Evaluate the quality of problem identification and target criteria with domain experts.
- [ ] Evaluate usefulness of the integrated QA assessment with staff/evaluators.
- [ ] Report error analysis and confidence limitations; do not present model confidence as calibrated truth.
- [x] Keep initial finding handoff restricted to approved findings and document the target-criteria/follow-up contracts for Student 1.
- [x] Implement the database-to-JSONL exporter, with exact gold ID/text matching and support for multi-finding membership.\n- [x] Run the exporter on the completed local development batch and compare all 25 records against adjudicated gold.
- [ ] Produce reproducible final evaluation report and demo scenarios.

**Current integration:** `GET /api/v1/feedback-intelligence/batches/:initialBatchId/integrated-assessment/:followUpBatchId` and the dashboard selector summarize a selected pair of separately imported batches, including approved findings, target criteria, follow-up link coverage, unmatched responses and new aspects.

**Remaining acceptance work:** rerun live analysis using prompt v4 and compare with the baseline; run the entire Form 1-to-Form 2 workflow using approved live findings; complete human-annotated training/held-out-test evaluation and expert/staff review at project end; report error analysis, model/prompt versions and limitations; capture reproducible demo scenarios. Synthetic workflow coverage must not be presented as research accuracy.

## Individual deliverables

- Initial and detailed AI feedback-analysis pipeline and API.
- Evidence/reference validator and consolidation engine.
- Problem identification and respondent-target criteria output.
- Minority-feedback preservation and staff-review interface.
- Annotated/synthetic dataset, annotation guide, baseline comparison and evaluation report.
- Handoff contract and integration tests with Student 1.
