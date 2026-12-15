# Student 1 — Adaptive Feedback Form Generation

**Research component:** Sistem Pengelolaan Umpan Balik untuk Quality Assurance yang Berkesinambungan: Komponen Pembuatan Isian Umpan Balik Adaptif dan Tersegmentasi Berbasis Generative AI.

**Branch:** `feature/student-1-adaptive-form-generation`

## Progress at repository restructure

<badge>Scaffold started · feature implementation not complete</badge>

The shared dashboard now contains an Adaptive Forms workspace scaffold and shared Zod contracts for a generated form, questions, approved findings and follow-up target criteria. There is not yet a production form-generation API, persistence, approval/publishing workflow, eligibility engine, or distribution module. The scaffold must not be counted as a completed form-builder feature.

## Segment checklist

### Segment 1 — Requirement and Indicator Analysis
**Status: In progress / specification required**

- [ ] Verify the institutional context and available public references for EDOM and Layanan Unit.
- [ ] Keep Layanan Unit as the initial prototype focus; do not claim that a proposed Form 1 is an official UMB questionnaire.
- [ ] Define the academic-administration service domain and five-to-ten initial service aspects/indicators with the project supervisor.
- [ ] Define the Form 1 purpose, audience, eligibility pre-check (whether the respondent used the service), rating scale and open-ended prompts.
- [ ] Distinguish reusable core questions from optional domain-specific questions.
- [ ] Produce an indicator-to-question mapping and a reviewable Form 1 specification.

**Acceptance:** one Form 1 blueprint exists, every question maps to an indicator, and the instrument is reviewed for clarity, bias, duplication and service-use relevance.

### Segment 2 — Initial AI Form Generation
**Status: Not implemented; shared UI/contracts scaffold only**

- [ ] Build a NestJS `FormBuilderModule` under `apps/api/src/form-builder`.
- [ ] Add a staff-only endpoint to generate Form 1 from objective, service domain and approved indicators.
- [ ] Reuse the shared `GroqService`; do not create a second Groq client.
- [ ] Version prompts and record model/prompt/schema metadata.
- [ ] Validate model output against `formGenerationRequestSchema` / `adaptiveFeedbackFormSchema`.
- [ ] Return structured question types, options, required flags and indicator mapping.
- [ ] Add prompt fixtures and unit tests for malformed JSON, invalid question types, duplicates and missing mappings.

**Acceptance:** generated Form 1 is schema-valid, indicator-linked, bounded by the agreed question count and returned without publishing automatically.

### Segment 3 — Form Validation and Management
**Status: Not implemented**

- [ ] Design Prisma entities for forms, form versions, questions, status and review history.
- [ ] Add draft, edited, approved, published and archived states.
- [ ] Implement staff edit, regenerate, preview, approve and reject actions.
- [ ] Keep approved versions immutable or create a new version when edited.
- [ ] Reject questions that are ambiguous, leading, repetitive, biased or unsupported by indicators.
- [ ] Record the reviewer, timestamp, action and note.
- [ ] Add API and UI tests for each state transition and unauthorized access.

**Acceptance:** staff can revise and approve a valid form; unapproved forms cannot be distributed.

### Segment 4 — Adaptive Follow-up Form Generation
**Status: Not implemented; approved-finding contract scaffold exists**

- [ ] Consume only the Student 2 approved-finding endpoint and validate with `approvedFeedbackFindingSchema`.
- [ ] Select issues requiring investigation and create a documented mapping from findings to diagnostic questions.
- [ ] Generate no more than three follow-up forms for the main demonstration (Form 2A, 2B and 2C).
- [ ] Cover diagnostic dimensions such as condition, frequency, impact, process and resolution where relevant.
- [ ] Include related finding IDs and a rationale for each question.
- [ ] Preserve differences between positive, negative, neutral and minority experiences.
- [ ] Require staff review before publishing any generated follow-up form.

**Acceptance:** every follow-up question links to an approved finding or approved investigation objective; the system rejects pending/rejected findings and respects the form-count limit.

### Segment 5 — Respondent Segmentation and Distribution
**Status: Not implemented**

- [ ] Define deterministic eligibility rules for affected students, unaffected users, potentially affected students and previously resolved cases.
- [ ] Allow overlapping groups when a respondent has multiple relevant service experiences.
- [ ] Use pseudonymous respondent IDs and store any identity mapping separately with restricted access.
- [ ] Confirm consent and permitted contact mechanism before linking initial and follow-up rounds.
- [ ] Support re-recruitment or group-specific links for anonymous Form 1 datasets that have no approved linkage key.
- [ ] Prevent distribution to respondents who do not meet the approved criteria.
- [ ] Record distribution status and response links without exposing direct identifiers to the LLM.

**Acceptance:** test fixtures demonstrate correct eligible/ineligible decisions, overlapping groups, anonymized records and anonymous-survey fallback.

### Segment 6 — Integration and Evaluation
**Status: Not implemented**

- [ ] Integrate Student 2 finding/target-criteria outputs with the form builder.
- [ ] Demonstrate Form 1 → initial response → approved findings → Forms 2A/2B/2C → targeted response.
- [ ] Ask domain experts to assess relevance, clarity, neutrality, indicator alignment and follow-up usefulness.
- [ ] Test form edit/approve/publish permissions and respondent eligibility rules.
- [ ] Evaluate usability and end-to-end reliability.
- [ ] Document limitations, prompt/model versions, test cases and error analysis.

**Acceptance:** the full two-stage form-generation path runs in the demo with staff approval gates and a reproducible evaluation report.

## Individual deliverables

- Form 1 AI generation API and prompt/version documentation.
- Form management, validation and staff approval interface.
- Follow-up Form 2A/2B/2C generation.
- Respondent segmentation and distribution workflow.
- Contract/integration tests and an expert/usability evaluation report.
