"use client";

import { useEffect, useId, useRef, useState } from "react";
import Cal, { getCalApi, type EmbedEvent } from "@calcom/embed-react";
import {
  ArrowLeft,
  CalendarDays,
  CircleAlert,
  LoaderCircle,
  ShieldCheck,
} from "lucide-react";
import type { PublicCalPresenter } from "@/config/cal-presenters";
import type { ValidLead } from "@/shared/schemas";
import type { LeadResult } from "./DetailsForm";
import type { ConfirmedBooking } from "./BookingModal";
import { track } from "@/lib/tracking";

export default function CalEmbed({
  presenter,
  lead,
  onConfirmed,
  onSubmitted,
  onRetry,
  onBack,
  onPlanEnquiry,
}: {
  presenter: PublicCalPresenter;
  lead: { result: LeadResult; data: ValidLead };
  onConfirmed: (booking: ConfirmedBooking) => void;
  onSubmitted: () => void;
  onRetry: () => void;
  onBack: () => void;
  onPlanEnquiry: () => void;
}) {
  const namespace = "crm-" + useId().replace(/[^a-z0-9-]/gi, "");
  const { leadId, statusToken } = lead.result;
  const [reference, setReference] = useState("");
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [uid, setUid] = useState("");
  const [cancelled, setCancelled] = useState(false);
  const [check, setCheck] = useState(0);
  const [message, setMessage] = useState("");
  const [checking, setChecking] = useState(false);
  const callback = useRef(onConfirmed);

  useEffect(() => {
    callback.current = onConfirmed;
  }, [onConfirmed]);

  useEffect(() => {
    const controller = new AbortController();
    const timeout = setTimeout(() => {
      controller.abort();
      setFailed(true);
    }, 18000);
    let off: (() => void) | undefined;
    void (async () => {
      try {
        const response = await fetch("/api/bookings/calcom/session", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${statusToken}`,
          },
          body: JSON.stringify({ leadId, presenterId: presenter.id }),
          signal: controller.signal,
        });
        const data = await response.json();
        if (!response.ok || typeof data.reference !== "string")
          throw new Error();
        const cal = await getCalApi({ namespace });
        if (controller.signal.aborted) return;
        const success = (event: EmbedEvent<"bookingSuccessfulV2">) => {
          const id = event.detail.data.uid;
          if (typeof id === "string" && id) {
            setUid((current) => current || id);
            onSubmitted();
          }
        };
        const load = () => {
          clearTimeout(timeout);
          setReady(true);
        };
        const fail = () => {
          clearTimeout(timeout);
          setFailed(true);
        };
        cal("on", { action: "bookingSuccessfulV2", callback: success });
        cal("on", { action: "linkReady", callback: load });
        cal("on", { action: "linkFailed", callback: fail });
        off = () => {
          cal("off", { action: "bookingSuccessfulV2", callback: success });
          cal("off", { action: "linkReady", callback: load });
          cal("off", { action: "linkFailed", callback: fail });
        };
        cal("ui", {
          theme: "light",
          layout: "month_view",
          cssVarsPerTheme: {
            light: { "cal-brand": "#2e7d52" },
            dark: { "cal-brand": "#5aa86b" },
          },
        });
        setReference(data.reference);
      } catch {
        clearTimeout(timeout);
        if (!controller.signal.aborted) setFailed(true);
      }
    })();
    return () => {
      controller.abort();
      clearTimeout(timeout);
      off?.();
    };
  }, [leadId, statusToken, namespace, presenter.id, onSubmitted]);

  useEffect(() => {
    if (!uid || !reference) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const expires = Date.now() + 30000;
    const poll = async () => {
      try {
        const query = new URLSearchParams({ leadId, uid });
        const response = await fetch(`/api/bookings/status?${query}`, {
          headers: {
            Authorization: `Bearer ${statusToken}`,
            "X-Cal-Booking-Reference": reference,
          },
          cache: "no-store",
          signal: AbortSignal.any([
            controller.signal,
            AbortSignal.timeout(8000),
          ]),
        });
        if (controller.signal.aborted) return;
        if (!response.ok) throw new Error();
        const data = await response.json();
        if (controller.signal.aborted) return;
        if (
          data.uid === uid &&
          ["CONFIRMED", "RESCHEDULED"].includes(data.status)
        ) {
          if (data.status === "CONFIRMED" && data.conversion === true)
            track(
              "demo_booking_confirmed",
              { event_id: uid },
              `booking:${uid}`,
            );
          callback.current(data);
          return;
        }
        if (data.uid === uid && data.status === "CANCELLED") {
          setChecking(false);
          setCancelled(true);
          setMessage("Cal.com reports that this booking was cancelled.");
          return;
        }
      } catch {
        if (controller.signal.aborted) return;
      }
      if (Date.now() < expires) {
        timer = setTimeout(() => void poll(), 2000);
      } else {
        setChecking(false);
        setMessage(
          "We haven’t received confirmation yet. Check again before booking another time.",
        );
      }
    };
    timer = setTimeout(() => {
      setChecking(true);
      setMessage("Waiting for confirmation from Cal.com…");
      void poll();
    }, 0);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [check, leadId, reference, statusToken, uid]);

  return (
    <div className="calendar-shell">
      <div className="calendar-label">
        <strong>
          <CalendarDays size={16} aria-hidden="true" /> Times with{" "}
          {presenter.name}
        </strong>
        {(!uid || cancelled) && (
          <button type="button" className="text-button" onClick={onBack}>
            <ArrowLeft size={15} aria-hidden="true" /> Back to presenters
          </button>
        )}
      </div>
      {!uid && !failed && (
        <p className="form-helper">
          Choose a slot to review the date, time, and your prefilled details
          before booking.
        </p>
      )}
      {uid ? (
        <div className="booking-state calendar-confirm">
          <ShieldCheck size={23} aria-hidden="true" />
          <p role="status">
            {message || "Waiting for confirmation from Cal.com…"}
          </p>
          {message && !checking && !cancelled && (
            <button
              className="text-button"
              onClick={() => setCheck((value) => value + 1)}
            >
              Check confirmation again
            </button>
          )}
        </div>
      ) : failed ? (
        <div className="booking-state calendar-fallback">
          <CircleAlert size={23} aria-hidden="true" />
          <p role="status">We couldn’t load this presenter’s calendar.</p>
          <button className="button" onClick={onRetry}>
            Retry calendar
          </button>
          <button className="text-button" onClick={onPlanEnquiry}>
            Ask about CRM plans
          </button>
        </div>
      ) : (
        <>
          {!ready && (
            <p
              className="booking-state calendar-confirm booking-state--loading"
              role="status"
            >
              <LoaderCircle size={23} aria-hidden="true" />
              Loading available times…
            </p>
          )}
          {reference && (
            <Cal
              className="calendar-embed"
              namespace={namespace}
              calLink={presenter.calLink}
              config={{
                name: lead.data.full_name,
                email: lead.data.work_email,
                "metadata[bookingReference]": reference,
                layout: "month_view",
                theme: "light",
              }}
            />
          )}
        </>
      )}
    </div>
  );
}
