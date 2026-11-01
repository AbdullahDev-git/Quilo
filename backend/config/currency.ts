// Re-export the shared currency config so the backend uses the same
// single constant/helper as the frontend (src/lib/currency.ts).
export { APP_CURRENCY, CURRENCY_SYMBOL, formatMoney } from "../../src/lib/currency"
