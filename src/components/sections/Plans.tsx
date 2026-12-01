import { landing } from "@/content/landing";
import { Action } from "../actions/Actions";
import { Icon } from "../ui/Icon";
export function Plans() {
  return (
    <section
      id="plans"
      className="plans-section"
      aria-labelledby="plans-heading"
    >
      <div className="container">
        <div className="plans-heading">
          <h2 id="plans-heading">{landing.plans.title}</h2>
          <p>{landing.plans.body}</p>
        </div>
        <div className="plan-grid">
          {landing.plans.items.map((plan) => (
            <article className="plan-card" key={plan.name}>
              <div className="plan-top">
                <h3>{plan.name}</h3>
                <span className="plan-icon" aria-hidden="true">
                  <Icon name={plan.icon} size={22} />
                </span>
              </div>
              <p className="plan-audience">{plan.body}</p>
              <div className="plan-workflows">
                <p>CRM workflows to review</p>
                <ul>
                  {plan.workflows.map((workflow) => (
                    <li key={workflow}>
                      <Icon name="check" size={16} />
                      {workflow}
                    </li>
                  ))}
                </ul>
              </div>
              <Action kind="plan" plan={plan.name} className="button">
                Get Plan Details
                <Icon name="arrow" size={17} />
              </Action>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
