import { describe, expect, it } from "vitest";
import { calendarAccessInput, hostInput, defaultHost } from "@/shared/admin";

describe("Host calendar input", () => {
  it.each([
    [" qa-host@example.test ", "qa-host@example.test"],
    [
      "https://calendar.google.com/calendar/embed?src=qa-host%40example.test&ctz=Asia%2FKolkata",
      "qa-host@example.test",
    ],
    [
      "https://calendar.google.com/calendar/embed?src=qa-group%40group.calendar.google.com",
      "qa-group@group.calendar.google.com",
    ],
  ])("accepts a Calendar ID or Google embed link: %s", (input, expected) => {
    expect(calendarAccessInput.parse({ calendarId: input }).calendarId).toBe(
      expected,
    );
    expect(
      hostInput.parse({
        ...defaultHost,
        name: "QA-Host",
        email: "qa-host@example.test",
        calendarId: input,
      }).calendarId,
    ).toBe(expected);
  });
  it.each([
    "",
    "host with spaces",
    "https://example.test/calendar/embed?src=qa-host%40example.test",
    "https://calendar.google.com/calendar/embed",
    "https://calendar.google.com/calendar/embed?src=",
    "http://calendar.google.com/calendar/embed?src=qa-host%40example.test",
    "https://calendar.google.com.evil.test/calendar/embed?src=qa-host%40example.test",
  ])("rejects an invalid ID or unrelated URL: %s", (calendarId) => {
    expect(calendarAccessInput.safeParse({ calendarId }).success).toBe(false);
  });
});
