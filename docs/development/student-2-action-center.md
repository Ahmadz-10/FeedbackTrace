# Student 2 — AI Feedback Summary & Action Center

## Purpose

The Action Center gives staff a whole-workspace roll-up of feedback records and findings, highlights follow-up candidates, keeps low-frequency findings visible, and provides evidence-linked next-step suggestions.

## API

- `GET /api/v1/feedback-intelligence/action-center` returns whole-archive counts, leading aspects, and up to 24 findings that need attention.
- `POST /api/v1/feedback-intelligence/action-center/summarize` requests an on-demand Groq synthesis. It does not run on every dashboard refresh.

## Decision and minority safeguards

- Pending findings are routed to staff review.
- Findings marked as single-feedback support or supported by one/two distinct feedback records receive a minority-review flag.
- Findings classified as `service_weakness` or `mixed` are surfaced for follow-up assessment.
- Other findings remain available for monitoring.
- Suggestions are advisory. They do not assign an official responsible unit, prove a root cause, or mark an issue resolved.
- The LLM receives aggregate finding metadata and validated evidence excerpts, not respondent identifiers. Output is schema-validated and references to unknown finding codes are discarded.

## Operational notes

The existing Student 2 finding extraction, consolidation, evidence validation, staff review, and minority-view preservation remain in place. No Prisma migration is required for this addition. The summary generation button requires `GROQ_API_KEY`; the deterministic archive summary and rule-based action suggestions remain available without it.
