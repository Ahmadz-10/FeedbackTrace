# Student 2 — Student Feedback Intelligence

**Research component:** Sistem Pengelolaan Umpan Balik untuk Quality Assurance yang Berkesinambungan: Komponen Analisis dan Penilaian Umpan Balik Berbasis Kecerdasan Buatan.

**Branch:** `feature/student-2-feedback-intelligence`

## Progress at repository restructure

<badge>Existing analysis foundation available · two-stage expansion still required</badge>

The repository already contains a Node.js feedback-analysis engine with CSV import, privacy filtering, Groq-based aspect/sentiment/reason extraction, evidence/reference validation, deterministic consolidation, minority-view handling, staff review, synthetic evaluation fixtures, baseline utilities and a bilingual staff dashboard. The pre-split feedback-analysis implementation passed its recorded Node.js CI run. However, the target annotated dataset, Problem Identification / target criteria, follow-up analysis linkage, cross-group comparison and full integrated two-stage evaluation are not yet complete. A passing code build is not equivalent to validated research performance.

## Segment checklist

### Segment 1 — Dataset and Analysis Preparation
**Status: Implemented foundation; human annotation pending**

- [x] Initial aspect and reason taxonomies exist in the shared contracts.
- [x] Sentiment labels include positive, negative, neutral and mixed.
- [x] Synthetic evaluation fixtures exist.
- [x] Prepare a 150-record Indonesian synthetic dataset (100 initial, 50 follow-up) for pipeline development; expand to 150–300 distinct comments after annotation review.
- [x] Add an annotation guide covering aspect, sentiment, reason, quote evidence, respondent group, stage, privacy and adjudication.
- [ ] Produce ground-truth labels and record who annotated each sample.
- [ ] Double-annotate a subset and measure agreement; resolve disagreements.
- [x] Add train/development/test splits (100/25/25) and a respondent-disjoint split manifest with a validator.
- [ ] Keep real student data out of Git and use it only with permission and anonymization.

**Acceptance:** versioned synthetic dataset, annotation guide, split manifest and automated structural/privacy-provenance checks are present. Human double annotation, agreement measurement and adjudication remain outstanding; this dataset is not research ground truth.

### Segment 2 — Initial Feedback Intelligence
**Status: Core implementation and automated tests complete; human-annotated evaluation pending**

- [x] CSV import accepts comment text and can generate missing feedback IDs.
- [x] Preprocessing preserves source text; privacy filtering runs before LLM submission.
- [x] Groq-based aspect extraction, aspect-level sentiment and reason extraction are implemented.
- [x] Batch jobs are processed using BullMQ.
- [x] Bind response metadata to stage, form ID, respondent group, survey period, service domain and taxonomy version.
- [x] Extend CSV and orchestration regression tests for rating ranges, alternate scales, stage/form consistency, respondent-group codes, metadata persistence and separation of rating values from text-model input. Existing analysis tests cover multi-aspect, mixed/neutral output, empty text and unknown aspects.\n- [ ] Expand edge-case evaluation with a human-annotated development set, including negation and informal language.
- [x] Persist optional rating scores and scale bounds alongside comments; display record ratings, rated-response count and normalized mean in batch details; keep numeric ratings out of LLM text payloads.
- [ ] Confirm extraction reliability and result persistence against a human-annotated development set.

**Automated verification:** GitHub Actions passed on commit `32aa4c219531adaaeeb1136f0b52f2046f8e60f1`, including Prisma client generation, PostgreSQL migration deployment, full workspace build, Next.js smoke test, dataset validation, API unit tests and Student 2 evaluation smoke test.\n\n**Acceptance:** each initial comment produces schema-valid aspect mentions with reason and evidence metadata; skipped/failed records are visible and do not disappear silently. Rating metadata is stored and shown separately from model-generated text analysis. Human-annotated reliability evaluation remains outstanding.

### Segment 3 — Consolidation and Evidence Traceability
**Status: In progress; core mechanisms exist**

- [x] Exact evidence quotes are checked against original comments.
- [x] Feedback references are checked against the source batch.
- [x] Deterministic finding grouping/aggregation and minority-view preservation exist.
- [x] Staff can approve, edit or reject findings with review history.
- [ ] Verify unique respondent counts and sentiment distributions against ground truth.
- [ ] Test paraphrase grouping, similar-but-distinct issues and contradictory experiences.
- [ ] Ensure low-frequency findings remain visible and are explicitly marked.
- [ ] Add repeatable tests for invalid quotes, missing IDs, duplicate mentions and conflicting group evidence.
- [ ] Publish only staff-approved findings through the shared form-generation handoff.

**Acceptance:** every accepted finding has at least one verified source quote and valid source reference; counts are computed by application code; minority feedback is retained; review history is auditable.

### Segment 4 — Problem Identification
**Status: Not implemented**

- [ ] Combine initial survey ratings with comment-derived aspect, sentiment and reason findings.
- [ ] Identify issues that need deeper investigation without relying only on frequency.
- [ ] Distinguish service strengths, weaknesses, mixed experiences and observations.
- [ ] Generate structured investigation objectives and respondent-group criteria.
- [ ] Propose affected, unaffected, potentially affected and previously resolved groups.
- [ ] Attach supporting finding IDs, evidence IDs and rationale to each target criterion.
- [ ] Provide a reviewable output for Student 1; model suggestions must not bypass deterministic eligibility rules.

**Acceptance:** each proposed issue and target criterion can be traced to an approved finding, survey answer or explicit investigation rationale; the handoff schema is validated.

### Segment 5 — Detailed Feedback Intelligence
**Status: Not implemented**

- [ ] Ingest responses from Form 2A/2B/2C with stage, form, finding and respondent-group metadata.
- [ ] Reuse the initial analysis pipeline rather than create a second classifier.
- [ ] Extract condition, frequency, impact, reason and resolution status where the question makes them available.
- [ ] Compare affected/unaffected and other relevant groups without exposing respondent identity.
- [ ] Link detailed findings to their initial finding and original evidence.
- [ ] Detect when the initial assumption is unsupported, resolved or contradicted by follow-up responses.
- [ ] Preserve new and minority findings discovered in the follow-up round.

**Acceptance:** detailed findings can be navigated back to the related initial issue, follow-up question, respondent group and verified source response.

### Segment 6 — Integrated Assessment and Evaluation
**Status: Partial**

- [x] Initial analysis and finding review UI exists.
- [x] Baseline/evaluation utilities and synthetic test fixtures exist.
- [ ] Run the complete Form 1-to-follow-up dataset through the same pipeline.
- [ ] Add separate metrics for aspect extraction, sentiment, reason, consolidation, evidence validity, minority retention and group comparison.
- [ ] Evaluate the quality of problem identification and target criteria with domain experts.
- [ ] Evaluate usefulness of the integrated QA assessment with staff/evaluators.
- [ ] Report error analysis and confidence limitations; do not present model confidence as calibrated truth.
- [ ] Publish only approved consolidated findings and the documented handoff to Student 1.
- [ ] Produce reproducible final evaluation report and demo scenarios.

**Acceptance:** evaluation is based on the held-out annotated dataset and expert rubric; all metrics and limitations are reported; the two-stage workflow is demonstrable.

## Individual deliverables

- Initial and detailed AI feedback-analysis pipeline and API.
- Evidence/reference validator and consolidation engine.
- Problem identification and respondent-target criteria output.
- Minority-feedback preservation and staff-review interface.
- Annotated/synthetic dataset, annotation guide, baseline comparison and evaluation report.
- Handoff contract and integration tests with Student 1.
