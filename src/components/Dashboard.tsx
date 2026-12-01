import Script from "next/script";
import { createElement } from "react";
import { Action } from "./actions/Actions";

const demoPath = "/product/crm-demo";

export function Dashboard() {
  return (
    <>
      <p className="crm-demo-intro">
        Explore the workspace with sample data.{" "}
        <a href={`${demoPath}/index.html`}>Standalone Demo</a>
      </p>
      {createElement(
        "bizgenix-crm-demo",
        { className: "crm-demo-frame", "data-guided-tour": "" },
        <p className="crm-demo-loading">
          Enable JavaScript to use the interactive workspace.
        </p>,
        <span slot="tour-booking">
          <Action className="button small" source="guided_tour">
            Book a Demo for Your Team
          </Action>
        </span>,
      )}
      <Script src={`${demoPath}/demo.js`} strategy="afterInteractive" />
    </>
  );
}
