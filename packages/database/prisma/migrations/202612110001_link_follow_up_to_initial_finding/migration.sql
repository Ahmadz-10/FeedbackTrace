ALTER TABLE "feedback_records"
  ADD COLUMN "related_finding_code" VARCHAR(100);

ALTER TABLE "feedback_records"
  ADD CONSTRAINT "feedback_records_related_finding_stage_check"
    CHECK ("related_finding_code" IS NULL OR "response_stage" = 'follow_up');

CREATE INDEX "feedback_records_related_finding_code_idx"
  ON "feedback_records"("related_finding_code");
