# Student 2 Dataset and Annotation Guide

## Purpose and limitations
This versioned dataset is synthetic and exists for pipeline development, schema checks, and demo testing. It does not represent actual Universitas Mercu Buana students or measured service quality. Its labels are provisional template labels, not human-validated ground truth. Do not report model accuracy on it as research performance.

## Record fields
- `feedback_id`: unique response identifier.
- `respondent_id`: pseudonymous respondent grouping key; split leakage checks use this field.
- `stage`: `initial` for Form 1 or `follow_up` for a Form 2 response.
- `form_id`: `FORM-1`, `FORM-2A`, `FORM-2B`, or `FORM-2C`.
- `respondent_group`: affected, unaffected, potentially affected, or previously resolved.
- `text`: original synthetic comment.
- `sentiment`: positive, negative, neutral, or mixed.
- `aspects`: one or more codes from the shared aspect taxonomy.
- `reason_categories`: one or more codes from the shared reason taxonomy.
- `evidence_quotes`: exact text spans supporting the assigned labels.
- `source_type` and `annotation_status`: provenance and label-quality disclosure.

## Annotation procedure for real or expanded synthetic material
1. Remove direct identifiers before annotation; retain source IDs in a separately controlled mapping.
2. Two annotators independently label aspect(s), sentiment, reason category, and exact evidence quote.
3. Use multiple aspects when one response describes distinct service dimensions. Do not force a single sentiment if the response contains both positive and negative experiences.
4. Use neutral for factual statements without a clear evaluation. Use mixed when the same response contains both positive and negative evaluations.
5. Select reason categories only when the text supports a causal or explanatory interpretation; otherwise use `other_reason` and note uncertainty.
6. Quotes must be copied exactly from the original response. Do not paraphrase evidence.
7. Record annotator IDs, annotation version, and adjudication outcome in a controlled annotation log.
8. Resolve disagreements through adjudication and report agreement before using labels as evaluation ground truth.

## Data split and leakage
Use the provided train/development/test split manifest. Never move records between splits after model tuning begins. If real data is added, split by respondent or another stable source group, not randomly by row.

## Privacy
Never commit real student feedback, identifiers, contact details, or unredacted exports to Git. Use approved, anonymized data in controlled storage only.
