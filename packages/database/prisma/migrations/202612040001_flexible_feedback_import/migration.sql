-- Allow feedback datasets that contain only comment text.
ALTER TABLE "feedback_records"
  ALTER COLUMN "question_id" DROP NOT NULL;

-- Preserve whether a feedback identifier came from the source or was generated during import.
ALTER TABLE "feedback_records"
  ADD COLUMN "feedback_id_generated" BOOLEAN NOT NULL DEFAULT false;
