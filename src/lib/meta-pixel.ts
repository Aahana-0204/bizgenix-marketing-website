"use client";
type Fbq = {
  (...args: unknown[]): void;
  callMethod?: (...args: unknown[]) => void;
  queue: unknown[][];
  push: unknown;
  loaded: boolean;
  version: string;
};
declare global {
  interface Window {
    fbq?: Fbq;
    _fbq?: Fbq;
  }
}
/** Site events that Meta optimises for, under Meta's standard event names. */
const metaEvents: Record<string, string> = {
  generate_lead: "Lead",
  demo_booking_confirmed: "Schedule",
  whatsapp_click: "Contact",
};
/** Call only after the visitor accepts advertising cookies. */
export function loadMetaPixel(id: string) {
  if (window.fbq) {
    window.fbq("consent", "grant");
    return;
  }
  const fbq = ((...args: unknown[]) => {
    if (fbq.callMethod) fbq.callMethod(...args);
    else fbq.queue.push(args);
  }) as Fbq;
  fbq.queue = [];
  fbq.push = fbq;
  fbq.loaded = true;
  fbq.version = "2.0";
  window.fbq = window._fbq = fbq;
  const script = document.createElement("script");
  script.async = true;
  script.src = "https://connect.facebook.net/en_US/fbevents.js";
  document.head.append(script);
  // Only the events below are sent; no automatic button or form scanning.
  fbq("set", "autoConfig", false, id);
  fbq("init", id);
  fbq("track", "PageView");
}
export function revokeMetaPixel() {
  window.fbq?.("consent", "revoke");
}
/** The event ID matches the server event, so Meta counts a booking once. */
export function trackMeta(event: string, eventId?: string) {
  const name = metaEvents[event];
  if (name)
    window.fbq?.("track", name, {}, eventId ? { eventID: eventId } : undefined);
}
