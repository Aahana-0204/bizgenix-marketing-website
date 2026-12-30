"use client";
import Script from "next/script";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  changeConsent,
  consentChoice,
  attribution,
  track,
  type Consent,
} from "@/lib/tracking";
import { loadMetaPixel } from "@/lib/meta-pixel";
import { Icon } from "./ui/Icon";
export function Tracking({
  gtmId,
  metaPixelId,
}: {
  gtmId?: string;
  metaPixelId?: string;
}) {
  const [choice, setChoice] = useState<Consent | null | undefined>(undefined);
  const [settings, setSettings] = useState(false);
  const bannerRef = useRef<HTMLElement>(null);
  const bannerOpen = choice === null || settings;
  useEffect(() => {
    const sync = () => setChoice(consentChoice());
    const trackTour = (event: Event) => {
      if (!(event instanceof CustomEvent)) return;
      if (event.detail === "started" || event.detail === "completed")
        track(`crm_tour_${event.detail}`, { surface: "crm_preview" });
    };
    sync();
    attribution();
    window.addEventListener("bizgenix-consent", sync);
    window.addEventListener("bizgenix-demo-tour", trackTour);
    return () => {
      window.removeEventListener("bizgenix-consent", sync);
      window.removeEventListener("bizgenix-demo-tour", trackTour);
    };
  }, []);
  useEffect(() => {
    if (metaPixelId && choice === "accepted") loadMetaPixel(metaPixelId);
  }, [metaPixelId, choice]);
  useLayoutEffect(() => {
    const banner = bannerRef.current;
    if (!bannerOpen || !banner) return;
    const root = document.documentElement;
    const notifyLayout = () =>
      window.dispatchEvent(new Event("bizgenix-consent-layout"));
    let previousHeight = 0;
    const measure = () => {
      const height = banner.getBoundingClientRect().height;
      if (height === previousHeight) return;
      previousHeight = height;
      root.style.setProperty("--cookie-banner-height", `${height}px`);
      notifyLayout();
    };
    const observer = new ResizeObserver(measure);
    observer.observe(banner, { box: "border-box" });
    measure();
    return () => {
      observer.disconnect();
      root.style.removeProperty("--cookie-banner-height");
      notifyLayout();
    };
  }, [bannerOpen]);
  function choose(value: Consent) {
    changeConsent(value);
    setChoice(value);
    setSettings(false);
  }
  return (
    <>
      {gtmId && choice === "accepted" && (
        <Script
          id="gtm"
          strategy="afterInteractive"
        >{`(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],j=d.createElement(s);j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i;f.parentNode.insertBefore(j,f);})(window,document,'script','dataLayer','${gtmId}');`}</Script>
      )}
      {bannerOpen && (
        <aside
          ref={bannerRef}
          className="cookie-banner"
          aria-label="Cookie preferences"
        >
          <div className="cookie-copy">
            <h2>A little choice. Your privacy.</h2>
            <p>
              We use essential functionality to handle your enquiry. With your
              permission, analytics and advertising cookies help us understand
              visits and improve our campaigns. You can change your choice at
              any time.
            </p>
          </div>
          <div className="cookie-actions">
            <button onClick={() => choose("accepted")}>Accept</button>
            <button onClick={() => choose("rejected")}>Reject</button>
          </div>
        </aside>
      )}
      {choice && (
        <button
          className="cookie-settings"
          onClick={() => setSettings(true)}
          aria-label="Change cookie preferences"
        >
          <Icon name="shield" size={18} />
        </button>
      )}
    </>
  );
}
