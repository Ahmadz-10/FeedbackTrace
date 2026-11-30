import {
  ASPECT_TAXONOMY,
  REASON_CATEGORIES,
  TASK_A_PIPELINE_VERSION,
  TASK_A_PROMPT_VERSION,
  TASK_A_SCHEMA_VERSION,
} from '@feedbacktrace/contracts';

export {
  ASPECT_TAXONOMY,
  REASON_CATEGORIES,
  TASK_A_PIPELINE_VERSION,
  TASK_A_PROMPT_VERSION,
  TASK_A_SCHEMA_VERSION,
};

export const ASPECT_BY_CODE: Map<string, (typeof ASPECT_TAXONOMY)[number]> =
  new Map(ASPECT_TAXONOMY.map((aspect) => [aspect.code, aspect]));
