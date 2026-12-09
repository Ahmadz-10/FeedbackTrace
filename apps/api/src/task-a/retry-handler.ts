export interface RetryOptions {
  attempts?: number;
  delayMs?: number;
  shouldRetry?: (error: unknown) => boolean;
  wait?: (milliseconds: number) => Promise<void>;
}

/**
 * Small bounded retry for an individual model/schema/evidence operation.
 * BullMQ remains responsible for retrying an entire batch job.
 */
export async function withAnalysisRetry<T>(
  operation: (attempt: number) => Promise<T>,
  options: RetryOptions = {},
): Promise<T> {
  const attempts = Math.max(1, Math.min(3, Math.trunc(options.attempts ?? 2)));
  const delayMs = Math.max(0, options.delayMs ?? 250);
  const wait = options.wait ?? ((milliseconds: number) =>
    new Promise<void>((resolve) => setTimeout(resolve, milliseconds)));
  let lastError: unknown;

  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      return await operation(attempt);
    } catch (error) {
      lastError = error;
      if (attempt === attempts || (options.shouldRetry && !options.shouldRetry(error))) {
        throw error;
      }
      await wait(delayMs * attempt);
    }
  }
  throw lastError;
}
