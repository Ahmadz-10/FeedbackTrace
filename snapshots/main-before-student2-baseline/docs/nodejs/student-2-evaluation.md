# Student 2 — Feedback Intelligence Evaluation Guide

This guide describes the evaluation utilities used by Student 2 (Proposal 2). Evaluation is meaningful only when expected labels come from a manually reviewed gold dataset. Model-generated predictions are not ground truth.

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

## Synthetic smoke-test fixtures

The current synthetic evaluation fixtures are located under the Student Feedback Intelligence source directory:

- `apps/api/src/student-feedback-intelligence/evaluation/fixtures/train.synthetic.jsonl`
- `apps/api/src/student-feedback-intelligence/evaluation/fixtures/test.synthetic.jsonl`
- `apps/api/src/student-feedback-intelligence/evaluation/fixtures/predictions.synthetic.jsonl`

These fixtures test the evaluator's data contract and metrics. They are not representative research data and must not be reported as experimental performance.

## Run the evaluator

From the repository root:

```powershell
npm run evaluate:student-2 -- --train src/student-feedback-intelligence/evaluation/fixtures/train.synthetic.jsonl --test src/student-feedback-intelligence/evaluation/fixtures/test.synthetic.jsonl --predictions src/student-feedback-intelligence/evaluation/fixtures/predictions.synthetic.jsonl --out student-2-evaluation-smoke.json
```

The CLI, source directory, and fixture path now consistently use the Student 2 / Student Feedback Intelligence naming.

For formal evaluation, use an approved, anonymized, manually labeled dataset. Split by respondent or source group to avoid leakage. Record dataset version, annotation guidance, model ID, prompt version, pipeline version, split strategy and evaluation date.

## Reporting limitations

- A quote existing in a comment does not automatically prove the assigned aspect or sentiment; human annotation must assess semantic support.
- Keyword and TF-IDF baselines are comparison points, not production replacements for the LLM pipeline.
- Small or imbalanced datasets can yield unstable macro scores; report class support and dataset size.
- The evaluator does not call Groq. Prediction files must come from a separately recorded pipeline run.
- The planned 150–300 synthetic-comment dataset is for prototype evaluation and cannot be generalized to actual UMB student satisfaction.
