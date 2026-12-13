"use client";
import { useEffect, useState } from "react";
import type { AdminMeeting } from "@/shared/admin";
import { adminApi, ist } from "./api";
import { MeetingTimeline } from "./MeetingDetailsCard";
import { Search, RefreshCw } from "lucide-react";
export function Verdict({
  verdict,
  score,
}: {
  verdict: string;
  score: number;
}) {
  return (
    <span className={`admin-badge ${verdict}`}>
      {verdict.replaceAll("_", " ")} · {score}/100
    </span>
  );
}
export default function MeetingAutomation({
  meetingId,
  meeting,
}: {
  meetingId: string;
  meeting?: AdminMeeting;
}) {
  const [data, setData] = useState<AdminMeeting | null>(null),
    [version, setVersion] = useState(0),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [transcriptSearch, setTranscriptSearch] = useState(""),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    let first = true;
    const load = () => {
      const include = first;
      first = false;
      return adminApi<AdminMeeting>(
        `meetings/${meetingId}/automation${include ? "?includeTranscript=true" : ""}`,
        { signal: controller.signal },
      )
        .then((value) => {
          setData((current) => ({ ...current, ...value }));
          setError("");
        })
        .catch((e) => {
          if (!controller.signal.aborted) setError(e.message);
        });
    };
    void load();
    const timer = setInterval(() => {
      void load();
    }, 15000);
    return () => {
      clearInterval(timer);
      controller.abort();
    };
  }, [meetingId, version]);
  const current = data?.analyses?.find((a) => a._id === data.currentAnalysisId),
    runs = data?.analysisRuns || [],
    latest = runs[0],
    pending = latest
      ? ["queued", "processing"].includes(latest.status)
      : ["queued", "processing"].includes(data?.analysisStatus || ""),
    failed = latest
      ? latest.status === "failed"
      : data?.analysisStatus === "analysis_failed",
    analysisError = failed
      ? latest?.error ||
        data?.analysisError ||
        "Analysis failed. Re-run to try again."
      : null,
    transcriptReady = Boolean(
      data?.transcribedAt ||
      (data &&
        ["transcribed", "analyzed"].includes(data.status) &&
        typeof data.transcript === "string"),
    );
  return (
    <section className="admin-automation" aria-label="Post-meeting insights">
      <h3 className="admin-automation-title">Post-meeting insights</h3>
      {!data ? (
        <p role="status">Loading post-meeting details…</p>
      ) : (
        <>
          <MeetingTimeline
            meeting={{ ...meeting, ...data }}
            analyzedAt={current?.createdAt}
          />
          <div className="admin-actions">
            <span className={`admin-badge ${data.status}`}>{data.status}</span>
            {data.fathomMeetingId && (
              <small>Fathom recording {data.fathomMeetingId}</small>
            )}
          </div>
          <h4>Thank-you email</h4>
          <p className="admin-muted">
            {data.thankYouSentAt
              ? `Sent ${ist(data.thankYouSentAt)}`
              : data.thankYouState === "needs_review"
                ? "Delivery needs review in Resend. Automatic resend is disabled."
                : data.thankYouJob?.status === "failed"
                  ? "Delivery failed. Check the email provider configuration."
                  : "Sent once after the meeting ends, by the background worker."}
          </p>
          {data.automationError && (
            <p className="admin-error">{data.automationError}</p>
          )}
          {data.thankYouJob?.status === "failed" &&
            data.thankYouState !== "needs_review" &&
            !data.thankYouSentAt && (
              <button
                className="admin-link"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    await adminApi(`meetings/${meetingId}/retry-thank-you`, {
                      method: "POST",
                      body: "{}",
                    });
                    setNotice("Thank-you email queued for retry.");
                    setVersion((v) => v + 1);
                  } catch (e) {
                    setError((e as Error).message);
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                Retry thank-you email
              </button>
            )}
          <h4 className="admin-verdict-title">AI verdict</h4>
          {analysisError && (
            <div role="alert" className="admin-error">
              <strong>Analysis failed</strong>
              <p>{analysisError}</p>
              <p>
                Your transcript and earlier analyses are preserved. Re-run
                analysis to try again.
              </p>
            </div>
          )}
          {current ? (
            <div className="admin-analysis-result">
              <div className="admin-ai-verdict-heading">
                <Verdict verdict={current.verdict} score={current.score} />
                <div
                  className="admin-score-ring"
                  role="img"
                  aria-label={`Score ${current.score} out of 100`}
                  style={{
                    background: `conic-gradient(${current.verdict === "interested" ? "#059669" : current.verdict === "not_interested" ? "#dc2626" : "#d97706"} ${current.score * 3.6}deg, var(--line) 0deg)`,
                  }}
                >
                  <span>
                    {current.score}
                    <small>/ 100</small>
                  </span>
                </div>
              </div>
              <small>
                Prompt version {current.promptVersion} ·{" "}
                {ist(current.createdAt)}
              </small>
              <p>{current.summary}</p>
              <strong>Reasons</strong>
              <ul>
                {current.reasons.map((reason, index) => (
                  <li key={index}>{reason}</li>
                ))}
              </ul>
              <div className="admin-next-step">
                <strong>Next step</strong>
                <p>{current.nextStep}</p>
              </div>
            </div>
          ) : (
            <p className="admin-muted">
              {transcriptReady
                ? "No successful analysis yet."
                : "Analysis starts after a transcript is available."}
            </p>
          )}
          <div className="admin-actions" style={{ marginTop: 18 }}>
            <button
              className="button secondary"
              disabled={busy || !transcriptReady || pending}
              onClick={async () => {
                setBusy(true);
                setError("");
                try {
                  const result = await adminApi<{ promptVersion: number }>(
                    `meetings/${meetingId}/analysis`,
                    {
                      method: "POST",
                      body: JSON.stringify({ requestKey: crypto.randomUUID() }),
                    },
                  );
                  setNotice(
                    `Analysis queued with active prompt version ${result.promptVersion}. Earlier analyses are preserved.`,
                  );
                  setVersion((v) => v + 1);
                } catch (e) {
                  setError((e as Error).message);
                } finally {
                  setBusy(false);
                }
              }}
            >
              <RefreshCw size={14} aria-hidden="true" />
              {pending
                ? "Analysis queued / processing…"
                : current || failed
                  ? "Re-run analysis"
                  : "Run analysis"}
            </button>
            <button
              className="admin-link"
              disabled={busy}
              onClick={() => setVersion((v) => v + 1)}
            >
              Refresh
            </button>
          </div>
          {!!runs.length && (
            <details className="admin-history">
              <summary>Analysis runs ({runs.length})</summary>
              {runs.map((run) => (
                <p key={run._id}>
                  <span className="admin-badge">{run.status}</span> Prompt
                  version {run.promptVersion} · {ist(run.createdAt)}
                  {run.error && (
                    <span className="admin-error">{run.error}</span>
                  )}
                </p>
              ))}
            </details>
          )}
          {!!data.analyses?.length && (
            <details className="admin-history">
              <summary>Analysis history ({data.analyses.length})</summary>
              {data.analyses.map((analysis) => (
                <article className="admin-analysis-result" key={analysis._id}>
                  <Verdict verdict={analysis.verdict} score={analysis.score} />
                  <small>
                    Prompt version {analysis.promptVersion} ·{" "}
                    {ist(analysis.createdAt)}
                  </small>
                  <p>{analysis.summary}</p>
                  <ul>
                    {analysis.reasons.map((reason, i) => (
                      <li key={i}>{reason}</li>
                    ))}
                  </ul>
                  <p>
                    <strong>Next step:</strong> {analysis.nextStep}
                  </p>
                </article>
              ))}
            </details>
          )}
          <details className="admin-history admin-transcript-panel">
            <summary>Transcript</summary>
            <div className="admin-transcript-body">
              {data.transcript ? (
                <>
                  <label className="admin-transcript-search">
                    Search transcript
                    <span>
                      <Search size={15} aria-hidden="true" />
                      <input
                        type="search"
                        placeholder="Search within this conversation…"
                        value={transcriptSearch}
                        onChange={(event) =>
                          setTranscriptSearch(event.target.value)
                        }
                      />
                    </span>
                  </label>
                  {data.transcript
                    .split("\n")
                    .some((line) =>
                      line
                        .toLowerCase()
                        .includes(transcriptSearch.toLowerCase().trim()),
                    ) ? (
                    <pre
                      className="admin-transcript"
                      tabIndex={0}
                      aria-label="Transcript content"
                    >
                      {data.transcript
                        .split("\n")
                        .filter((line) =>
                          line
                            .toLowerCase()
                            .includes(transcriptSearch.toLowerCase().trim()),
                        )
                        .join("\n")}
                    </pre>
                  ) : (
                    <p className="admin-muted" role="status">
                      No transcript lines match your search.
                    </p>
                  )}
                </>
              ) : (
                <p className="admin-muted">
                  {transcriptReady ? (
                    "No speech was captured in this recording."
                  ) : (
                    <>
                      No transcript is attached yet. Check Unmatched recordings
                      if Fathom could not link this meeting.
                    </>
                  )}
                </p>
              )}
            </div>
          </details>
        </>
      )}
      {notice && (
        <p role="status" className="admin-success">
          {notice}
        </p>
      )}
      {error && (
        <p role="alert" className="admin-error">
          {error}
        </p>
      )}
    </section>
  );
}
