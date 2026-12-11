import { Icon } from "../ui/Icon";

const MONTH_LABEL = new Intl.DateTimeFormat("en-IN", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
const DATE_LABEL = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "full",
  timeZone: "UTC",
});
const TIME_LABEL = new Intl.DateTimeFormat("en-IN", {
  hour: "numeric",
  minute: "2-digit",
  timeZone: "Asia/Kolkata",
});

export function bookingTimeRange(start: string, end: string) {
  return `${TIME_LABEL.format(new Date(start))} – ${TIME_LABEL.format(new Date(end))}`;
}

function calendarDays(month: string) {
  const [year, monthNumber] = month.split("-").map(Number);
  const count = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  const offset = new Date(Date.UTC(year, monthNumber - 1, 1)).getUTCDay();
  return [
    ...Array.from({ length: offset }, () => ""),
    ...Array.from(
      { length: count },
      (_, day) => `${month}-${String(day + 1).padStart(2, "0")}`,
    ),
  ];
}

function monthOffset(value: string, offset: number) {
  const [year, month] = value.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1 + offset, 1))
    .toISOString()
    .slice(0, 7);
}

export default function BookingDatePicker({
  date,
  month,
  onDateChange,
  onMonthChange,
  minMonth,
  maxMonth,
  disabled,
  isDayDisabled,
  bookedDates,
}: {
  date: string;
  month: string;
  onDateChange: (value: string) => void;
  onMonthChange: (value: string) => void;
  minMonth?: string;
  maxMonth?: string;
  disabled?: boolean;
  isDayDisabled?: (value: string) => boolean;
  bookedDates?: string[];
}) {
  return (
    <section className="calendar-month" aria-label="Choose a date">
      <div className="calendar-month-heading">
        <strong>{MONTH_LABEL.format(new Date(`${month}-01T12:00:00Z`))}</strong>
        <div>
          <button
            type="button"
            className="calendar-month-nav"
            aria-label="Previous month"
            disabled={disabled || (minMonth !== undefined && month <= minMonth)}
            onClick={() => onMonthChange(monthOffset(month, -1))}
          >
            <Icon name="right" size={15} />
          </button>
          <button
            type="button"
            className="calendar-month-nav next"
            aria-label="Next month"
            disabled={disabled || (maxMonth !== undefined && month >= maxMonth)}
            onClick={() => onMonthChange(monthOffset(month, 1))}
          >
            <Icon name="right" size={15} />
          </button>
        </div>
      </div>
      <div className="calendar-weekdays" aria-hidden="true">
        {["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map((day) => (
          <span key={day}>{day}</span>
        ))}
      </div>
      <div className="calendar-days">
        {calendarDays(month).map((value, index) => {
          if (!value) return <span key={`empty-${index}`} />;
          const hasBookings = bookedDates?.includes(value);
          return (
            <button
              type="button"
              key={value}
              className="calendar-day"
              aria-label={`${DATE_LABEL.format(new Date(`${value}T12:00:00Z`))}${hasBookings ? ", has bookings" : ""}`}
              aria-pressed={value === date}
              data-booked={hasBookings || undefined}
              disabled={disabled || isDayDisabled?.(value)}
              onClick={() => onDateChange(value)}
            >
              {Number(value.slice(-2))}
            </button>
          );
        })}
      </div>
      <p className="calendar-timezone">
        <Icon name="clock" size={14} /> Times shown in India Standard Time
      </p>
    </section>
  );
}
