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
- Follow-up diagnostic status (stated/not_stated) per dimension, strict normalized exact match for stated values and exact evidence-quote agreement.
- Finding relationship classification across confirmed, expanded, contradicted, resolved, not_confirmed and new.
- Error analysis by category and feedback ID.

Optional metrics are omitted when the required gold annotations are absent. Missing metrics are not perfect scores. The evaluator also scores follow-up diagnostic status and relationship type only when those fields are explicitly annotated in the gold JSONL.

## Current extraction prompt version

The current Student 2 extraction prompt version is `extraction_v7`. It retains the v6 taxonomy and evidence refinements and adds question-aware follow-up diagnostics plus six evidence-backed finding relationship labels:

- An announced service-hours or schedule mismatch is explicitly classified as both `information_consistency` and `service_availability`.
- Follow-up analysis receives the exact `question_text`, optional `diagnostic_dimension`, and linked staff-approved initial finding context.
- Follow-up diagnostics separately record condition, frequency, impact, reason, and resolution status; missing detail is explicitly represented as `not_stated`.
- Relationship types are `confirmed`, `expanded`, `contradicted`, `resolved`, `not_confirmed`, and `new`. Every classification requires staff review, and an unsupported evidence quote is downgraded to `not_confirmed`.
- Evidence selection performs a final minimality pass, removing incidental trailing context while preserving context that changes the meaning of the claim (for example, `setelah perkuliahan`).

Prompt regression tests verify that these instructions and examples are present. Passing those tests does not measure the live model's accuracy. Verify the change with a fresh completed batch, export its predictions, and evaluate them against the same gold-development file; do not reuse an earlier batch's predictions.

## JSONL records

Use one JSON object per line. Each record requires a unique `feedback_id`, original `text`, and an `aspects` array. A sentiment label is optional for diagnostic-only follow-up predictions; the exporter writes `null` rather than inventing neutral sentiment when no aspect mention was produced. Optional fields include `reason_categories`, `evidence_quotes`, `evidence`, `finding_group_id`, `single_feedback_support`, `minority_feedback_ids`, `expected_reference_feedback_ids`, and `reference_feedback_ids`, `diagnostic_findings`, and `finding_relationship`.

For follow-up annotations, use this shape (all five dimensions may be annotated independently; omit a dimension when it has not been annotated):

```json
{
  "diagnostic_findings": {
    "condition": { "status": "stated", "value": "Portal masih tidak dapat dibuka", "evidence_quote": "Portal masih tidak dapat dibuka" },
    "frequency": { "status": "not_stated" },
    "impact": { "status": "not_stated" },
    "reason": { "status": "not_stated" },
    "resolution_status": { "status": "not_stated" }
  },
  "finding_relationship": {
    "type": "confirmed",
    "evidence_quote": "Portal masih tidak dapat dibuka"
  }
}
```

Use `stated` only when the source explicitly supports a value and quote. Use `not_stated` when the respondent does not provide the detail. Relationship annotations must be reviewed against the initial approved finding; for all types except `not_confirmed`, annotate the exact source quote that supports the relationship. Keep a separate adjudication log for annotator decisions.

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

This runs the TF-IDF sentiment and keyword-aspect baselines against the adjudicated development labels. Training rows must have sentiment labels. Test rows without sentiment (for example, diagnostic-only follow-up gold rows) are still evaluated for aspects, evidence and follow-up fields; the sentiment baseline metric is reported as `null` when no test sentiment labels are available. It does not invoke the live LLM pipeline. To evaluate saved pipeline predictions as well, supply a `--predictions <predictions.jsonl>` file with exactly the same feedback IDs as the gold file. The evaluator's optional pipeline metrics are reported only when those predictions are supplied.

The evaluator source is under `apps/api/src/student-feedback-intelligence/evaluation/`; the API package also exposes the `evaluate` script for direct invocation from the API workspace.

## Export live batch predictions

After running a completed Student 2 batch in the web app, export its stored AI outputs (not the gold labels) from PostgreSQL:

```powershell
npm run export:student-2:predictions -- --batch-code <BATCH-CODE> --gold apps/api/src/student-feedback-intelligence/datasets/v1/gold-development.jsonl --out student-2-predictions.jsonl
```

You can use `--batch-id <numeric-id>` instead of `--batch-code`. The exporter requires a completed batch, successful analysis for every record, exact feedback-ID coverage against the gold file, and unchanged original source text. It writes one JSON object per line and does not copy gold labels into the prediction file.

The live analysis stores sentiment per aspect mention, while the current gold annotation format stores one overall sentiment per feedback record. The exporter uses a documented aggregate rule: any explicit mixed mention, or both positive and negative aspects, becomes mixed; otherwise it selects the present non-neutral polarity, or neutral when all mentions are neutral. Review this mapping as part of error analysis.

The exported file can then be passed to the evaluator:

```powershell
npm run evaluate:student-2 -- --train apps/api/src/student-feedback-intelligence/datasets/v1/train.jsonl --test apps/api/src/student-feedback-intelligence/datasets/v1/gold-development.jsonl --predictions student-2-predictions.jsonl --out student-2-pipeline-evaluation.json
```

The exporter now includes stored `diagnostic_findings` and `finding_relationship` proposals. Diagnostic-only follow-up rows with no aspect mentions are exported with `sentiment: null` and empty aspect/reason arrays; no neutral sentiment is fabricated. The evaluator compares only dimensions and relationship labels present in the gold file, and treats missing predictions as errors. Stated diagnostic values use normalized strict exact string matching, not semantic similarity. Evidence quote agreement and source-substring validity are reported separately.

The exporter preserves multiple finding memberships per feedback record. Because the current gold annotations assign only one group ID per comment, the evaluator deliberately omits partition-based consolidation metrics when predictions contain overlapping memberships rather than reporting a misleading score. A multi-membership gold annotation scheme would be needed for a valid overlap-aware consolidation score.

## Follow-up metric interpretation

Diagnostic status and relationship type use classification accuracy, macro-F1, confusion matrices and per-class support. Stated diagnostic values use normalized strict exact string match (Unicode normalization, lowercase and whitespace collapse); this is a strict reproducible measure, not a semantic similarity judgment. Evidence quotes are scored for exact agreement separately from whether the predicted quote is an exact substring of the original response. A valid source substring still requires human review to decide whether it semantically supports the label. Unannotated dimensions are omitted; they are never treated as `not_stated`.

## Interpreting evidence metrics

The evaluator reports exact quote agreement separately from source validity. A quote can be a valid, contiguous excerpt from the original comment and still differ from the human annotator's selected span. Therefore, a lower exact-match score does not by itself prove that the AI selected unsupported evidence. Review mismatched spans in context and decide whether each quote independently supports the assigned aspect and reason. Keep exact agreement as a reproducible strict metric, but use human adjudication to assess semantic sufficiency and unnecessary context.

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
