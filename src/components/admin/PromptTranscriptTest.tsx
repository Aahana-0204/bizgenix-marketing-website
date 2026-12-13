"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { AdminMeeting } from "@/shared/admin";
import { adminApi, ist } from "./api";
import Drawer from "./Drawer";

export default function PromptTranscriptTest({
  activeVersion,
  onClose,
}: {
  activeVersion: number;
  onClose: () => void;
}) {
  const [meetings, setMeetings] = useState<AdminMeeting[]>([]),
    [selected, setSelected] = useState(""),
    [loading, setLoading] = useState(true),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [queued, setQueued] = useState<{
      meetingId: string;
      promptVersion: number;
    } | null>(null);
  const submitting = useRef(false);
  useEffect(() => {
    const controller = new AbortController();
    Promise.all(
      ["transcribed", "analyzed"].map((status) =>
        adminApi<{ meetings: AdminMeeting[] }>(`meetings?status=${status}`, {
          signal: controller.signal,
        }),
      ),
    )
      .then((responses) => {
        if (controller.signal.aborted) return;
        setMeetings(
          Array.from(
            new Map(
              responses
                .flatMap((response) => response.meetings)
                .map((meeting) => [meeting._id, meeting]),
            ).values(),
          ),
        );
        setLoading(false);
      })
      .catch((failure) => {
        if (!controller.signal.aborted) {
          setError(failure.message);
          setLoading(false);
        }
      });
    return () => controller.abort();
  }, []);
  async function run() {
    if (!selected || submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setError("");
    try {
      const result = await adminApi<{ promptVersion: number }>(
        `meetings/${encodeURIComponent(selected)}/analysis`,
        {
          method: "POST",
          body: JSON.stringify({ requestKey: crypto.randomUUID() }),
        },
      );
      setQueued({ meetingId: selected, promptVersion: result.promptVersion });
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }
  return (
    <Drawer
      title="Test on transcript"
      description="Run the active published prompt against a stored meeting transcript. Existing analyses remain in history."
      className="admin-prompt-test-drawer"
      open
      onClose={() => {
        if (!busy) onClose();
      }}
      footer={
        <>
          <button
            className="button secondary"
            disabled={busy}
            onClick={onClose}
          >
            Cancel
          </button>
          <button
            className="button"
            disabled={loading || busy || !selected || Boolean(queued)}
            onClick={() => void run()}
          >
            {busy ? "Queueing analysis..." : "Run test analysis"}
          </button>
        </>
      }
    >
      <p className="admin-prompt-test-version">
        Active prompt version {activeVersion}
      </p>
      {loading ? (
        <p role="status">Loading stored transcripts...</p>
      ) : (
        <>
          <label>
            Meeting transcript
            <select
              value={selected}
              disabled={busy}
              onChange={(event) => {
                setSelected(event.target.value);
                setQueued(null);
                setError("");
              }}
            >
              <option value="">Select a meeting</option>
              {meetings.map((meeting) => (
                <option key={meeting._id} value={meeting._id}>
                  {meeting.lead?.companyName ||
                    meeting.lead?.fullName ||
                    "Meeting"}{" "}
                  - {ist(meeting.startUtc)}
                </option>
              ))}
            </select>
          </label>
          <p className="admin-muted">
            Recent transcribed and analyzed meetings are listed. Results are
            processed by the existing background worker.
          </p>
          {!meetings.length && (
            <p>
              No stored transcript is available yet. Complete and transcribe a
              meeting before testing.
            </p>
          )}
        </>
      )}
      {queued && (
        <div className="admin-prompt-test-result">
          <p role="status" className="admin-success">
            Analysis queued with active prompt version {queued.promptVersion}.
            Earlier analyses are preserved.
          </p>
          <Link
            className="button secondary"
            href={`/admin/meetings?meeting=${encodeURIComponent(queued.meetingId)}`}
          >
            View analysis in meeting
          </Link>
        </div>
      )}
      {error && (
        <p role="alert" className="admin-error">
          {error}
        </p>
      )}
    </Drawer>
  );
}
