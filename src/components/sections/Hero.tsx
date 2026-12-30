import { landing } from "@/content/landing";
import { Icon } from "../ui/Icon";
import { Dashboard } from "../Dashboard";
import { Buttons } from "./Buttons";
import { HeroParticles } from "./HeroParticles";
export function Hero() {
  return (
    <section className="hero story" id="top">
      <div className="hero-masthead">
        <HeroParticles />
        <div className="container">
          <div className="hero-copy">
            <div className="eyebrow">
              <span className="live-dot" />
              {landing.hero.eyebrow}
            </div>
            <h1>
              Leads Are Coming In.
              <br />
              <span>Are They Moving Forward?</span>
            </h1>
            <p className="hero-description">{landing.hero.body}</p>
            <Buttons whatsapp />
            <p className="hero-note">
              <Icon name="shield" size={15} />
              {landing.hero.note}
            </p>
          </div>
        </div>
      </div>
      <div className="container hero-content">
        <div className="hero-product" id="interactive-demo">
          <div className="product-label">YOUR SALES. ONE CLEAR PICTURE.</div>
          <Dashboard />
        </div>
        <a href="#why-bizgenix" className="scroll-hint">
          A better way to follow through
          <Icon name="down" size={15} />
        </a>
      </div>
    </section>
  );
}
