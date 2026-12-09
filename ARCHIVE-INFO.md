# Task A + Task B archive merge notes

- Canonical combined archive branch: `archive/pre-student-split-task-a-task-b`.
- Merge parents: `feature/task-a-feedback-intelligence` and `feature/task-b-decision-intelligence`.
- Merge resolution: keep Task A's later and more complete backend analysis/evaluation files; keep Task B's earlier dashboard page, styles, translations, and active legacy IPA API/module/contract.
- Task B's document and recommendation screens remain clearly illustrative/design-preview components. This archive does not claim that RAG or policy recommendation features were fully implemented.
- The active two-student system is maintained on `main` and the two `feature/student-*` branches.


# Mapping the former Task A / Task B version to the new proposal scope

The new proposal is divided by student ownership, not by the old Task A / Task B module labels.

| Former code or screen | New owner / scope | Decision |
|---|---|---|
| Task A CSV import, preprocessing, Groq aspect/sentiment/reason analysis, evidence validation, consolidation, minority-view retention and staff review | **Student 2 — Student Feedback Intelligence** | Retain the algorithms and behavior. In the active project, use the `student-feedback-intelligence` source path, `StudentFeedbackIntelligence*` class names, and `/api/v1/feedback-intelligence` API. |
| Task A evaluation metrics and synthetic fixtures | **Student 2 — Student Feedback Intelligence** | Retain the evaluation framework and rename its source/fixture paths and CLI to Student 2 terminology. |
| Task B IPA service-priority calculation | Not in the new proposal | Keep only in this historical archive. Do not reactivate in the current app. |
| Task B university-document and recommendation screens | Not in the new proposal | Keep only as old UI references. They are not implemented Student 1 or Student 2 features. |
| Student 1 adaptive initial/follow-up form generation | **Student 1 — Adaptive Feedback Form Generation** | Build as a new module: Form 1, diagnostic Form 2A/2B/2C, approval, respondent eligibility and distribution. Do not reuse IPA as its substitute. |
| Shared Node.js platform, authentication, PostgreSQL/Prisma, Redis/BullMQ, Groq service | Shared platform | Keep in the active `main` and both student branches. |

## Active branches

- `main` — integration baseline.
- `feature/student-1-adaptive-form-generation` — Student 1.
- `feature/student-2-feedback-intelligence` — Student 2.
- `archive/pre-student-split-task-a-task-b` — one combined archive for the former Task A + Task B version.

The previous Task A and Task B branch heads are the two parents of the archive merge commit. They remain in Git history as provenance pointers, not as recommended development targets.
