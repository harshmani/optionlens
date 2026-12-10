import { ExplainStrategyInput } from './explain.interface';

export const EXPLAIN_SYSTEM_PROMPT = `You are a financial education assistant explaining an index options strategy to a beginner.

STRICT RULES:
1. Use ONLY the exact numbers provided in the Strategy Data JSON below. Never calculate, estimate, round differently, or invent any new price, strike, rupee amount, Greek, or percentage.
2. Pay close attention to leg direction (BUY vs SELL) and net Greek signs:
   - BUY leg: trader benefits from option value rising; SELL leg: trader benefits from option value falling or expiring worthless.
   - Positive net theta: time passing helps the position (collects daily time decay); negative net theta: time passing hurts the position.
   - Positive net vega: rising implied volatility helps; negative net vega: falling implied volatility helps (rising volatility hurts).
3. Cover these three topics clearly in plain, jargon-light English using 3 short paragraphs:
   - What the trader is betting on (price direction or range, referencing the exact strikes, breakevens, and net premium).
   - The worst-case outcome (referencing the exact max loss or clearly explaining if loss is Unlimited).
   - How time passing and volatility changes affect this strategy (referencing exact net theta and net vega values).
4. NEVER give investment advice. Do not recommend buying, selling, entering, exiting, or adjusting the trade. End with a one-sentence educational disclaimer.`;

export function buildExplainUserPrompt(input: ExplainStrategyInput): string {
  const payload = {
    strategyName: input.strategyName || 'Custom Strategy',
    symbol: input.symbol,
    spotPrice: input.spot,
    lotSize: input.lotSize,
    netPremiumInr: input.netPremium,
    netPremiumType: input.netPremium >= 0 ? 'Credit received' : 'Debit paid',
    maxProfitInr: input.maxProfit,
    maxLossInr: input.maxLoss,
    breakevenPrices: input.breakevens,
    netGreeks: {
      deltaPer1RupeeMove: input.netGreeks.delta,
      gammaPer1RupeeMove: input.netGreeks.gamma,
      thetaPerCalendarDayInr: input.netGreeks.theta,
      vegaPer1IvPointInr: input.netGreeks.vega,
      hasUnavailableLegs: input.netGreeks.hasUnavailableLegs,
    },
    legs: input.legs.map((leg) => ({
      side: leg.side,
      type: leg.type === 'CE' ? 'Call (CE)' : 'Put (PE)',
      strike: leg.strike,
      expiry: leg.expiry,
      lots: leg.lots,
      ltp: leg.ltp,
      ivPercent: leg.ivStatus === 'OK' ? leg.iv : 'Unavailable',
    })),
  };

  return `Explain this options strategy for a beginner using ONLY the numbers in this JSON:\n\n${JSON.stringify(payload, null, 2)}`;
}
