# Student 2 — Student Feedback Intelligence Contracts

Shared TypeScript/Zod contracts live in `packages/contracts`. Import schemas from `@feedbacktrace/contracts`; do not duplicate validation rules in the web app, API, worker or Student 1 module.

## Analysis contracts

The current analysis taxonomy and core schemas are defined in `packages/contracts/src/student-feedback-intelligence.ts`. The file path and some TypeScript symbols retain their former Student 2 names for source compatibility. They currently define sentiment, aspect taxonomy, reason categories, review states, batch states, CSV import validation and finding structures.

Sentiment labels: `positive`, `negative`, `neutral`, `mixed`.

Reason types: `satisfaction_driver`, `dissatisfaction_driver`, `neutral_observation`.

Review states: `pending_review`, `approved`, `rejected`.

## Question-aware follow-up diagnostics

CSV metadata is optional so comment-only and legacy imports remain compatible. When follow-up question context is supplied, Student 2 receives the exact `question_text` and optional `diagnostic_dimension`. Its diagnostic output contains `condition`, `frequency`, `impact`, `reason`, and `resolution_status`; each is explicitly `stated` or `not_stated`. A stated value must be supported by a source quote. Missing information must remain `not_stated`.

An optional pseudonymous `respondent_id` supports aggregate deduplication across feedback stages. `respondent_groups` may contain multiple cohort codes. `group_eligible_counts` stores optional denominator counts. Unique respondent counts and coverage must remain unavailable when a group has responses without pseudonymous IDs or when denominator values conflict; never treat a feedback ID as a person ID.

Follow-up relationship labels are `confirmed`, `expanded`, `contradicted`, `resolved`, `not_confirmed`, and `new`. They are model proposals, not institutional decisions, and require staff review. Every decision is written to `FindingRelationshipReview`.
## Two-stage integration contracts

The shared Student 1 / Student 2 contract is defined in `packages/contracts/src/two-stage-feedback.ts`:

| Schema | Purpose |
|---|---|
| `feedbackStageSchema` | Initial or follow-up stage |
| `respondentGroupCodeSchema` | The four conceptual respondent groups |
| `approvedFeedbackFindingSchema` | Only staff-approved findings are eligible for Student 1's form-generation handoff |
| `followUpTargetCriteriaSchema` | Issues, aspects, target groups and eligibility rationale |
| `adaptiveFormQuestionSchema` | Generated question structure and linked finding IDs |
| `adaptiveFeedbackFormSchema` | Form 1 or follow-up form definition |
| `formGenerationRequestSchema` | Shared form-generation request |

Respondent groups: `affected_students`, `unaffected_users`, `potentially_affected_students`, and `previously_resolved_cases`.

## Approved-finding handoff

Student 2 exposes approved findings at:

`GET /api/v1/feedback-intelligence/findings/approved-for-form-generation`

The response contains `contract`, `count`, and `findings`. Each finding is validated against `approvedFeedbackFindingSchema`, which fixes `reviewStatus` to `approved`. Student 1 must not consume pending or rejected findings.

The handoff does not expose respondent identity. Student 1 owns deterministic eligibility checks and any permitted pseudonymous targeting.

## Shared ownership

- Student 2 owns analysis, evidence, consolidation, issue proposals and approved finding output.
- Student 1 owns form definitions, questions, approval, deterministic respondent eligibility and distribution.
- Changes to shared contracts, Prisma schema/migrations, authentication and Groq infrastructure must be coordinated before merging into `main`.
- Do not include names, NIM, email addresses, access tokens or identity mappings in model payloads or committed fixtures.
