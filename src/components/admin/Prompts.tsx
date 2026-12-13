"use client";
import { useEffect, useRef, useState } from "react";
import {
  Plus,
  Save,
  FlaskConical,
  Eye,
  RotateCcw,
  Trash2,
  Info,
} from "lucide-react";
import { adminApi, ist } from "./api";
import Drawer from "./Drawer";
import PromptTranscriptTest from "./PromptTranscriptTest";
import {
  composePrompt,
  splitPrompt,
  judgingParameters,
  type JudgingParameter,
} from "@/shared/prompt-editor";
import { promptInput } from "@/shared/post-meeting";

type Prompt = {
  _id: string;
  text: string;
  version: number;
  isActive: boolean;
  updatedBy: string;
  createdAt: string;
};
type Response = { active: Prompt; prompts: Prompt[]; total: number };
export default function Prompts() {
  const [text, setText] = useState(""),
    [parameters, setParameters] = useState<JudgingParameter[]>([]),
    [active, setActive] = useState<Prompt | null>(null),
    [history, setHistory] = useState<Prompt[]>([]),
    [total, setTotal] = useState(0),
    [page, setPage] = useState(1),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false),
    [loading, setLoading] = useState(true),
    [viewing, setViewing] = useState<Prompt | null>(null),
    [testing, setTesting] = useState(false);
  const hydrated = useRef(false),
    submitting = useRef(false);
  function loadDraft(raw: string) {
    const draft = splitPrompt(raw);
    setText(draft.text);
    setParameters(draft.parameters);
  }
  useEffect(() => {
    const controller = new AbortController();
    adminApi<Response>("prompts?page=" + page, { signal: controller.signal })
      .then((data) => {
        if (controller.signal.aborted) return;
        setActive(data.active);
        setHistory(data.prompts);
        setTotal(data.total);
        setLoading(false);
        if (!hydrated.current) {
          loadDraft(data.active.text);
          hydrated.current = true;
        }
      })
      .catch((failure) => {
        if (!controller.signal.aborted) {
          setError(failure.message);
          setLoading(false);
        }
      });
    return () => controller.abort();
  }, [page]);
  const validation = judgingParameters.safeParse(parameters);
  const compiled = validation.success
    ? composePrompt(text, validation.data)
    : "";
  const valid =
    validation.success && text.trim().length >= 20 && compiled.length <= 30000;
  const dirty = Boolean(
    active && (!validation.success || compiled !== active.text),
  );
  const points = parameters.reduce(
    (sum, parameter) => sum + parameter.weight,
    0,
  );
  function changeParameter(index: number, patch: Partial<JudgingParameter>) {
    setParameters((current) =>
      current.map((parameter, position) =>
        position === index ? { ...parameter, ...patch } : parameter,
      ),
    );
  }
  async function publish(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current || !valid || !dirty) return;
    submitting.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const input = promptInput.parse({ text: compiled });
      const saved = await adminApi<Prompt>("prompts", {
        method: "POST",
        body: JSON.stringify(input),
      });
      setActive(saved);
      loadDraft(saved.text);
      setPage(1);
      setNotice(
        "Version " +
          saved.version +
          " is active. Existing analysis history is preserved.",
      );
      try {
        const data = await adminApi<Response>("prompts?page=1");
        setHistory(data.prompts);
        setTotal(data.total);
      } catch {
        setHistory((current) => [
          saved,
          ...current
            .filter((prompt) => prompt._id !== saved._id)
            .map((prompt) => ({ ...prompt, isActive: false })),
        ]);
        setTotal((current) => current + 1);
        setError(
          "Version saved, but history could not refresh. Reload the page to check the full history.",
        );
      }
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }
  return (
    <>
      <div className="admin-page-heading admin-prompt-page-heading">
        <div>
          <span className="eyebrow">SALES JUDGING CRITERIA</span>
          <h1>Analysis prompts</h1>
          <p>Shape how Bizgenix evaluates your sales conversations.</p>
        </div>
        <div className="admin-prompt-page-actions">
          <button
            className="button secondary"
            disabled={loading || busy || dirty || !active}
            onClick={() => setTesting(true)}
          >
            <FlaskConical size={15} aria-hidden="true" />
            Test on transcript
          </button>
          <button
            className="button"
            type="submit"
            form="admin-prompt-editor"
            disabled={loading || busy || !valid || !dirty}
          >
            <Save size={15} aria-hidden="true" />
            {busy ? "Publishing..." : "Publish new version"}
          </button>
        </div>
      </div>
      <div className="admin-prompt-info">
        <Info size={18} aria-hidden="true" />
        <p>
          Every publish creates a new version. Earlier meeting analyses keep the
          prompt version they used.
          {dirty && (
            <strong>
              {" "}
              Publish your draft before testing it on a transcript.
            </strong>
          )}
        </p>
      </div>
      {error && (
        <p role="alert" className="admin-error">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="admin-success">
          {notice}
        </p>
      )}
      <div className="admin-prompts-workspace">
        <form
          id="admin-prompt-editor"
          onSubmit={(event) => void publish(event)}
        >
          <fieldset className="admin-fields" disabled={loading || busy}>
            <section
              className="admin-card admin-prompt-system"
              aria-labelledby="system-prompt-heading"
            >
              <div className="admin-prompt-card-heading">
                <div>
                  <h2 id="system-prompt-heading">System prompt</h2>
                  <p>
                    Instructions used to assess intent, evidence and the next
                    step.
                  </p>
                </div>
                {active && (
                  <span className="admin-badge prompt-active">
                    Active version {active.version}
                  </span>
                )}
              </div>
              <label
                className="admin-prompt-editor-label"
                htmlFor="system-prompt"
              >
                System prompt
              </label>
              <textarea
                id="system-prompt"
                rows={14}
                minLength={20}
                maxLength={30000}
                required
                value={text}
                onChange={(event) => setText(event.target.value)}
              />
              <div className="admin-prompt-editor-footer">
                <span>
                  {validation.success
                    ? `${compiled.length.toLocaleString()} / 30,000 characters including parameters`
                    : "Complete the parameter fields to validate this draft."}
                </span>
                <span>{dirty ? "Unsaved draft" : "Published version"}</span>
              </div>
            </section>
            <section
              className="admin-card admin-prompt-parameters"
              aria-label="Judging parameters"
            >
              <div className="admin-prompt-card-heading">
                <div>
                  <h2>Judging parameters</h2>
                  <p>
                    Parameters are saved inside the versioned prompt sent to the
                    model.
                  </p>
                </div>
                <button
                  type="button"
                  className="button secondary"
                  disabled={parameters.length >= 20}
                  onClick={() =>
                    setParameters((current) => [
                      ...current,
                      { name: "", description: "", weight: 0 },
                    ])
                  }
                >
                  <Plus size={14} aria-hidden="true" />
                  Add parameter
                </button>
              </div>
              {!parameters.length ? (
                <p className="admin-parameters-empty">
                  Your existing judging criteria remain in the system prompt.
                  Add structured parameters to give each criterion a description
                  and weight.
                </p>
              ) : (
                <div className="admin-parameter-rows">
                  {parameters.map((parameter, index) => (
                    <fieldset className="admin-parameter-row" key={index}>
                      <legend>Parameter {index + 1}</legend>
                      <label>
                        Name
                        <input
                          aria-label={"Parameter " + (index + 1) + " name"}
                          maxLength={80}
                          required
                          value={parameter.name}
                          onChange={(event) =>
                            changeParameter(index, { name: event.target.value })
                          }
                        />
                      </label>
                      <label>
                        Description
                        <input
                          aria-label={
                            "Parameter " + (index + 1) + " description"
                          }
                          maxLength={1000}
                          required
                          value={parameter.description}
                          onChange={(event) =>
                            changeParameter(index, {
                              description: event.target.value,
                            })
                          }
                        />
                      </label>
                      <label>
                        Weight
                        <input
                          type="number"
                          aria-label={"Parameter " + (index + 1) + " weight"}
                          min={0}
                          max={100}
                          step={1}
                          required
                          value={parameter.weight}
                          onChange={(event) =>
                            changeParameter(index, {
                              weight: Number(event.target.value),
                            })
                          }
                        />
                      </label>
                      <button
                        type="button"
                        className="admin-remove-parameter"
                        aria-label={"Remove parameter " + (index + 1)}
                        onClick={() =>
                          setParameters((current) =>
                            current.filter((_, position) => position !== index),
                          )
                        }
                      >
                        <Trash2 size={15} aria-hidden="true" />
                      </button>
                    </fieldset>
                  ))}
                </div>
              )}
              {!!parameters.length && (
                <p
                  className={
                    "admin-parameter-total " +
                    (points === 100 ? "is-valid" : "is-invalid")
                  }
                >
                  Total weight: {points} / 100.{" "}
                  {points !== 100
                    ? "Weights must total 100 before publishing."
                    : "Weights guide the AI assessment."}
                </p>
              )}
              {compiled.length > 30000 && (
                <p className="admin-error">
                  The prompt and parameters exceed 30,000 characters. Shorten
                  the draft before publishing.
                </p>
              )}
              {!!parameters.length && !validation.success && points === 100 && (
                <p className="admin-parameter-total is-invalid">
                  Complete every parameter name and description before
                  publishing.
                </p>
              )}
            </section>
          </fieldset>
        </form>
        <aside
          className="admin-card admin-prompt-history"
          aria-label="Prompt version history"
        >
          <div className="admin-prompt-card-heading">
            <div>
              <h2>Version history</h2>
              <p>
                {loading ? "Loading versions..." : `${total} saved versions`}
              </p>
            </div>
          </div>
          {loading ? (
            <p role="status">Loading prompt versions...</p>
          ) : (
            <ol>
              {history.map((prompt) => (
                <li
                  key={prompt._id}
                  className={prompt.isActive ? "is-active" : ""}
                >
                  <div className="admin-prompt-version-heading">
                    <strong>Version {prompt.version}</strong>
                    {prompt.isActive && (
                      <span className="admin-badge prompt-active">Active</span>
                    )}
                  </div>
                  <time dateTime={prompt.createdAt}>
                    {ist(prompt.createdAt)} IST
                  </time>
                  <p>
                    Edited by{" "}
                    <span>
                      {prompt.updatedBy === "system"
                        ? "System"
                        : prompt.updatedBy}
                    </span>
                  </p>
                  <div className="admin-actions">
                    <button
                      type="button"
                      className="button secondary"
                      onClick={() => setViewing(prompt)}
                    >
                      <Eye size={13} aria-hidden="true" />
                      View
                    </button>
                    <button
                      type="button"
                      className="admin-link"
                      disabled={busy || (prompt.isActive && !dirty)}
                      onClick={() => {
                        loadDraft(prompt.text);
                        setNotice(
                          "Version " +
                            prompt.version +
                            " copied into the editor. Publish it to create a new active version.",
                        );
                        document.getElementById("system-prompt")?.focus();
                      }}
                    >
                      <RotateCcw size={13} aria-hidden="true" />
                      Use as draft
                    </button>
                  </div>
                </li>
              ))}
            </ol>
          )}
          <div className="admin-prompt-history-pagination">
            <span>Page {page}</span>
            <div>
              <button
                className="admin-link"
                disabled={page === 1 || busy}
                onClick={() => setPage((value) => value - 1)}
              >
                Previous
              </button>
              <button
                className="admin-link"
                disabled={page * 20 >= total || busy}
                onClick={() => setPage((value) => value + 1)}
              >
                Next
              </button>
            </div>
          </div>
        </aside>
      </div>
      <Drawer
        title={viewing ? "Prompt version " + viewing.version : "Prompt version"}
        description={
          viewing
            ? "Saved " +
              ist(viewing.createdAt) +
              " IST. Editor: " +
              viewing.updatedBy
            : "Saved prompt text"
        }
        className="admin-prompt-view-drawer"
        open={viewing !== null}
        onClose={() => setViewing(null)}
      >
        {viewing && <pre>{viewing.text}</pre>}
      </Drawer>
      {testing && active && (
        <PromptTranscriptTest
          activeVersion={active.version}
          onClose={() => setTesting(false)}
        />
      )}
    </>
  );
}
