# Branch Strategy

## Active branches

| Branch | Owner | Purpose |
|---|---|---|
| `main` | Shared integration | Runnable baseline and approved shared contracts |
| `feature/student-1-adaptive-form-generation` | Student 1 | Proposal 1: form generation, approval, adaptive follow-up and respondent targeting |
| `feature/student-2-feedback-intelligence` | Student 2 | Proposal 2: initial/detailed analysis, evidence, consolidation, problem identification and review |

Both student branches are created from the same updated `main`. Work is committed only to the matching student branch. The active student branches must not merge directly into each other; cross-student changes go through `main` and the shared contract.

## Daily workflow

Before work:
```powershell
git switch main
git pull origin main
git switch feature/student-1-adaptive-form-generation
# or: git switch feature/student-2-feedback-intelligence
git merge main
```

After a segment:
```powershell
git status
npm run build
npm test
git add .
git commit -m "feat(student-1): complete segment 1 requirements"
git push origin feature/student-1-adaptive-form-generation
```

Student 2 uses the same pattern with their own branch. Open a pull request from the student branch into `main` when the segment meets its acceptance criteria.

## Shared-file rules

- Coordinate edits to `packages/contracts/src/two-stage-feedback.ts`, `packages/contracts/src/index.ts`, Prisma schema/migrations, shared Groq service, authentication, and root scripts before committing.
- Student 1 owns the form-builder feature area and form-generation prompts/services.
- Student 2 owns feedback-intelligence processing, evidence validation, consolidation, detailed analysis and finding review.
- Avoid changing the other student's feature area unless the change is agreed and documented.
- Do not commit `.env`, credentials, real student comments, private university documents or identity mappings.
- Merge migrations in timestamp order and test a clean database.

## Consolidated archive

The former Task A and Task B development histories are merged into the canonical historical branch:

- `archive/pre-student-split-task-a-task-b` — combined pre-Student-1/Student-2 Node.js snapshot. It contains the fuller Task A feedback-analysis engine and the Task B IPA / dashboard work, with both former branch heads preserved as merge parents.

The original `feature/task-a-feedback-intelligence` and `feature/task-b-decision-intelligence` refs remain in GitHub as historical source pointers; they are not active work branches. Do not commit new development to them. The Laravel/Python `legacy/*` branches and older Node.js migration snapshots remain separate.

New work must use `main` or the active Student 1 / Student 2 branches above.
