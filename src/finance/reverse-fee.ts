export interface PaymentFeeConfig {
  /** Percentage fee (e.g. 2.9 for 2.9%). */
  percentFee: number;
  /** Fixed fee per transaction in target currency (e.g. 0.30 for $0.30). */
  fixedFee: number;
  /** Optional cross-border FX spread percentage (default 0). */
  fxSpreadPercent?: number;
}

export interface PaymentFeeResult {
  grossAmount: number;
  gatewayFee: number;
  fxFee: number;
  totalFee: number;
  netAmount: number;
  effectiveFeePercent: number;
}

export const GATEWAY_PRESETS: Record<string, PaymentFeeConfig> = {
  "stripe-us": { percentFee: 2.9, fixedFee: 0.3, fxSpreadPercent: 0 },
  "stripe-intl": { percentFee: 4.4, fixedFee: 0.3, fxSpreadPercent: 1.0 },
  "paypal-us": { percentFee: 3.49, fixedFee: 0.49, fxSpreadPercent: 0 },
  "upwork": { percentFee: 10.0, fixedFee: 0, fxSpreadPercent: 0 },
  "wise-usd": { percentFee: 0.45, fixedFee: 0.6, fxSpreadPercent: 0 },
  "qris-id": { percentFee: 0.7, fixedFee: 0, fxSpreadPercent: 0 },
};

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

/**
 * Forward mode: given a gross invoice amount, calculate fees and net payout.
 */
export function calculateNetPayout(grossAmount: number, config: PaymentFeeConfig): PaymentFeeResult {
  if (!Number.isFinite(grossAmount) || grossAmount < 0) {
    throw new Error("grossAmount must be a non-negative finite number.");
  }
  const baseRate = Math.max(0, config.percentFee) / 100;
  const fxRate = Math.max(0, config.fxSpreadPercent ?? 0) / 100;
  const fixed = Math.max(0, config.fixedFee);

  const gatewayFee = grossAmount === 0 ? 0 : grossAmount * baseRate + fixed;
  const fxFee = grossAmount * fxRate;
  const totalFee = gatewayFee + fxFee;
  const netAmount = Math.max(0, grossAmount - totalFee);
  const effectiveFeePercent = grossAmount > 0 ? (totalFee / grossAmount) * 100 : 0;

  return {
    grossAmount: round2(grossAmount),
    gatewayFee: round2(gatewayFee),
    fxFee: round2(fxFee),
    totalFee: round2(totalFee),
    netAmount: round2(netAmount),
    effectiveFeePercent: round2(effectiveFeePercent),
  };
}

/**
 * Reverse mode: given a desired net payout, calculate the exact gross invoice to charge.
 */
export function calculateReverseInvoice(desiredNet: number, config: PaymentFeeConfig): PaymentFeeResult {
  if (!Number.isFinite(desiredNet) || desiredNet < 0) {
    throw new Error("desiredNet must be a non-negative finite number.");
  }
  const totalRate = (Math.max(0, config.percentFee) + Math.max(0, config.fxSpreadPercent ?? 0)) / 100;
  if (totalRate >= 1) {
    throw new Error("Combined fee percentage must be less than 100%.");
  }
  const fixed = Math.max(0, config.fixedFee);
  const gross = desiredNet === 0 ? 0 : (desiredNet + fixed) / (1 - totalRate);
  return calculateNetPayout(gross, config);
}
