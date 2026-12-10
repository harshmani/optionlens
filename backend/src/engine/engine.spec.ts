import {
  analyzeStrategy,
  blackScholes,
  calculateExactExpiryMetrics,
  solveImpliedVolatility,
  timeToExpiryYears,
} from './index';
import { StrategyLegInput } from './types';

describe('Options Pricing & Payoff Engine', () => {
  describe('timeToExpiryYears', () => {
    it('computes exact calendar days / 365 to 15:30 IST on expiry date', () => {
      // From 2026-12-08T15:30 IST to 2026-12-10T15:30 IST is exactly 2 calendar days
      const T = timeToExpiryYears('2026-12-08T15:30', '2026-12-10');
      expect(T).toBeCloseTo(2 / 365, 12);
    });

    it('rejects a snapshot at or after 15:30 IST on expiry', () => {
      expect(() => timeToExpiryYears('2026-12-10T15:30', '2026-12-10')).toThrow(
        /at or after expiry/i,
      );
      expect(() => timeToExpiryYears('2026-12-10T16:00', '2026-12-10')).toThrow(
        /at or after expiry/i,
      );
    });
  });

  describe('blackScholes & put-call parity', () => {
    it('satisfies European put-call parity C - P = S - K * exp(-rT) across strikes and rates', () => {
      const cases = [
        { spot: 24800, strike: 24400, T: 7 / 365, rate: 0.065, sigma: 0.18 },
        { spot: 24800, strike: 24800, T: 30 / 365, rate: 0.065, sigma: 0.22 },
        { spot: 24800, strike: 25300, T: 90 / 365, rate: 0.075, sigma: 0.145 },
      ];

      for (const c of cases) {
        const call = blackScholes('CE', c.spot, c.strike, c.T, c.rate, c.sigma);
        const put = blackScholes('PE', c.spot, c.strike, c.T, c.rate, c.sigma);
        const lhs = call.price - put.price;
        const rhs = c.spot - c.strike * Math.exp(-c.rate * c.T);
        expect(lhs).toBeCloseTo(rhs, 8);
      }
    });
  });

  describe('solveImpliedVolatility', () => {
    it('recovers known volatilities accurately for CE and PE contracts', () => {
      const spot = 24800;
      const T = 14 / 365;
      const rate = 0.065;

      const testCases: Array<{ type: 'CE' | 'PE'; strike: number; knownIvPct: number }> = [
        { type: 'CE', strike: 24800, knownIvPct: 16.4 },
        { type: 'PE', strike: 24500, knownIvPct: 21.75 },
        { type: 'CE', strike: 25200, knownIvPct: 13.2 },
        { type: 'PE', strike: 25000, knownIvPct: 35.0 },
      ];

      for (const tc of testCases) {
        const fairPrice = blackScholes(tc.type, spot, tc.strike, T, rate, tc.knownIvPct / 100).price;
        const solved = solveImpliedVolatility(tc.type, fairPrice, spot, tc.strike, T, rate);
        expect(solved.status).toBe('OK');
        if (solved.status === 'OK') {
          expect(solved.iv).toBeCloseTo(tc.knownIvPct, 4);
        }
      }
    });

    it('marks option as UNAVAILABLE instead of throwing when LTP is below intrinsic or invalid', () => {
      // Deep ITM call with spot=25000, strike=24000 has intrinsic 1000; LTP 900 has no IV
      const belowIntrinsic = solveImpliedVolatility('CE', 900, 25000, 24000, 10 / 365, 0.065);
      expect(belowIntrinsic.status).toBe('UNAVAILABLE');

      // Zero or negative LTP
      const zeroPrice = solveImpliedVolatility('PE', 0, 25000, 24000, 10 / 365, 0.065);
      expect(zeroPrice.status).toBe('UNAVAILABLE');

      // Price above spot for a call
      const aboveUpper = solveImpliedVolatility('CE', 26000, 25000, 24000, 10 / 365, 0.065);
      expect(aboveUpper.status).toBe('UNAVAILABLE');
    });
  });

  describe('exact expiry metrics (hand-verified)', () => {
    it('calculates exact Iron Condor max profit, max loss, and both breakevens', () => {
      // Hand calculation (lotSize = 75, 1 lot each):
      // BUY 24400 PE @ 20, SELL 24600 PE @ 55, SELL 25000 CE @ 60, BUY 25200 CE @ 25
      // Net credit = (55 - 20) + (60 - 25) = 70/unit -> 70 * 75 = ₹5,250
      // Wing width = 200 -> Max loss = (70 - 200) * 75 = -₹9,750
      // Lower BE = 24600 - 70 = 24530; Upper BE = 25000 + 70 = 25070
      const legs: StrategyLegInput[] = [
        { side: 'BUY', type: 'PE', strike: 24400, expiry: '2026-12-10', lots: 1, ltp: 20 },
        { side: 'SELL', type: 'PE', strike: 24600, expiry: '2026-12-10', lots: 1, ltp: 55 },
        { side: 'SELL', type: 'CE', strike: 25000, expiry: '2026-12-10', lots: 1, ltp: 60 },
        { side: 'BUY', type: 'CE', strike: 25200, expiry: '2026-12-10', lots: 1, ltp: 25 },
      ];

      const metrics = calculateExactExpiryMetrics(legs, 75);
      expect(metrics.netPremium).toBe(5250);
      expect(metrics.maxProfit).toBe(5250);
      expect(metrics.maxLoss).toBe(-9750);
      expect(metrics.breakevens).toEqual([24530, 25070]);
    });

    it('shows Unlimited maxLoss for a short straddle with exact maxProfit and breakevens', () => {
      // SELL 24800 CE @ 120, SELL 24800 PE @ 100, lotSize = 75, 1 lot each
      // Net credit = 220 * 75 = ₹16,500; BEs = 24800 - 220 = 24580 and 24800 + 220 = 25020
      const legs: StrategyLegInput[] = [
        { side: 'SELL', type: 'CE', strike: 24800, expiry: '2026-12-10', lots: 1, ltp: 120 },
        { side: 'SELL', type: 'PE', strike: 24800, expiry: '2026-12-10', lots: 1, ltp: 100 },
      ];

      const metrics = calculateExactExpiryMetrics(legs, 75);
      expect(metrics.netPremium).toBe(16500);
      expect(metrics.maxProfit).toBe(16500);
      expect(metrics.maxLoss).toBe('Unlimited');
      expect(metrics.breakevens).toEqual([24580, 25020]);
    });

    it('calculates exact Bull Call Spread metrics', () => {
      // BUY 24800 CE @ 180, SELL 25000 CE @ 80, lotSize = 75, 1 lot each
      // Net debit = -100 * 75 = -₹7,500; Max profit = ₹7,500; Max loss = -₹7,500; BE = 24900
      const legs: StrategyLegInput[] = [
        { side: 'BUY', type: 'CE', strike: 24800, expiry: '2026-12-10', lots: 1, ltp: 180 },
        { side: 'SELL', type: 'CE', strike: 25000, expiry: '2026-12-10', lots: 1, ltp: 80 },
      ];

      const metrics = calculateExactExpiryMetrics(legs, 75);
      expect(metrics.netPremium).toBe(-7500);
      expect(metrics.maxProfit).toBe(7500);
      expect(metrics.maxLoss).toBe(-7500);
      expect(metrics.breakevens).toEqual([24900]);
    });
  });

  describe('analyzeStrategy integration', () => {
    it('computes signed scaled Greeks, today curve ~0 at current spot, and gracefully marks legs without IV', () => {
      const spot = 24800;
      const lotSize = 75;
      const snapshotTime = '2026-12-08T10:00';
      const expiry = '2026-12-10';
      const ratePercent = 6.5;

      const T = timeToExpiryYears(snapshotTime, expiry);
      const callPrice = blackScholes('CE', spot, 24800, T, ratePercent / 100, 0.16).price;
      const putPrice = blackScholes('PE', spot, 24800, T, ratePercent / 100, 0.18).price;

      const result = analyzeStrategy({
        spot,
        lotSize,
        ratePercent,
        snapshotTime,
        legs: [
          { side: 'SELL', type: 'CE', strike: 24800, expiry, lots: 2, ltp: callPrice },
          { side: 'SELL', type: 'PE', strike: 24800, expiry, lots: 2, ltp: putPrice },
        ],
      });

      expect(result.maxLoss).toBe('Unlimited');
      expect(result.netGreeks.hasUnavailableLegs).toBe(false);
      // Short straddle has positive net theta (gains as days pass) and negative net vega (loses if IV spikes)
      expect(result.netGreeks.theta).toBeGreaterThan(0);
      expect(result.netGreeks.vega).toBeLessThan(0);

      // Today curve at exact current spot should be ~0 P&L
      const atSpot = result.payoffCurve.find((p) => p.spot === spot);
      expect(atSpot).toBeDefined();
      expect(atSpot!.todayPnl).toBeCloseTo(0, 1);

      // Now include a leg whose LTP is below intrinsic (no IV exists): should mark leg, not crash
      const badLegResult = analyzeStrategy({
        spot: 25000,
        lotSize: 75,
        ratePercent: 6.5,
        snapshotTime,
        legs: [{ side: 'BUY', type: 'CE', strike: 24000, expiry, lots: 1, ltp: 900 }],
      });
      expect(badLegResult.legs[0].ivStatus).toBe('UNAVAILABLE');
      expect(badLegResult.legs[0].greeks).toBeNull();
      expect(badLegResult.netGreeks.hasUnavailableLegs).toBe(true);
    });
  });
});
