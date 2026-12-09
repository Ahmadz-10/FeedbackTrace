# FeedbackTrace — Combined Development Progress

## Updated research title

**Sistem Pengelolaan Umpan Balik untuk Quality Assurance yang Berkesinambungan: Komponen Pembuatan Isian Umpan Balik dan Penilaian Berbasis Kecerdasan Buatan**

## Current branch model

- `main`: shared integration and runnable demo baseline.
- `feature/student-1-adaptive-form-generation`: Proposal 1.
- `feature/student-2-feedback-intelligence`: Proposal 2.

## Progress summary

| Workstream | Segment | Current assessment | Main next deliverable |
|---|---|---|---|
| Student 1 | 1 Requirements and indicators | In progress | Form 1 specification and indicator mapping |
| Student 1 | 2 Initial form generation | Scaffold only | FormBuilderModule and generation API |
| Student 1 | 3 Form validation/management | Not started | Persistence and staff approval workflow |
| Student 1 | 4 Adaptive follow-up generation | Contract scaffold | Forms 2A/2B/2C from approved findings |
| Student 1 | 5 Respondent segmentation/distribution | Not started | Eligibility rules and pseudonymous targeting |
| Student 1 | 6 Integration/evaluation | Not started | End-to-end two-stage demo and expert evaluation |
| Student 2 | 1 Dataset and analysis preparation | Partial | 150–300 labelled synthetic comments + guide |
| Student 2 | 2 Initial feedback intelligence | In progress | Stage-aware metadata, rating/text integration and test coverage |
| Student 2 | 3 Consolidation/evidence | In progress | Dataset validation of evidence, grouping and minority handling |
| Student 2 | 4 Problem identification | Not started | Initial issues and target-group criteria |
| Student 2 | 5 Detailed feedback intelligence | Not started | Follow-up analysis linked to initial findings |
| Student 2 | 6 Integrated assessment/evaluation | Partial | Full two-stage evaluation and expert usefulness assessment |

## Shared milestones and dependencies

1. **Shared baseline:** Next.js, NestJS, Prisma/PostgreSQL, Redis/BullMQ, staff authentication and Groq service.
2. **Data contract freeze:** Form metadata, stage identifiers, approved finding handoff, target criteria, respondent group codes and question-response schema.
3. **Initial survey ready:** Student 1 Form 1 specification and Student 2 import/analysis schema.
4. **Initial findings ready:** Student 2 evidence-backed findings reviewed by staff.
5. **Follow-up generation ready:** Student 1 uses approved findings and target criteria only.
6. **Detailed response ready:** targeted follow-up responses include stage/form/finding/group references and pseudonymous respondent IDs.
7. **Integrated assessment:** Student 2 combines both stages; staff evaluates evidence and usability.

## Definition of done for each segment

A segment is completed only when:
- implementation is committed to the correct student branch;
- tests cover valid, invalid and edge-case inputs;
- API/request/response contracts are documented;
- UI reflects the actual state (no fake live results);
- privacy and human approval gates are implemented where required;
- pull request into main passes build, tests and review;
- demo instructions and evidence of testing are recorded.

## Important scope boundaries

The prototype targets Universitas Mercu Buana's academic-administration service context, focusing initially on Layanan Unit. Public EDOM/Layanan Unit context is a reference for instrument design, not a claim that the proposed form reproduces UMB's internal questionnaire. Synthetic data must be clearly labelled, and performance on synthetic data cannot be generalized to real students.

IPA, university-document retrieval/RAG and automated service-improvement recommendations are not part of the new two-student workload. Their focused source files are retained under `archive/legacy-task-b-ipa/`, while the complete pre-split Task A + Task B Node.js version is available on `archive/pre-student-split-task-a-task-b`.
