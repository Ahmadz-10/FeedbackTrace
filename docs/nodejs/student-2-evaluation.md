# Student 2 — Feedback Intelligence Evaluation Guide

This guide describes the offline evaluation utilities used by Student 2 (Proposal 2). The evaluator is a developer/research verification tool; it is not part of the live web-app request path and does not need to run whenever a user submits feedback. The web app uses the Student 2 analysis pipeline. The evaluator compares saved predictions with labeled JSONL reference data when developers need to validate changes.

Evaluation is meaningful only when expected labels come from a manually reviewed gold dataset. Model-generated predictions are not ground truth.

## Evaluation dimensions

- Aspect extraction and multi-label aspect classification.
- Sentiment classification per aspect.
- Reason-category extraction.
- Evidence quotation precision/recall and exact source validity.
- Feedback-reference integrity.
- Pairwise finding-consolidation grouping.
- Retention of single-feedback findings and minority feedback when corresponding annotations are available.
- Error analysis by category and feedback ID.

Optional metrics are omitted when the required gold annotations are absent. Missing metrics are not perfect scores.

## JSONL records

Use one JSON object per line. Each record requires a unique `feedback_id`, original `text`, sentiment label, and an `aspects` array. Optional fields include `reason_categories`, `evidence_quotes`, `evidence`, `finding_group_id`, `single_feedback_support`, `minority_feedback_ids`, `expected_reference_feedback_ids`, and `reference_feedback_ids`.

Evidence offsets are zero-based JavaScript UTF-16 offsets with an exclusive end index, measured against the unchanged original text. Do not calculate offsets against normalized or privacy-redacted text. Prediction files must contain exactly the same unique feedback IDs as the gold test file.

## Available datasets

- `train.jsonl`, `development.jsonl`, and `test.jsonl` are the original 150-record synthetic fixtures. Their labels are provisional and are not human-validated ground truth.
- `gold-development.jsonl` contains 25 adjudicated annotations corresponding to the development feedback IDs. It was generated from the adjudicated annotation workbook and can be used for development diagnostics.
- The adjudicated development set is still synthetic and small. It does not establish real-world model accuracy or replace an independently collected, manually annotated test set.

## Run the evaluator

From the repository root:

```powershell
npm run evaluate:student-2 -- --train apps/api/src/student-feedback-intelligence/datasets/v1/train.jsonl --test apps/api/src/student-feedback-intelligence/datasets/v1/gold-development.jsonl --out student-2-development-evaluation.json
```

This runs the TF-IDF sentiment and keyword-aspect baselines against the adjudicated development labels. It does not invoke the live LLM pipeline. To evaluate saved pipeline predictions as well, supply a `--predictions <predictions.jsonl>` file with exactly the same feedback IDs as the gold file. The evaluator's optional pipeline metrics are reported only when those predictions are supplied.

The evaluator source is under `apps/api/src/student-feedback-intelligence/evaluation/`; the API package also exposes the `evaluate` script for direct invocation from the API workspace.

## Synthetic smoke-test fixtures

The evaluator also has synthetic smoke-test fixtures under:

- `apps/api/src/student-feedback-intelligence/evaluation/fixtures/train.synthetic.jsonl`
- `apps/api/src/student-feedback-intelligence/evaluation/fixtures/test.synthetic.jsonl`
- `apps/api/src/student-feedback-intelligence/evaluation/fixtures/predictions.synthetic.jsonl`

These fixtures test the evaluator's data contract and metrics. They are not representative research data and must not be reported as experimental performance.

## Formal evaluation

For formal evaluation, use an approved, anonymized, manually labeled dataset. Split by respondent or source group to avoid leakage. Record dataset version, annotation guidance, model ID, prompt version, pipeline version, split strategy and evaluation date.

## Reporting limitations

- A quote existing in a comment does not automatically prove the assigned aspect or sentiment; human annotation must assess semantic support.
- Keyword and TF-IDF baselines are comparison points, not production replacements for the LLM pipeline.
- Small or imbalanced datasets can yield unstable macro scores; report class support and dataset size.
- The evaluator does not call Groq. Prediction files must come from a separately recorded pipeline run.
- The planned 150–300 synthetic-comment dataset is for prototype evaluation and cannot be generalized to actual UMB student satisfaction.
