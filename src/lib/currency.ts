// Single source of truth for the app currency.
// Change APP_CURRENCY here to switch the whole app (dashboard, orders,
// approval queue, analytics, settings, backend formatters).
export const APP_CURRENCY = "PKR"
export const CURRENCY_SYMBOL = "Rs."

export function formatMoney(
  amount: number | string,
  options?: { compact?: boolean; currency?: string }
): string {
  const numeric = typeof amount === "string" ? parseFloat(amount) || 0 : amount
  const currency = options?.currency || APP_CURRENCY
  const symbol = currency === "PKR" ? CURRENCY_SYMBOL : currency === "USD" ? "$" : `${currency} `

  if (options?.compact && Math.abs(numeric) >= 1000) {
    return `${symbol}${(numeric / 1000).toFixed(1)}k`
  }

  const formatted = numeric.toLocaleString("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })
  return `${symbol}${formatted}`
}
