/** The Calendar event summary is also used in Google's invitation email. */
export function meetingTitle(company: string, startUtc: string) {
  const companyName = company.replace(/\s+/g, " ").trim();
  const dateTime = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  })
    .format(new Date(startUtc))
    .replace(/\b(am|pm)\b/gi, (value) => value.toUpperCase());
  return `Bizgenix AI CRM Demo | ${companyName} | ${dateTime} IST`;
}
