import { describe, expect, it, vi } from 'vitest';
import { TaskAAnalysisService } from './task-a-analysis.service.js';

function createService(content: unknown) {
  const groq = {
    model: 'test-model',
    completeJson: vi.fn().mockResolvedValue({ content: JSON.stringify(content), modelId: 'test-model' }),
  };
  return { service: new TaskAAnalysisService(groq as never), groq };
}

describe('Task A analysis extraction', () => {
  it('keeps evidence offsets aligned after length-preserving privacy redaction', async () => {
    const source = 'Email aliif@example.edu. Antrean di loket terlalu lama.';
    const quote = 'Antrean di loket terlalu lama.';
    const { service, groq } = createService({
      mentions: [{
        aspect_code: 'service_speed',
        sentiment: 'negative',
        reason_type: 'dissatisfaction_driver',
        reason_category: 'long_waiting_time',
        reason_description: 'Waktu tunggu terlalu lama.',
        evidence_quotes: [quote],
      }],
    });

    const result = await service.analyzeComment(source, { allowProposedAspects: false, maxAspects: 5 });
    expect(groq.completeJson).toHaveBeenCalledOnce();
    expect(groq.completeJson.mock.calls[0][1]).not.toContain('aliif@example.edu');
    expect(result.qualityFlags).toContain('sensitive_data_redacted');
    expect(result.mentions[0].evidence[0]).toMatchObject({
      quote, startChar: source.indexOf(quote), endChar: source.indexOf(quote) + quote.length, status: 'valid',
    });
  });

  it('rejects hallucinated evidence and marks the finding for review', async () => {
    const { service } = createService({
      mentions: [{
        aspect_code: 'service_speed',
        sentiment: 'negative',
        reason_type: 'dissatisfaction_driver',
        reason_category: 'long_waiting_time',
        evidence_quotes: ['The service took three hours.'],
      }],
    });
    const result = await service.analyzeComment('Antrean cukup lama.', { allowProposedAspects: false, maxAspects: 5 });
    expect(result.mentions[0].evidence[0].status).toBe('invalid');
    expect(result.qualityFlags).toContain('invalid_evidence');
  });

  it('drops unknown aspects unless proposed aspects are enabled', async () => {
    const content = { mentions: [{
      aspect_code: 'campus_parking',
      aspect_label: 'Parkir kampus',
      sentiment: 'negative',
      reason_type: 'dissatisfaction_driver',
      reason_category: 'other_reason',
      evidence_quotes: ['parkir penuh'],
    }] };
    const { service } = createService(content);
    const rejected = await service.analyzeComment('parkir penuh', { allowProposedAspects: false, maxAspects: 5 });
    expect(rejected.mentions).toHaveLength(0);
    expect(rejected.qualityFlags).toContain('unsupported_aspect_dropped');
  });

  it('limits evidence count and rejects malformed extraction output', async () => {
    const { service } = createService({ mentions: [{
      aspect_code: 'service_speed',
      sentiment: 'negative',
      reason_type: 'dissatisfaction_driver',
      reason_category: 'long_waiting_time',
      evidence_quotes: ['one', 'two', 'three', 'four'],
    }] });
    await expect(service.analyzeComment('one two three four', { allowProposedAspects: false, maxAspects: 5 }))
      .rejects.toThrow(/schema/);
  });
  it('validates evidence independently of quote order and deduplicates repeated quotes', async () => {
    const { service } = createService({ mentions: [{
      aspect_code: 'service_speed',
      sentiment: 'negative',
      reason_type: 'dissatisfaction_driver',
      reason_category: 'long_waiting_time',
      evidence_quotes: ['Baris kedua lambat.', 'Baris pertama lama.', 'Baris kedua lambat.'],
    }] });
    const source = 'Baris pertama lama. Baris kedua lambat.';
    const result = await service.analyzeComment(source, { allowProposedAspects: false, maxAspects: 5 });
    expect(result.mentions[0].evidence).toHaveLength(2);
    expect(result.mentions[0].evidence.map((item) => item.status)).toEqual(['valid', 'valid']);
  });

  it('distinguishes output truncation from unsupported aspect codes', async () => {
    const { service } = createService({ mentions: [
      { aspect_code: 'service_speed', sentiment: 'negative', reason_type: 'dissatisfaction_driver', reason_category: 'long_waiting_time', evidence_quotes: ['antrean'] },
      { aspect_code: 'staff_responsiveness', sentiment: 'negative', reason_type: 'dissatisfaction_driver', reason_category: 'slow_or_no_response', evidence_quotes: ['respon'] },
    ] });
    const result = await service.analyzeComment('antrean dan respon', { allowProposedAspects: false, maxAspects: 1 });
    expect(result.mentions).toHaveLength(1);
    expect(result.qualityFlags).toContain('max_aspects_reached');
    expect(result.qualityFlags).not.toContain('unsupported_aspect_dropped');
  });

  it('flags a sentiment and reason-type mismatch for staff review', async () => {
    const { service } = createService({ mentions: [{
      aspect_code: 'service_speed',
      sentiment: 'negative',
      reason_type: 'satisfaction_driver',
      reason_category: 'long_waiting_time',
      evidence_quotes: ['antrean lama'],
    }] });
    const result = await service.analyzeComment('antrean lama', { allowProposedAspects: false, maxAspects: 5 });
    expect(result.qualityFlags).toContain('reason_sentiment_mismatch');
  });

});
