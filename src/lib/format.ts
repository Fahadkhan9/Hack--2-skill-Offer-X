const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
const dateFormat = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
const dateTimeFormat = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Asia/Kolkata",
});

export function formatInr(amount: number): string {
  return inr.format(amount);
}

/** 1200000 → "12 LPA" – the way Indian candidates talk about offers. */
export function formatLpa(amount: number): string {
  const lakhs = amount / 100_000;
  return `${Number.isInteger(lakhs) ? lakhs : lakhs.toFixed(1)} LPA`;
}

export function formatDate(date: Date | string | null | undefined): string {
  return date ? dateFormat.format(new Date(date)) : "—";
}

export function formatDateTime(date: Date | string | null | undefined): string {
  return date ? dateTimeFormat.format(new Date(date)) : "—";
}

/** "PENDING_VERIFICATION" → "Pending verification" */
export function humanize(value: string): string {
  const text = value.replace(/_/g, " ").toLowerCase();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function toDateInputValue(date: Date | string | null | undefined): string {
  return date ? new Date(date).toISOString().slice(0, 10) : "";
}
