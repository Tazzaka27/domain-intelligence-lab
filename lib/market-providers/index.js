import { fetchPorkbunPricing } from "./porkbun.js";

/* Add future registrar adapters here; each adapter returns the same provider contract. */
export const MARKET_PROVIDERS = Object.freeze([
  { id: "porkbun", fetchPricing: fetchPorkbunPricing }
]);
