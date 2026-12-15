# Archive and scope notes

## Former Task A + Task B version

- Canonical historical archive branch: `archive/pre-student-split-task-a-task-b`.
- The former Task A feedback-intelligence and Task B decision-intelligence work is retained in Git history and the archive branch.
- The old Task B IPA service is retained in `archive/legacy-task-b-ipa/` in the current project tree for historical reference only.
- The old document RAG and recommendation preview screens are not part of the current proposal and must not be described as complete features.

## Current proposal scope

The active proposal is a combined Student 1 + Student 2 system:

- Student 1: Adaptive Feedback Form Generation.
- Student 2: Student Feedback Intelligence.

The scope mapping and implementation status are documented in `PROPOSAL-SCOPE-MAPPING.md`, `docs/development/student-1-progress.md` and `docs/development/student-2-progress.md`.

## Important status distinction

The Student 1 Adaptive Forms dashboard and shared contracts are scaffolding. The production form-generation API, persistence/versioning, staff approval/publishing, deterministic eligibility and distribution are not implemented in this baseline. Student 2 has the developed analysis and follow-up intelligence backend, but a full approved Form 1 → Form 2 production workflow still requires Student 1 implementation and end-to-end verification.
