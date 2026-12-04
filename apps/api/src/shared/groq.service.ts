import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Groq from 'groq-sdk';

@Injectable()
export class GroqService {
  private readonly client: Groq;
  private readonly logger = new Logger(GroqService.name);
  readonly model: string;

  constructor(config: ConfigService) {
    this.model = config.get<string>('GROQ_MODEL', 'llama-3.3-70b-versatile');
    this.client = new Groq({ apiKey: config.get<string>('GROQ_API_KEY') || 'missing-groq-api-key' });
  }

  async completeJson(system: string, user: string): Promise<{ content: string; modelId: string }> {
    if (!process.env.GROQ_API_KEY) {
      throw new ServiceUnavailableException('GROQ_API_KEY is not configured.');
    }

    try {
      const response = await this.client.chat.completions.create({
        model: this.model,
        temperature: Number(process.env.GROQ_TEMPERATURE ?? 0),
        max_completion_tokens: Number(process.env.GROQ_MAX_TOKENS ?? 4096),
        response_format: { type: 'json_object' },
        messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
      });
      const content = response.choices[0]?.message?.content;
      if (!content) throw new Error('Groq returned an empty completion.');
      return { content, modelId: response.model || this.model };
    } catch (error: unknown) {
      const details = this.getSafeErrorDetails(error);
      const statusText = details.status ? ' (HTTP ' + details.status + ')' : '';
      this.logger.error('Groq request failed' + statusText + ': ' + details.message);
      throw new ServiceUnavailableException(
        'Groq request failed' + statusText + '. Check the API server logs for provider details.',
      );
    }
  }

  private getSafeErrorDetails(error: unknown): { status?: number; message: string } {
    const candidate = typeof error === 'object' && error !== null
      ? error as { status?: unknown; message?: unknown }
      : undefined;
    const status = typeof candidate?.status === 'number' ? candidate.status : undefined;
    const rawMessage = error instanceof Error
      ? error.message
      : typeof candidate?.message === 'string'
        ? candidate.message
        : 'Unknown Groq error';

    // Never allow a configured API key to appear in logs.
    const apiKey = process.env.GROQ_API_KEY;
    const redactedMessage = apiKey ? rawMessage.split(apiKey).join('[REDACTED]') : rawMessage;
    return {
      status,
      message: redactedMessage.replace(/\\s+/g, ' ').slice(0, 300),
    };
  }
}
