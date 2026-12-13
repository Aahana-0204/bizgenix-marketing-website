export class JobFailure extends Error {
  constructor(
    public code: string,
    message: string,
    public retryable = true,
    public retryAfterMs?: number,
  ) {
    super(message);
  }
}
