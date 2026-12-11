import { giftFiscalYear } from "./config";

export function generateVoucherCode(): string {
  const year = giftFiscalYear();
  const suffix = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `REG-${year}-${suffix}`;
}