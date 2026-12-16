import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Groq from 'groq-sdk';

@Injectable()
export class GroqService {
  private readonly logger = new Logger(GroqService.name);
  private readonly client: Groq;
  readonly model: string;

  constructor(config: ConfigService) {
    const configuredModel = config.get<string>('GROQ_MODEL')?.trim();
    const retiredModel = 'llama-3.3-70b-versatile';
    const replacementModel = 'openai/gpt-oss-120b';

    // Groq shut down llama-3.3-70b-versatile for free/developer tiers on 2026-08-16.
    // Replace this known retired default so existing local .env files do not keep breaking analysis.
    this.model = !configuredModel || configuredModel === retiredModel
      ? replacementModel
      : configuredModel;

    if (configuredModel === retiredModel) {
      this.logger.warn(
        'GROQ_MODEL is set to retired model llama-3.3-70b-versatile. Using openai/gpt-oss-120b; update your local .env.',
      );
    }

    this.client = new Groq({
      apiKey: config.get<string>('GROQ_API_KEY') || 'missing-groq-api-key',
    });
  }

  async completeJson(system: string, user: string): Promise<{ content: string; modelId: string }> {
    if (!process.env.GROQ_API_KEY) throw new ServiceUnavailableException('GROQ_API_KEY is not configured.');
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
    } catch (error) {
      const details = error && typeof error === 'object'
        ? error as {
            name?: unknown;
            message?: unknown;
            status?: unknown;
            statusCode?: unknown;
            code?: unknown;
            request_id?: unknown;
            cause?: unknown;
          }
        : {};
      const status = typeof details.status === 'number'
        ? details.status
        : typeof details.statusCode === 'number' ? details.statusCode : undefined;
      const code = typeof details.code === 'string' ? details.code : undefined;
      const name = typeof details.name === 'string' ? details.name : 'UnknownError';
      const rawMessage = typeof details.message === 'string' ? details.message
        : error instanceof Error ? error.message : 'Unknown provider error';
      const causeMessage = details.cause instanceof Error ? details.cause.message : undefined;
      const safeMessage = (causeMessage ? rawMessage + ' (' + causeMessage + ')' : rawMessage)
        .replace(/gsk_[A-Za-z0-9_-]+/g, '[redacted]')
        .replace(/Bearer\\s+\\S+/gi, 'Bearer [redacted]')
        .slice(0, 500);

      let guidance = 'Check the Worker terminal and Groq service status.';
      if (status === 401) guidance = 'The Groq API key was rejected. Check GROQ_API_KEY in the project .env.';
      else if (status === 403) guidance = 'The Groq project or key does not have permission to use this model.';
      else if (status === 404 || code === 'model_not_found') {
        guidance = 'The configured Groq model is unavailable. Set GROQ_MODEL=openai/gpt-oss-120b in .env and restart API and Worker.';
      } else if (status === 429) guidance = 'Groq rate limit or usage quota was reached. Check Groq Console limits and retry later.';
      else if (status !== undefined && status >= 500) guidance = 'Groq returned a temporary server error. Retry after the provider recovers.';
      else if (!status) guidance = 'Check internet connectivity, DNS, firewall, and the Worker terminal for the underlying connection error.';

      const requestId = typeof details.request_id === 'string' ? details.request_id : undefined;
      this.logger.error(JSON.stringify({
        event: 'groq_request_failed',
        model: this.model,
        name,
        status: status ?? null,
        code: code ?? null,
        requestId: requestId ?? null,
        message: safeMessage,
      }));

      const statusLabel = status ? 'HTTP ' + status : name;
      throw new ServiceUnavailableException(
        'Groq request failed (' + statusLabel + (code ? ', ' + code : '') + '): ' + safeMessage + ' ' + guidance,
      );
    }
  }
}
