export class AdminError extends Error {
  bookingPending?: boolean;
  constructor(
    public status: number,
    public code: string,
    message: string,
    public retryable = false,
    public writeNotCommitted = false,
  ) {
    super(message);
  }
}
