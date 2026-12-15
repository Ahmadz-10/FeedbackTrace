ALTER TABLE "feedback_records"
  ADD COLUMN "question_text" VARCHAR(2000),
  ADD COLUMN "diagnostic_dimension" VARCHAR(40),
  ADD COLUMN "respondent_id" VARCHAR(100),
  ADD COLUMN "respondent_groups" JSONB,
  ADD COLUMN "group_eligible_counts" JSONB;

ALTER TABLE "feedback_records"
  ADD CONSTRAINT "feedback_records_diagnostic_dimension_check"
    CHECK ("diagnostic_dimension" IS NULL OR "diagnostic_dimension" IN (
      'condition', 'frequency', 'impact', 'reason', 'resolution_status'
    ));

CREATE INDEX "feedback_records_respondent_id_idx"
  ON "feedback_records"("respondent_id");

ALTER TABLE "feedback_analyses"
  ADD COLUMN "diagnostic_findings" JSONB,
  ADD COLUMN "finding_relationship" JSONB;

CREATE TABLE "finding_relationship_reviews" (
  "id" SERIAL NOT NULL,
  "feedback_analysis_id" INTEGER NOT NULL,
  "reviewer_id" INTEGER,
  "action" VARCHAR(20) NOT NULL,
  "previous_type" VARCHAR(30) NOT NULL,
  "new_type" VARCHAR(30) NOT NULL,
  "note" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "finding_relationship_reviews_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "finding_relationship_reviews_feedback_analysis_id_fkey"
    FOREIGN KEY ("feedback_analysis_id") REFERENCES "feedback_analyses"("id")
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "finding_relationship_reviews_reviewer_id_fkey"
    FOREIGN KEY ("reviewer_id") REFERENCES "users"("id")
    ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX "finding_relationship_reviews_feedback_analysis_id_created_at_idx"
  ON "finding_relationship_reviews"("feedback_analysis_id", "created_at");
CREATE INDEX "finding_relationship_reviews_reviewer_id_idx"
  ON "finding_relationship_reviews"("reviewer_id");

ALTER TABLE "feedback_batches"
  ALTER COLUMN "schema_version" SET DEFAULT '1.1';
