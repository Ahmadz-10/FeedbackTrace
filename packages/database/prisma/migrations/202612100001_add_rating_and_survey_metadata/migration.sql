ALTER TABLE "feedback_batches"
  ADD COLUMN "survey_period" VARCHAR(50),
  ADD COLUMN "service_domain" VARCHAR(120),
  ADD COLUMN "taxonomy_version" VARCHAR(40) NOT NULL DEFAULT 'taxonomy-v1';

ALTER TABLE "feedback_records"
  ADD COLUMN "response_stage" VARCHAR(20),
  ADD COLUMN "form_id" VARCHAR(20),
  ADD COLUMN "respondent_group" VARCHAR(50),
  ADD COLUMN "rating_score" DOUBLE PRECISION,
  ADD COLUMN "rating_scale_min" DOUBLE PRECISION,
  ADD COLUMN "rating_scale_max" DOUBLE PRECISION;

ALTER TABLE "feedback_records"
  ADD CONSTRAINT "feedback_records_stage_check"
    CHECK ("response_stage" IS NULL OR "response_stage" IN ('initial', 'follow_up')),
  ADD CONSTRAINT "feedback_records_form_check"
    CHECK ("form_id" IS NULL OR "form_id" IN ('FORM-1', 'FORM-2A', 'FORM-2B', 'FORM-2C')),
  ADD CONSTRAINT "feedback_records_form_stage_check"
    CHECK (
      "form_id" IS NULL OR "response_stage" IS NULL OR
      ("form_id" = 'FORM-1' AND "response_stage" = 'initial') OR
      ("form_id" IN ('FORM-2A', 'FORM-2B', 'FORM-2C') AND "response_stage" = 'follow_up')
    ),
  ADD CONSTRAINT "feedback_records_respondent_group_check"
    CHECK ("respondent_group" IS NULL OR "respondent_group" IN (
      'affected_students', 'unaffected_users', 'potentially_affected_students', 'previously_resolved_cases'
    )),
  ADD CONSTRAINT "feedback_records_rating_check"
    CHECK (
      ("rating_score" IS NULL AND "rating_scale_min" IS NULL AND "rating_scale_max" IS NULL) OR
      ("rating_score" IS NOT NULL AND "rating_scale_min" IS NOT NULL AND "rating_scale_max" IS NOT NULL
        AND "rating_scale_min" < "rating_scale_max"
        AND "rating_score" >= "rating_scale_min" AND "rating_score" <= "rating_scale_max")
    );

CREATE INDEX "feedback_records_response_stage_form_id_idx"
  ON "feedback_records"("response_stage", "form_id");
CREATE INDEX "feedback_batches_survey_period_service_domain_idx"
  ON "feedback_batches"("survey_period", "service_domain");
