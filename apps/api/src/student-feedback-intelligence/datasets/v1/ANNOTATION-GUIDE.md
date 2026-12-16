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


## Follow-up diagnostic and relationship annotation

For follow-up (Form 2A/2B/2C) records, annotators should compare the response with the exact question and, when applicable, the staff-approved initial finding. Do not infer information that the respondent did not state.

Annotate each diagnostic dimension independently:

- `condition`: the concrete condition or circumstance the respondent reports.
- `frequency`: how often the issue occurs, only when the respondent states frequency.
- `impact`: the consequence for the respondent or service process, only when stated.
- `reason`: the cause or explanation, only when stated; do not convert an assumed cause into a label.
- `resolution_status`: whether the original issue is explicitly unresolved, partly resolved, or fixed. A positive rating or generally positive tone is not by itself proof that an issue was fixed.

Use exactly one status per annotated dimension:
- `stated`: provide a concise `value` and an exact contiguous `evidence_quote` from the original response.
- `not_stated`: use only the status; leave out `value` and `evidence_quote`.

When an initial approved finding is available, annotate one relationship type:
- `confirmed`: the same issue or condition is explicitly present.
- `expanded`: the same issue is present with additional material detail, frequency, impact, or scope.
- `contradicted`: the response explicitly conflicts with the original finding.
- `resolved`: the original issue is explicitly fixed.
- `not_confirmed`: the response does not provide enough evidence to confirm or refute the original issue.
- `new`: the response describes a distinct additional issue.

For relationship types other than `not_confirmed`, provide an exact evidence quote supporting that relationship. Do not label an issue `resolved` merely because the respondent is satisfied or reports a positive experience. Record the original finding code alongside the annotation context, but do not put respondent identities in the annotation file.

Example JSONL annotation fields:

```json
{
  "feedback_id": "FU-001",
  "text": "Portal masih tidak dapat dibuka sejak kemarin.",
  "diagnostic_findings": {
    "condition": { "status": "stated", "value": "Portal masih tidak dapat dibuka", "evidence_quote": "Portal masih tidak dapat dibuka" },
    "frequency": { "status": "not_stated" },
    "impact": { "status": "not_stated" },
    "reason": { "status": "not_stated" },
    "resolution_status": { "status": "stated", "value": "Masih belum terselesaikan", "evidence_quote": "Portal masih tidak dapat dibuka sejak kemarin" }
  },
  "finding_relationship": {
    "type": "confirmed",
    "evidence_quote": "Portal masih tidak dapat dibuka"
  }
}
```

The example illustrates the schema only. Annotators must derive every value and quote from the actual response and question context. Use two independent annotators and adjudicate disagreements before treating the file as gold evaluation data. The evaluation CLI validates that `stated` diagnostic values include a value and evidence quote, `not_stated` entries contain neither, and non-`not_confirmed` relationship labels include evidence.
