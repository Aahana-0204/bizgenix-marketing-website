import { describe, it, expect } from "vitest";
import { meetingTitle } from "../src/shared/meeting-title";
describe("calendar invitation subject", () => {
  it("includes the brand, company, and booking time in IST", () => {
    expect(meetingTitle("Bizgenix", "2026-12-14T07:00:00.000Z")).toBe(
      "Bizgenix AI CRM Demo | Bizgenix | 14 Dec 2026, 12:30 PM IST",
    );
  });
  it("uses the IST date when UTC is still the previous day", () => {
    expect(meetingTitle("Acme", "2026-12-14T20:00:00Z")).toBe(
      "Bizgenix AI CRM Demo | Acme | 15 Dec 2026, 1:30 AM IST",
    );
  });
  it("normalizes whitespace so a company cannot add subject header lines", () => {
    expect(
      meetingTitle("  Acme\r\n  Logistics  ", "2026-12-14T07:00:00Z"),
    ).toBe("Bizgenix AI CRM Demo | Acme Logistics | 14 Dec 2026, 12:30 PM IST");
  });
});
