import { transcriptSchema } from "@/shared/post-meeting";
import { JobFailure } from "@/application/JobFailure";
export class FathomClient {
  constructor(
    private apiKey?: string,
    private http: typeof fetch = fetch,
  ) {}
  async transcript(recordingId: string) {
    if (!this.apiKey)
      throw new JobFailure(
        "FATHOM_NOT_CONFIGURED",
        "Set FATHOM_API_KEY to retrieve the transcript.",
        false,
      );
    if (!/^\d+$/.test(recordingId))
      throw new JobFailure(
        "INVALID_RECORDING_ID",
        "A numeric Fathom recording_id is required.",
        false,
      );
    let response: Response;
    try {
      response = await this.http(
        `https://api.fathom.ai/external/v1/recordings/${recordingId}/transcript`,
        {
          headers: { "X-Api-Key": this.apiKey },
          cache: "no-store",
          signal: AbortSignal.timeout(15000),
        },
      );
    } catch {
      throw new JobFailure(
        "FATHOM_UNAVAILABLE",
        "Fathom could not be reached.",
      );
    }
    if (!response.ok) {
      const retry = response.status === 429 || response.status >= 500;
      const seconds = Number(response.headers.get("retry-after"));
      throw new JobFailure(
        `FATHOM_HTTP_${response.status}`,
        `Fathom transcript request returned HTTP ${response.status}.`,
        retry,
        Number.isFinite(seconds) ? Math.max(0, seconds) * 1000 : undefined,
      );
    }
    const raw = await response.text();
    if (raw.length > 8 * 1024 * 1024)
      throw new JobFailure(
        "TRANSCRIPT_TOO_LARGE",
        "Fathom transcript exceeds the supported size; no content was truncated.",
        false,
      );
    let body;
    try {
      body = JSON.parse(raw);
    } catch {
      throw new JobFailure(
        "FATHOM_INVALID_RESPONSE",
        "Fathom returned invalid JSON.",
      );
    }
    if (body.transcript == null)
      throw new JobFailure(
        "TRANSCRIPT_NOT_READY",
        "Fathom has not returned a non-empty transcript yet.",
      );
    const parsed = transcriptSchema.safeParse(body.transcript);
    if (!parsed.success)
      throw new JobFailure(
        "FATHOM_INVALID_TRANSCRIPT",
        "Fathom returned an invalid or oversized transcript.",
        false,
      );
    return parsed.data;
  }
}
