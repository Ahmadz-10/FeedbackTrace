# Proposal scope mapping: Student 1 + Student 2

The active FeedbackTrace proposal is a combined two-stage quality-assurance system. Work is owned by two student research components, not by the former Task A / Task B implementation labels.

| Existing or former component | New owner / scope | Current disposition |
|---|---|---|
| CSV import, preprocessing, Groq aspect/sentiment/reason analysis, evidence validation, consolidation, minority-feedback preservation and staff review | **Student 2 — Student Feedback Intelligence** | Retained and moved under `apps/api/src/student-feedback-intelligence/`, `StudentFeedbackIntelligence*` classes and `/api/v1/feedback-intelligence`. |
| Dataset, evaluation metrics, baselines and prediction export | **Student 2 — Student Feedback Intelligence** | Retained under `apps/api/src/student-feedback-intelligence/` and `scripts/student-2/`. |
| Initial Form 1 and diagnostic follow-up Forms 2A/2B/2C | **Student 1 — Adaptive Feedback Form Generation** | Defined in the dashboard scaffold and shared Zod contracts. The production form-generation API is not implemented yet. |
| Form editing, versioning, staff approval/publishing, deterministic respondent eligibility and distribution | **Student 1 — Adaptive Feedback Form Generation** | Planned implementation; not to be represented as completed functionality. |
| Student 2 problem identification, approved-finding handoff and follow-up assessment | **Student 2 — Student Feedback Intelligence** | Implemented as analysis outputs and endpoints; direct production form-builder integration remains pending. |
| Task B IPA service-priority calculation | Not in the new proposal | Kept under `archive/legacy-task-b-ipa/`; do not reactivate in the current app. |
| Task B university-document RAG and recommendation screens | Not in the new proposal | Historical-only reference; not a Student 1 or Student 2 deliverable. |
| Authentication, dashboard shell, PostgreSQL/Prisma, Redis/BullMQ and Groq service | Shared platform | Retained as common infrastructure for both student components. |

## Two-stage data flow

1. Student 1 designs Form 1 from approved institutional service indicators.
2. The system collects initial scores and open-text feedback.
3. Student 2 analyzes the responses and prepares traceable findings.
4. Staff approves eligible findings; Student 2 proposes investigation and respondent-group criteria.
5. Student 1 generates targeted follow-up forms from approved findings and criteria.
6. Deterministic eligibility rules and staff approval control distribution.
7. Student 2 analyzes follow-up responses and produces a descriptive integrated assessment.
8. Staff reviews evidence and determines any institutional action.

## Branch responsibilities

- `main` — stable shared integration baseline.
- `feature/student-1-adaptive-form-generation` — Student 1's research-component development.
- `feature/student-2-feedback-intelligence` — combined Student 1 + Student 2 application baseline with Student 2's analysis implementation and Student 1's shared workspace/contracts scaffold.
- `archive/pre-student-split-task-a-task-b` — historical Task A + Task B code.

The Student 1 backend features listed as planned must be implemented and tested before being considered complete. The combined branch provides one runnable application for end-to-end integration; it does not mean both research components have equal implementation completeness.
