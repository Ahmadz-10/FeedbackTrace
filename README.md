# FeedbackTrace historical snapshots

This branch is an archival bundle. It is not an active development branch.
Each historical repository tree is preserved as a separate folder under `snapshots/`.
Do not develop new features here; use `main` or the two active Student branches.

## Preserved snapshots

| Snapshot folder | Original branch |
|---|---|
| `snapshots/pre-student-split-node-task-a-task-b/` | `archive/pre-student-split-task-a-task-b` |
| `snapshots/main-before-student2-baseline/` | `backup/main-before-student2-baseline-2026-12-15` |
| `snapshots/student2-revised-pre-security-audit/` | `backup/revised-student-2-2026-12-14` |
| `snapshots/student2-before-node26/` | `backup/student-2-before-node26-2026-12-15` |
| `snapshots/student2-before-two-stage-restructure/` | `backup/student-2-before-two-stage-restructure-2026-12-15` |
| `snapshots/student2-legacy-security-audit/` | `fix/student-2-security-audit-legacy-2026-12-14` |
| `snapshots/student2-revised-security-audit/` | `fix/student-2-security-audit-revised-2026-12-14` |
| `snapshots/laravel-develop-dashboard/` | `legacy/develop-laravel-dashboard` |
| `snapshots/laravel-python-integrated/` | `legacy/laravel-python` |
| `snapshots/laravel-task-a/` | `legacy/task-a-laravel-python` |
| `snapshots/laravel-task-b/` | `legacy/task-b-laravel-python` |

## Duplicate references

- `backup/student-1-before-student2-baseline-2026-12-15` has the same Git tree as `backup/main-before-student2-baseline-2026-12-15`; both commit histories are retained as parents of this archive commit.
- `test/student-2-node-26-upgrade` points to the same commit as `backup/student-2-before-node26-2026-12-15`.
- `feature/student-2-node26-compatibility-test` and `integration/student-1-student-2-node26` are already ancestors of the current `main` history.

## History preservation

The archive commit has the current `main` commit and each distinct historical snapshot commit as parents. This keeps the original commits reachable after the old branch names are removed.

Contents are historical snapshots; they may contain older dependencies, runtime versions, or implementation states. Use the current `main` branch for the active project.