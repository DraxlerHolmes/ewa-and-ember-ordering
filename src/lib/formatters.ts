/**
 * Format a numeric amount in GBP (£).
 */
export function formatGbp(amount: number | string): string {
  const value = typeof amount === "string" ? Number.parseFloat(amount) : amount;
  if (!Number.isFinite(value)) return "£0.00";
  return new Intl.NumberFormat("en-GB", {
    style: "currency",
    currency: "GBP",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

/**
 * Format an ISO timestamp into a concise Peckham/London local time string.
 */
export function formatOrderTime(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

/**
 * Shorten a UUID into a human-friendly kitchen ticket code (e.g. #EE-4F9A2B).
 */
export function formatTicketCode(orderId: string): string {
  return `#EE-${orderId.replace(/-/g, "").slice(0, 6).toUpperCase()}`;
}
