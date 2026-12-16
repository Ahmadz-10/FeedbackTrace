# Task A evaluation guide

Task A includes lightweight baselines and reusable metrics. Evaluation results are only meaningful when the expected labels come from a manually reviewed, representative gold set; do not treat model-generated labels as ground truth.

## Gold-set format

Keep evaluation data outside production feedback imports and do not commit real student comments or identifiers. Use synthetic or properly de-identified examples. Each JSON record should contain at least a stable sample ID, a short text, and manually adjudicated labels.

Example record:

```json
{
  "feedback_id": "SYN-001",
  "text": "Antrean terlalu lama dan petugas kurang responsif.",
  "sentiment": "negative",
  "aspects": ["service_speed", "staff_responsiveness"],
  "reason_categories": ["long_waiting_time", "slow_or_no_response"]
}
```

Maintain separate train and test sets. Never tune thresholds, vocabulary rules, prompts, or model settings against the held-out test set.

## Supported evaluation utilities

- `classificationMetrics(expected, predicted, declaredLabels?)`: accuracy, macro precision/recall/F1, micro precision/recall/F1, per-class support and scores, and a confusion matrix. Pass the complete label vocabulary as `declaredLabels` to include labels with zero test support.
- `evidenceMetrics(items)`: exact quote validation, including optional source offsets. When offsets are supplied, both must be present and the source slice must exactly match the quote.
- `keywordAspectBaseline(text)`: transparent keyword baseline using the shared aspect taxonomy.
- `TfidfLogisticRegression`: a small TF-IDF multinomial logistic-regression baseline for manually labelled sentiment examples. It exposes class probabilities through `predictProba`.
- `pairwiseConsolidationMetrics`: pairwise precision/recall/F1 for comparing human grouping with automated consolidation.
- `summarizeErrors`: groups adjudicated errors into aspect, sentiment, reason, evidence, and consolidation categories.

## Interpretation

Report class-level scores and confusion matrices in addition to accuracy because sentiment and aspect labels may be imbalanced. Evidence validity is a separate measure from sentiment accuracy. A high score on a small synthetic set is a code check, not evidence of generalization to a real university population. Record the data version, annotation guidance, model ID, prompt version, pipeline version, split strategy, and evaluation date with every formal experiment.

## Run a repeatable baseline comparison

Create separate `train.jsonl` and `test.jsonl` files using the schema above, with labels assigned by a human reviewer. Each row must include `feedback_id`, `text`, `sentiment`, and an `aspects` array using registered taxonomy codes.

Run from the repository root:

```powershell
npm run evaluate:task-a -- --train .\\data\\train.jsonl --test .\\data\\test.jsonl --out .\\reports\\task-a-baseline.json
```

The report contains TF-IDF sentiment metrics and per-aspect precision/recall/F1 for the keyword aspect baseline, together with exact aspect-set match rate. The runner rejects overlapping training/test IDs and unregistered aspect codes. It does not generate human labels, evaluate the Groq prompt itself, or replace an independently annotated test set. Keep the input files out of Git when they contain any student information.
