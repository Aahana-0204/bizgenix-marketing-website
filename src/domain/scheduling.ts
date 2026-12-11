export const BOOKING_TIMEZONE = "Asia/Kolkata";
const noonMinutes = 12 * 60;
const lunchStartMinutes = 13 * 60 + 30;
const lunchEndMinutes = 14 * 60 + 30;
export type BusyPeriod = { start: string; end: string };
export type SchedulingRules = {
  durationMinutes: number;
  bufferMinutes: number;
  noticeMinutes: number;
  horizonDays: number;
  startHour: number;
  endHour: number;
  weekdays: number[];
};
export function indiaDate(now = new Date()) {
  return new Date(now.getTime() + 330 * 60000).toISOString().slice(0, 10);
}
export function indiaDayRange(date: string) {
  const start = new Date(`${date}T00:00:00+05:30`);
  return { start, end: new Date(start.getTime() + 86_400_000) };
}
export function workingHoursSlots(date: string, rules: SchedulingRules) {
  const { start: midnight } = indiaDayRange(date);
  if (!Number.isFinite(midnight.getTime()) || indiaDate(midnight) !== date)
    return [];
  const slots: string[] = [];
  // Offer half-hour start times, regardless of demo duration.
  for (
    let minute = rules.startHour * 60;
    minute + rules.durationMinutes <= rules.endHour * 60;
    minute += 30
  ) {
    if (
      minute < lunchEndMinutes &&
      minute + rules.durationMinutes > lunchStartMinutes
    )
      continue;
    slots.push(new Date(midnight.getTime() + minute * 60000).toISOString());
  }
  return slots;
}
export function candidateSlots(
  date: string,
  rules: SchedulingRules,
  now = new Date(),
) {
  const day = Math.round(
    (Date.parse(`${date}T00:00:00Z`) -
      Date.parse(`${indiaDate(now)}T00:00:00Z`)) /
      86400000,
  );
  if (
    day < 0 ||
    day >= rules.horizonDays ||
    !rules.weekdays.includes(new Date(`${date}T12:00:00Z`).getUTCDay())
  )
    return [];
  const nowTime = now.getTime();
  const noon = indiaDayRange(date).start.getTime() + noonMinutes * 60_000;
  const earliestTime =
    day === 0 && nowTime < noon
      ? noon
      : Math.max(nowTime + 1, nowTime + rules.noticeMinutes * 60_000);
  return workingHoursSlots(date, rules).filter(
    (startAt) => Date.parse(startAt) >= earliestTime,
  );
}
export function isFree(
  start: string,
  busy: BusyPeriod[],
  rules: SchedulingRules,
) {
  const from = Date.parse(start) - rules.bufferMinutes * 60000;
  const until =
    Date.parse(start) + (rules.durationMinutes + rules.bufferMinutes) * 60000;
  return busy.every(
    (period) =>
      Date.parse(period.end) <= from || Date.parse(period.start) >= until,
  );
}
export function nextCandidateDate(rules: SchedulingRules, now = new Date()) {
  for (let day = 0; day < rules.horizonDays; day++) {
    const date = indiaDate(new Date(now.getTime() + day * 86400000));
    if (candidateSlots(date, rules, now).length) return date;
  }
  return indiaDate(now);
}
