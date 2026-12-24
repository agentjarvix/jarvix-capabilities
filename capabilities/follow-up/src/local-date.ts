/** The calendar date of an instant in a timezone, as year-month-day. */
export function localDate(instant: Date, timeZone: string): string
{
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    calendar: "iso8601",
    numberingSystem: "latn",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(instant);
  const part = (type: Intl.DateTimeFormatPartTypes): string =>
  {
    const value = parts.find((candidate) => candidate.type === type);
    if (value === undefined) throw new Error("Required clock calendar field is unavailable");
    return value.value;
  };
  return `${part("year")}-${part("month")}-${part("day")}`;
}
