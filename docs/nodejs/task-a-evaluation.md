# Task A evaluation and reproducibility guide

## What the evaluator measures

The evaluation utilities distinguish baseline models from the actual Task A pipeline.

- **Baseline evaluation**: TF-IDF logistic-regression sentiment classification and the existing keyword aspect baseline. Reports accuracy, macro/micro precision/recall/F1, confusion matrix, per-class metrics, and per-aspect scores.
- **Pipeline evaluation**: compares one prediction per labeled test feedback ID against manually reviewed gold annotations. Reports sentiment, multi-label aspect extraction, multi-label reason-category extraction, exact evidence quote precision/recall/F1, quote validity against the original text and offsets, feedback-reference integrity (known IDs, duplicate links, and link-set agreement), pairwise consolidation grouping, single-feedback finding retention, and minority-feedback retention where those gold annotations are supplied.
- **Evidence ablation**: compares the raw model quote proposals with the deterministic source/offset validator. This is the acceptance effect of the validator on those proposals, not a measure of sentiment quality.
- **Error analysis**: groups manually recorded errors by category and affected feedback ID.

Optional metrics are omitted when the corresponding gold annotations are not present. Do not interpret a missing metric as a perfect score.

## JSONL data format

Use one JSON object per line. Every record requires a unique `feedback_id`, original `text`, gold/predicted `sentiment`, and `aspects` array. Optional fields are:

| Field | Purpose |
|---|---|
| `reason_categories` | Gold/predicted reason-category codes |
| `evidence_quotes` | Gold evidence quotations |
| `evidence` | Predicted quotes with optional `start_char` and `end_char` offsets |
| `finding_group_id` | Deterministic gold/predicted group identifier |
| `single_feedback_support` | Whether the feedback belongs to a single-response finding |
| `minority_feedback_ids` | IDs of dissenting feedback that must remain visible |
| `expected_reference_feedback_ids` | Gold feedback IDs expected to be linked from this finding/record |
| `reference_feedback_ids` | Feedback IDs linked by the predicted finding |

Reference-integrity annotations must point only to known `feedback_id` values in the same evaluation dataset; duplicated or unknown IDs are counted as invalid. Evidence offsets are zero-based JavaScript UTF-16 offsets, with an exclusive end index, measured against the unchanged original `text`. Do not calculate offsets against normalized or privacy-redacted text. An evidence quote with no offsets is still checked as an exact substring of the original text; a supplied offset pair must also match exactly.

Prediction rows must contain exactly the same unique feedback IDs as the gold test file. The evaluator rejects missing, duplicate, or extra IDs rather than silently comparing misaligned rows.

## Synthetic smoke-test fixtures

Files under `src/task-a/evaluation/fixtures/` are synthetic examples:

- `train.synthetic.jsonl`
- `test.synthetic.jsonl`
- `predictions.synthetic.jsonl`

They verify the evaluator's data contract and metric calculations only. They are not representative research data, do not establish model accuracy, and must not be cited as experimental results.

## Run the evaluator

From the repository root after dependencies have been installed:

```powershell
npm run evaluate:task-a -- --train src/task-a/evaluation/fixtures/train.synthetic.jsonl --test src/task-a/evaluation/fixtures/test.synthetic.jsonl --predictions src/task-a/evaluation/fixtures/predictions.synthetic.jsonl --out task-a-evaluation-smoke.json
```

For baseline-only evaluation, omit `--predictions`. For your real evaluation, replace the synthetic paths with an anonymized, manually labeled train/test split and a separate pipeline prediction JSONL file.

Do not split paraphrases or duplicate comments across train and test. Keep all records from the same respondent or duplicated source together when that linkage is available. The evaluator checks that train and test `feedback_id` values do not overlap. Store the gold labels and predictions separately and keep a copy of the data version used to produce each report.

## Recommended manual labeling procedure

1. Remove or mask direct identifiers before preparing annotation files. Keep the original source under the institution's approved access controls; do not place raw personal feedback in Git.
2. Have at least two annotators independently label sentiment per aspect, aspect codes, reason categories, exact evidence quotes, consolidation groups, and minority feedback IDs.
3. Reconcile disagreements and record the final consensus labels. Keep an adjudication note for uncertain, ambiguous, or genuinely mixed comments.
4. Freeze the gold test IDs before running the final evaluation. Do not revise labels after viewing model predictions without documenting the change.
5. Run the evaluation against the frozen gold set. Review confusion matrices, low-support classes, quote validity, false merges/splits, singleton loss, and minority loss—not only aggregate F1.
6. Maintain a separate error-analysis file using categories from `evaluation/error-analysis.ts`; use it to select targeted prompt, taxonomy, or preprocessing improvements.

## Limitations and reporting

- A quote that exists in a source comment is not necessarily evidence for the model's assigned aspect or sentiment. Human annotation must review semantic support.
- Keyword and TF-IDF baselines are simple comparison points, not production replacements for Groq.
- Small or imbalanced datasets can yield unstable macro scores. Always report class support and dataset size.
- Pairwise consolidation metrics require gold and predicted `finding_group_id` annotations.
- Single-feedback and minority-retention metrics require explicit gold annotations. If those fields are absent, the evaluator returns `null` for the corresponding metric.
- The evaluator does not call Groq. Produce prediction JSONL from a separately recorded pipeline run so that a result can be reproduced without live API variability.
- Never treat the synthetic smoke-test report as a performance claim or as a substitute for validation on the actual study dataset.
