# Student 2 — Student Feedback Intelligence

**Research component:** Sistem Pengelolaan Umpan Balik untuk Quality Assurance yang Berkesinambungan: Komponen Analisis dan Penilaian Umpan Balik Berbasis Kecerdasan Buatan.

**Development branch:** `feature/student-2-feedback-intelligence`

**Audit date:** 16 December 2026  
**Baseline audited commit:** `fc62e562462524f1c65886e12981bb7a6c7f58c1`  
**Subsequent Student 2 commits:** The evaluation exporter, follow-up metrics, gold-annotation validation, regression tests, and annotation guide were added after this baseline audit; see the current branch history for the latest revision.

## Executive status

Student 2's core Node.js analysis and assessment features are implemented in the audited commit and have automated regression coverage. This includes initial feedback extraction, evidence validation, finding consolidation and review, problem identification, question-aware follow-up extraction, six finding-relationship labels, respondent-group comparison, and cross-batch assessment.

The remaining work is primarily **research evaluation and cross-student workflow verification**, not a missing Student 2 core pipeline. The largest integration dependency is Student 1: the current repository still contains a form-builder workspace scaffold, not a working AI form-generation, approval, eligibility, and distribution API. Therefore, a real Form 1 → approved finding → generated Form 2 → follow-up response workflow cannot yet be demonstrated end to end.

No new overall completion percentage is assigned in this audit. The earlier 84% estimate was a planning estimate and should not be treated as a measured result.

## Evidence checked

- The Student 2 branch was inspected at commit `fc62e562`.
- At the time of audit, `main`, Student 1, and Student 2 pointed to the same commit. The historical archive branch is separate.
- GitHub Actions run [#429](https://github.com/Ahmadz-10/FeedbackTrace/actions/runs/49492499838), triggered on 15 December 2026 for commit `fc62e562`, completed successfully.
- The CI workflow runs workspace installation, Node/npm version checks, dependency checks, Prisma generation and migrations, workspace builds, a dashboard smoke test, Student 2 dataset validation, API unit tests, and an evaluation smoke test.
- CI does **not** call Groq or measure the current prompt's live model accuracy. A passing CI run confirms build and automated test health, not research validity.

## Segment-by-segment audit

### Segment 1 — Dataset and analysis preparation

**Status: Development dataset and structural validation implemented; formal annotation remains incomplete.**

Implemented:
- A 150-record synthetic Indonesian dataset with a 100/25/25 train/development/test split.
- Respondent-disjoint split validation and a manifest.
- Taxonomy, sentiment, reason-category, and source-evidence validation.
- An annotation guide and a 25-row adjudicated development file.

Important dataset finding:
- `train.jsonl` contains 100 initial-stage records.
- `development.jsonl` and `test.jsonl` each contain 25 follow-up records.
- `gold-development.jsonl` aligns with all 25 development feedback IDs and their original text.
- That gold file labels sentiment, aspects, reason categories, evidence quotes, and finding groups. It does **not** label the five new follow-up diagnostic dimensions or the six finding-relationship types. The evaluation tooling now accepts those additional annotations, but performance scores for them remain unavailable until a human-reviewed follow-up gold set is created.

Still required:
- Create manually reviewed gold labels for follow-up condition, frequency, impact, reason, resolution status, and finding relationship.
- Complete independent annotation and adjudication for a held-out research test set before making research-performance claims.
- Use real student feedback only with institutional permission, anonymization, and controlled storage. No real student data should be committed to Git.

### Segment 2 — Initial feedback intelligence

**Status: Core pipeline implemented and regression-tested; a fresh live evaluation of prompt v7 is pending.**

Implemented:
- Comment-only CSV import, generated feedback identifiers, preprocessing, and privacy filtering.
- Groq extraction for aspect, sentiment, reason, and evidence.
- BullMQ batch processing, retry handling, per-record status, and quality flags.
- Optional survey, stage, form, group, and rating metadata. Rating values are stored separately and are not included in the model's comment text.
- Evidence validation against the original source and traceable feedback references.

Historical live result recorded before prompt v7:
- 25/25 records analyzed, with zero failed or skipped records.
- Sentiment: 25/25 exact.
- Reason labels: 25/25 exact.
- Aspect sets: 21/25 exact (reported micro-F1 91.8%).
- Evidence: 18/29 exact quotes; all 29/29 quotes were valid source excerpts.

These measurements are historical development diagnostics from an earlier prompt baseline. They must **not** be attributed to `extraction_v7`. The live v7 batch and its prediction export still need to be run and recorded.

### Segment 3 — Finding consolidation and evidence traceability

**Status: Core implementation and automated tests present; research-level consolidation evaluation remains pending.**

Implemented:
- Invalid or unsupported evidence is excluded from supporting findings.
- Finding groups are built deterministically from aspect and reason identity.
- Source feedback references are validated against the originating batch.
- Single-feedback findings and minority views are preserved.
- Staff can approve, edit, or reject findings, with review history.
- Only approved findings are exposed through the Student 1 handoff endpoint.

Still required:
- Compare consolidation output with independently adjudicated finding groups.
- Review split/merge errors and confirm the grouping scheme is appropriate for the selected service domain.

### Segment 4 — Problem identification

**Status: Student 2 output and dashboard review surface implemented; production handoff into Student 1 remains blocked by Student 1 scope.**

Implemented:
- Deterministic problem-identification output for staff-approved initial findings.
- Strength, weakness, mixed-experience, and observation summaries.
- Follow-up target criteria derived from observed respondent-group metadata.
- Source finding IDs, source feedback IDs, evidence references, group counts, and rationale.
- A staff-facing batch detail panel and an approved-findings API endpoint.

Boundary:
- Target groups are investigation suggestions, not permission to contact respondents.
- Student 1 must enforce eligibility, consent, approval, and distribution rules deterministically.
- The repository's Student 1 progress document confirms those production capabilities are not implemented in the audited baseline.

### Segment 5 — Detailed feedback intelligence

**Status: Main Student 2 follow-up functionality implemented and covered by unit tests; live prompt evaluation and real workflow verification pending.**

Implemented:
- Follow-up CSV fields for exact question text, diagnostic dimension, form/stage, respondent groups, pseudonymous respondent ID, eligible-group denominators, and an optional related finding code.
- Question-aware extraction of condition, frequency, impact, reason, and resolution status.
- Each diagnostic dimension is represented as `stated` or `not_stated`; stated values require source evidence. Missing details are not to be inferred.
- Six relationship proposals: `confirmed`, `expanded`, `contradicted`, `resolved`, `not_confirmed`, and `new`.
- An imported follow-up reference is accepted only when it identifies an approved initial finding.
- The analysis worker supplies the question and approved finding context, validates model evidence, and persists diagnostic and relationship output with prompt/model/schema version metadata.
- Staff can accept, reject, or reclassify relationship proposals; review history is persisted.
- Follow-up assessment compares the four respondent groups, retains additional aspects, and reports unique respondent counts and response coverage only when the needed IDs and denominators are complete.
- Small-sample warnings and missing/unlinked data are exposed rather than silently inferred.

Still required:
- Measure the five diagnostic dimensions and six relationship labels against manually annotated follow-up responses. Evaluator support is now implemented; the current gold file still lacks these annotations.
- Run a fresh live batch using `extraction_v7` with actual question text and approved initial-finding context.
- Inspect model outputs and staff-review behavior on representative edge cases.

### Segment 6 — Integrated QA assessment and evaluation

**Status: Student 2 cross-batch assessment implemented; full Student 1-to-Student 2 workflow and final research evaluation pending.**

Implemented:
- A follow-up assessment endpoint.
- A cross-batch integrated assessment endpoint:
  `GET /api/v1/feedback-intelligence/batches/:initialBatchId/integrated-assessment/:followUpBatchId`.
- Dashboard support for viewing initial findings alongside follow-up links, group comparisons, diagnostic summaries, relationship review status, and evidence traceability.
- Evaluation utilities for sentiment, multi-label aspects and reasons, evidence, references, consolidation, single-feedback retention, and minority retention.
- Synthetic evaluation fixtures used by the CI smoke test.

Outstanding:
- Complete the fresh v7 live evaluation and error analysis using the extended prediction exporter and follow-up evaluator.
- Add and adjudicate follow-up diagnostic and relationship gold labels before reporting their metrics.
- Demonstrate the actual Form 1 → approved finding → Form 2A/2B/2C → follow-up analysis workflow after Student 1's production form builder is available.
- Obtain domain-expert review of problem-identification targets and staff review of integrated assessments.
- Produce a reproducible report recording dataset and annotation versions, model ID, prompt fingerprint/version, pipeline version, metrics, class support, errors, and limitations.

## Current blockers and ownership

| Item | Status | Owner / dependency |
|---|---|---|
| Student 2 core extraction, consolidation, follow-up assessment | Implemented; CI-backed regression tests | Student 2 |
| v7 live inference and saved prediction export | Not re-run for current prompt | Student 2 local environment and Groq credentials |
| Diagnostic and relationship gold labels | Not present in current gold file | Human annotators / project team |
| Evaluation metrics for diagnostic and relationship outputs | Implemented in Student 2 evaluation branch; no follow-up gold labels yet | Student 2 tooling complete; human annotation pending |
| Production Form 1 and Form 2 generation, approval, eligibility, distribution | Not implemented in audited repository | Student 1 |
| Full two-stage workflow demonstration | Blocked by Student 1 production workflow | Student 1 + Student 2 integration |
| Expert review and final research report | Pending | Project team / domain experts |

## Recommended work order

1. **Annotation:** prepare a follow-up annotation sheet and independently annotate then adjudicate a representative subset. Do not use synthetic template labels as human ground truth.
2. **Live v7 run:** import the annotated follow-up comments with exact question text and approved finding references, run analysis, export predictions, and produce the evaluation report.
3. **Workflow integration:** once Student 1's generation and approval APIs exist, execute the complete two-stage workflow using staff-approved findings and deterministic respondent eligibility.
4. **Expert review:** assess target relevance, diagnostic question usefulness, evidence traceability, relationship classifications, and integrated QA interpretation; record limitations.

## Local verification commands

Run from the repository root after installing dependencies and configuring the development database, Redis, and Groq environment variables:

```powershell
npm run db:generate
npm run db:deploy
npm test
npm run build
npm run validate:student-2:dataset
```

The existing standard pipeline evaluator can compare the available 25-row gold-development file:

```powershell
npm run evaluate:student-2 -- --train apps/api/src/student-feedback-intelligence/datasets/v1/train.jsonl --test apps/api/src/student-feedback-intelligence/datasets/v1/gold-development.jsonl --out student-2-development-evaluation.json
```

This command evaluates the available standard sentiment/aspect/reason/evidence annotations. It can also score follow-up diagnostics and relationship labels when those fields are present in the gold JSONL; the current 25-row gold-development file has none, so those metrics will be omitted.

## Research limitations

The repository's current evaluation data are synthetic. The historical 25-record live result is a small development comparison and uses an earlier prompt baseline. The extended evaluator and exporter have automated regression coverage, but the current gold file does not contain follow-up diagnostic or relationship annotations. Neither CI success nor synthetic evaluation results establish performance on real UMB feedback. All AI-generated findings and relationship labels remain proposals for staff review, not verified institutional conclusions.
