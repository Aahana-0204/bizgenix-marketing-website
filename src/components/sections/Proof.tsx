import { landing } from "@/content/landing";
import { Action } from "../actions/Actions";
import { Icon } from "../ui/Icon";
import { ProofWorkflow } from "./ProofWorkflow";
export function Proof() {
  return (
    <section className="proof-section story">
      <div className="container proof-inner">
        <ProofWorkflow />
        <div className="proof-copy">
          <div className="eyebrow">LESS GUESSWORK. MORE CLARITY.</div>
          <h2>{landing.proof.title}</h2>
          <p>{landing.proof.body}</p>
          <Action className="button light">
            {landing.proof.cta}
            <Icon name="arrow" />
          </Action>
        </div>
      </div>
    </section>
  );
}
