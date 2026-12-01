"use client";

import { useState, type KeyboardEvent } from "react";
import { landing } from "@/content/landing";
import { Icon } from "@/components/ui/Icon";

const { title, company, steps } = landing.process;
const navigationKeys = ["ArrowRight", "ArrowLeft", "Home", "End"];

export function HowItWorks() {
  const [selected, setSelected] = useState(0);

  function navigate(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    if (!navigationKeys.includes(event.key)) return;
    event.preventDefault();

    let next = index;
    switch (event.key) {
      case "ArrowRight":
        next = (index + 1) % steps.length;
        break;
      case "ArrowLeft":
        next = (index + steps.length - 1) % steps.length;
        break;
      case "Home":
        next = 0;
        break;
      case "End":
        next = steps.length - 1;
        break;
    }
    setSelected(next);
    event.currentTarget.parentElement
      ?.querySelectorAll<HTMLButtonElement>("[role=tab]")
      [next]?.focus();
  }

  return (
    <section
      id="how-it-works"
      className="section process-section"
      aria-labelledby="process-heading"
    >
      <div className="container">
        <header className="process-heading">
          <p className="eyebrow">Sales journey</p>
          <h2 id="process-heading">{title}</h2>
        </header>
        <div
          className="process-tabs"
          role="tablist"
          aria-label="Sales journey stages"
        >
          {steps.map(({ label, icon }, index) => (
            <button
              key={label}
              type="button"
              className="process-tab"
              role="tab"
              id={`process-tab-${index}`}
              aria-selected={selected === index}
              aria-controls={`process-panel-${index}`}
              tabIndex={selected === index ? 0 : -1}
              data-reached={index <= selected}
              onKeyDown={(event) => navigate(event, index)}
              onClick={() => setSelected(index)}
            >
              <span className="process-node">
                <Icon name={icon} size={19} />
              </span>
              <span>{label}</span>
            </button>
          ))}
        </div>
        {steps.map((step, index) => (
          <div
            key={step.label}
            className="process-panel"
            id={`process-panel-${index}`}
            role="tabpanel"
            aria-labelledby={`process-tab-${index}`}
            tabIndex={0}
            hidden={selected !== index}
          >
            <div className="process-copy">
              <p className="process-stage">
                Stage {index + 1} of {steps.length}
              </p>
              <h3>{step.title}</h3>
              <p className="process-description">{step.description}</p>
              <div className="process-next">
                <span className="process-next-icon">
                  <Icon name="right" size={17} />
                </span>
                <div>
                  <span>Next action</span>
                  <p>{step.next}</p>
                </div>
              </div>
            </div>
            <div className="process-workspace">
              <div className="process-toolbar">
                <div>
                  <Icon name={step.icon} size={16} /> <span>{step.view}</span>
                </div>
                <span className="process-sample">Sample data</span>
              </div>
              <div className="process-record">
                <div className="process-record-header">
                  <span className="process-avatar" aria-hidden="true">
                    NO
                  </span>
                  <h4>{company}</h4>
                  <span className="process-status">{step.status}</span>
                </div>
                <dl className="process-fields">
                  {step.fields.map(([label, value]) => (
                    <div key={label}>
                      <dt>{label}</dt>
                      <dd>{value}</dd>
                    </div>
                  ))}
                </dl>
                <div className="process-activity">
                  <Icon name="message" size={16} />
                  <div>
                    <span>Latest note</span>
                    <p>{step.activity}</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
