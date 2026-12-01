"use client";

import { useState } from "react";
import { Icon } from "../ui/Icon";

const stages = [
  {
    label: "Enquiry",
    icon: "users",
    detail: "View and organize inbound enquiries.",
  },
  {
    label: "Overview Dashboard",
    icon: "chart",
    detail: "See lead activity and follow-up status in one view.",
  },
  {
    label: "Follow-ups",
    icon: "clock",
    detail: "See which leads need a call, reply or demo confirmation.",
  },
];

export function ProofWorkflow() {
  const [selected, setSelected] = useState(0);
  const stage = stages[selected];

  return (
    <div className="proof-orbit" role="group" aria-label="Bizgenix CRM modules">
      <div className="proof-rings" aria-hidden="true">
        <span className="proof-orbit-track" />
        <span className="proof-orbit-track proof-orbit-track-inner" />
      </div>
      {stages.map(({ label }, index) => (
        <button
          key={label}
          type="button"
          className="proof-stage"
          aria-pressed={selected === index}
          aria-controls="proof-stage-detail"
          onClick={() => setSelected(index)}
        >
          {label}
        </button>
      ))}
      <div
        id="proof-stage-detail"
        className="proof-stage-detail"
        aria-live="polite"
      >
        <div key={stage.label}>
          <Icon name={stage.icon} size={25} />
          <strong>{stage.label}</strong>
          <p>{stage.detail}</p>
        </div>
      </div>
    </div>
  );
}
