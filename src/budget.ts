import type { EventInfo } from "./types";
export function budgetLabel(event: EventInfo) {
  const { currency, gift_budget_min: min, gift_budget: max } = event;
  const format = new Intl.NumberFormat(currency === "INR" ? "en-IN" : "en-US", {
    maximumFractionDigits: 2,
  });
  return (
    currency +
    " " +
    (min == null || min === max
      ? format.format(max)
      : format.format(min) + " – " + format.format(max))
  );
}
