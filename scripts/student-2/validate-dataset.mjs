import { readFile } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const base = resolve(root, 'apps/api/src/student-feedback-intelligence/datasets/v1');
const manifest = JSON.parse(await readFile(resolve(base, 'split-manifest.json'), 'utf8'));
const files = ['train', 'development', 'test'];
const allowedSentiments = new Set(['positive', 'negative', 'neutral', 'mixed']);
const allowedGroups = new Set(['affected_students','unaffected_users','potentially_affected_students','previously_resolved_cases']);
const aspectCodes = new Set(['procedure_clarity','information_consistency','service_speed','staff_responsiveness','staff_professionalism','service_accessibility','digital_service_usability','requirement_clarity','service_availability','other']);
const reasonCodes = new Set(['unclear_instructions','conflicting_information','long_waiting_time','slow_or_no_response','unhelpful_or_unprofessional_staff','hard_to_access','system_technical_issue','clear_guidance','fast_service','helpful_professional_staff','other_reason']);
const ids = new Set();
const respondents = new Map();
const counts = { train: 0, development: 0, test: 0, initial: 0, follow_up: 0 };
for (const split of files) {
 const content = await readFile(resolve(base, split + '.jsonl'), 'utf8');
 const lines = content.split(/\r?\n/).map(x => x.trim()).filter(Boolean);
 if (!lines.length) throw new Error(split + ' split is empty');
 for (let index=0; index<lines.length; index++) {
  let row;
  try { row = JSON.parse(lines[index]); } catch { throw new Error(split + ' line ' + (index+1) + ' is invalid JSON'); }
  const required = ['feedback_id','respondent_id','stage','form_id','respondent_group','text','sentiment','aspects','reason_categories','evidence_quotes','source_type','annotation_status'];
  for (const key of required) if (!(key in row)) throw new Error(split + ' line ' + (index+1) + ' missing ' + key);
  if (ids.has(row.feedback_id)) throw new Error('Duplicate feedback_id: ' + row.feedback_id);
  ids.add(row.feedback_id);
  if (respondents.has(row.respondent_id) && respondents.get(row.respondent_id) !== split) throw new Error('Respondent leakage: ' + row.respondent_id);
  respondents.set(row.respondent_id, split);
  if (!row.text.trim() || !allowedSentiments.has(row.sentiment) || !allowedGroups.has(row.respondent_group)) throw new Error('Invalid required value in ' + row.feedback_id);
  if (!Array.isArray(row.aspects) || !row.aspects.length || row.aspects.some(x => !aspectCodes.has(x))) throw new Error('Invalid aspects in ' + row.feedback_id);
  if (!Array.isArray(row.reason_categories) || !row.reason_categories.length || row.reason_categories.some(x => !reasonCodes.has(x))) throw new Error('Invalid reason_categories in ' + row.feedback_id);
  if (!Array.isArray(row.evidence_quotes) || !row.evidence_quotes.length || row.evidence_quotes.some(q => !q || !row.text.includes(q))) throw new Error('Evidence quote not found in source text for ' + row.feedback_id);
  if (row.stage === 'initial' && row.form_id !== 'FORM-1') throw new Error('Initial stage must use FORM-1: ' + row.feedback_id);
  if (row.stage === 'follow_up' && !['FORM-2A','FORM-2B','FORM-2C'].includes(row.form_id)) throw new Error('Invalid follow-up form: ' + row.feedback_id);
  if (!['initial','follow_up'].includes(row.stage)) throw new Error('Invalid stage: ' + row.feedback_id);
  if (row.source_type !== 'synthetic' || row.annotation_status !== 'provisional_synthetic_label_not_human_validated') throw new Error('Dataset provenance/label status missing for ' + row.feedback_id);
  counts[split]++;
  counts[row.stage]++;
 }
}
if (ids.size !== manifest.total_records) throw new Error('Manifest total_records does not match validated rows');
for (const split of files) if (counts[split] !== manifest.counts[split]) throw new Error('Manifest count mismatch for ' + split);
for (const stage of ['initial','follow_up']) if (counts[stage] !== manifest.counts[stage]) throw new Error('Manifest count mismatch for ' + stage);
if (!manifest.label_status.includes('double annotation')) throw new Error('Manifest must disclose human validation requirement');
process.stdout.write('Student 2 dataset validation passed: ' + ids.size + ' records; train=' + counts.train + ', development=' + counts.development + ', test=' + counts.test + '; initial=' + counts.initial + ', follow_up=' + counts.follow_up + '.\n');
