# Two-Stage Feedback Intelligence Architecture

## Purpose and research ownership

FeedbackTrace supports continuous quality assurance through two linked research components:

- **Student 1 — Adaptive Feedback Form Generation:** creates the initial evaluation form and follow-up diagnostic forms, manages form approval, and applies respondent eligibility rules.
- **Student 2 — Student Feedback Intelligence:** analyzes initial and follow-up responses, extracts aspect-level findings, verifies evidence, consolidates similar findings, preserves minority feedback, identifies issues for further investigation, and supports staff review.

Both components share the Node.js/TypeScript platform, authentication, PostgreSQL/Prisma database, Redis/BullMQ, GroqCloud integration and shared Zod contracts. The prompts, business logic, APIs, UI and evaluation procedures remain separated by research component.

## End-to-end flow

```mermaid
flowchart TD
  A[Student 1: indicators and Form 1] --> B[Staff approves and publishes Form 1]
  B --> C[Initial responses: ratings and comments]
  C --> D[Student 2: validate and analyze responses]
  D --> E[Aspect + sentiment + reason + evidence]
  E --> F[Consolidate findings and preserve minority feedback]
  F --> G[Staff review and approve findings]
  G --> H[Student 2: identify issues and target criteria]
  H --> I[Student 1: generate Forms 2A/2B/2C]
  I --> J[Staff approves and publishes follow-up forms]
  J --> K[Eligibility rules and pseudonymous targeting]
  K --> L[Targeted follow-up responses]
  L --> M[Student 2: detailed analysis and group comparison]
  M --> N[Integrated QA assessment and staff review]
```

## Responsibility boundaries

| Component | Student 1 | Student 2 |
|---|---|---|
| Form 1 design and generation | Owner | Supplies analysis indicators |
| Initial response collection | Shared platform | Consumes responses |
| Aspect, sentiment and reason analysis | — | Owner |
| Consolidation and evidence validation | — | Owner |
| Staff review of findings | — | Owner |
| Problem identification and target criteria | Consumes output | Owner |
| Form 2A/2B/2C generation | Owner | Supplies approved findings and diagnostic needs |
| Respondent eligibility and distribution | Owner | Supplies target criteria |
| Follow-up response analysis | — | Owner |
| Integrated QA findings | Supports form context | Produces integrated findings |

## Shared data contract

Student 2 exposes approved findings for form generation through:

- `GET /api/v1/feedback-intelligence/findings/approved-for-form-generation`
- `approvedFeedbackFindingSchema` in `packages/contracts/src/two-stage-feedback.ts`

Only records with `reviewStatus = approved` are eligible. Rejected and pending findings must not be supplied to the form-generation pipeline.

The shared contract also defines:
- `respondentGroupCodeSchema`
- `followUpTargetCriteriaSchema`
- `adaptiveFormQuestionSchema`
- `adaptiveFeedbackFormSchema`
- `formGenerationRequestSchema`

Student 1's generated question must retain related finding IDs. Staff approval and deterministic eligibility checks are required before publication/distribution.

## Respondent identity and privacy

- Use a pseudonymous respondent key when linking Form 1 to a follow-up is authorized and consented.
- Keep names, NIM/student IDs and email addresses outside the LLM payload.
- Store identity mapping separately with restricted access.
- A single respondent may belong to more than one service-experience group if the deterministic criteria support it.
- If Form 1 is anonymous and no approved linking key exists, use re-recruitment or group-specific links; do not assume the same individual can be contacted.
- A target group proposed by an LLM is only a suggestion. System rules and staff approval determine eligibility.

## Prototype limits

The planned demonstration includes one general Form 1, up to three follow-up forms, three to four respondent groups, and approximately five to ten initial service aspects. A planning target of 150–300 synthetic comments is for testing the prototype only and is not evidence of actual UMB student satisfaction.

IPA, university-document RAG, policy recommendations, and automated institutional decisions are outside the new scope. The previous IPA implementation is retained under `archive/legacy-task-b-ipa/`.
