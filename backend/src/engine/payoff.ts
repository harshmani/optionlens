import { blackScholes } from './black-scholes';
import { solveImpliedVolatility } from './iv-solver';
import { timeToExpiryYears } from './time';
import {
  AnalyzedLeg,
  NetGreeksResult,
  OptionType,
  PayoffPoint,
  StrategyAnalysisInput,
  StrategyAnalysisResult,
  StrategyLegInput,
} from './types';

const EPS = 1e-7;

export function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

export function round2(value: number): number {
  return roundTo(value, 2);
}

/**
 * Intrinsic value per unit of option at expiry spot.
 */
export function legIntrinsic(type: OptionType, spot: number, strike: number): number {
  return type === 'CE' ? Math.max(spot - strike, 0) : Math.max(strike - spot, 0);
}

/**
 * Exact expiry P&L (in INR) for a multi-leg strategy at a given underlying spot price.
 */
export function expiryPnlAtSpot(
  legs: readonly StrategyLegInput[],
  spotAtExpiry: number,
  lotSize: number,
): number {
  return legs.reduce((total, leg) => {
    const sign = leg.side === 'BUY' ? 1 : -1;
    const intrinsic = legIntrinsic(leg.type, spotAtExpiry, leg.strike);
    return total + sign * (intrinsic - leg.ltp) * leg.lots * lotSize;
  }, 0);
}

/**
 * Calculates exact net premium, max profit, max loss, and exact breakeven prices
 * exploiting the piecewise-linear structure of European option payoffs at expiry.
 */
export function calculateExactExpiryMetrics(
  legs: readonly StrategyLegInput[],
  lotSize: number,
): {
  netPremium: number;
  maxProfit: number | 'Unlimited';
  maxLoss: number | 'Unlimited';
  breakevens: number[];
} {
  if (!legs.length) {
    throw new Error('Strategy must contain at least one leg.');
  }

  // Positive netPremium = net credit received; negative = net debit paid.
  const netPremium = legs.reduce((sum, leg) => {
    const cashFlowSign = leg.side === 'SELL' ? 1 : -1;
    return sum + cashFlowSign * leg.ltp * leg.lots * lotSize;
  }, 0);

  // Underlying price cannot fall below 0; payoff is linear between sorted unique strikes.
  const breakpoints = Array.from(new Set([0, ...legs.map((l) => l.strike)])).sort((a, b) => a - b);
  const pnls = breakpoints.map((x) => expiryPnlAtSpot(legs, x, lotSize));

  // Above the highest strike, all puts are 0 and all calls are ITM, so slope is net call quantity.
  const callSlope = legs
    .filter((l) => l.type === 'CE')
    .reduce((sum, l) => sum + (l.side === 'BUY' ? 1 : -1) * l.lots * lotSize, 0);

  const maxFinite = Math.max(...pnls);
  const minFinite = Math.min(...pnls);

  const maxProfit: number | 'Unlimited' = callSlope > EPS ? 'Unlimited' : round2(maxFinite);
  const maxLoss: number | 'Unlimited' = callSlope < -EPS ? 'Unlimited' : round2(minFinite);

  const rawBreakevens: number[] = [];

  for (let i = 0; i < breakpoints.length - 1; i++) {
    const a = breakpoints[i];
    const b = breakpoints[i + 1];
    const pa = pnls[i];
    const pb = pnls[i + 1];

    if (Math.abs(pa) <= EPS && Math.abs(pb) <= EPS) {
      // Flat zero segment: only record boundary points if the payoff leaves zero elsewhere
      continue;
    }
    if (Math.abs(pa) <= EPS) {
      rawBreakevens.push(a);
    }
    if (pa * pb < -EPS * EPS) {
      const root = a + ((b - a) * -pa) / (pb - pa);
      rawBreakevens.push(root);
    }
  }

  const lastStrike = breakpoints[breakpoints.length - 1];
  const lastPnl = pnls[pnls.length - 1];
  if (Math.abs(lastPnl) <= EPS && Math.abs(callSlope) > EPS) {
    rawBreakevens.push(lastStrike);
  }
  if (Math.abs(callSlope) > EPS) {
    const root = lastStrike - lastPnl / callSlope;
    if (root > lastStrike + EPS) {
      rawBreakevens.push(root);
    }
  }

  const breakevens = Array.from(new Set(rawBreakevens.map((x) => round2(x)))).sort((a, b) => a - b);

  return {
    netPremium: round2(netPremium),
    maxProfit,
    maxLoss,
    breakevens,
  };
}

/**
 * Analyzes a complete multi-leg strategy: solves IV from each leg's LTP, computes
 * signed scaled Greeks per leg and net, exact expiry metrics, and both expiry & today P&L curves.
 */
export function analyzeStrategy(input: StrategyAnalysisInput): StrategyAnalysisResult {
  const {
    legs,
    spot,
    lotSize,
    ratePercent,
    snapshotTime,
    ivShiftPoints = 0,
    daysForward = 0,
    horizonFraction = 0.12,
    gridSteps = 80,
  } = input;

  if (!legs.length || legs.length > 4) {
    throw new Error('A strategy must contain between 1 and 4 legs.');
  }
  if (spot <= 0 || lotSize <= 0) {
    throw new Error('Spot and lot size must be positive.');
  }

  const rate = ratePercent / 100;
  const legTimes: number[] = [];

  const analyzedLegs: AnalyzedLeg[] = legs.map((leg) => {
    const T = timeToExpiryYears(snapshotTime, leg.expiry);
    legTimes.push(T);

    const ivRes = solveImpliedVolatility(leg.type, leg.ltp, spot, leg.strike, T, rate);
    if (ivRes.status === 'UNAVAILABLE') {
      return {
        ...leg,
        ivStatus: 'UNAVAILABLE',
        iv: null,
        ivReason: ivRes.reason,
        greeks: null,
      };
    }

    const effectiveT = Math.max(T - daysForward / 365, 0);
    const effectiveSigma = Math.max((ivRes.iv + ivShiftPoints) / 100, 1e-4);
    const sign = leg.side === 'BUY' ? 1 : -1;
    const scale = sign * leg.lots * lotSize;

    if (effectiveT <= 1e-9) {
      // At expiry, Greeks collapse; delta is 1/0/-1 based on ITM status.
      const itm = leg.type === 'CE' ? spot > leg.strike : spot < leg.strike;
      const unitDelta = itm ? (leg.type === 'CE' ? 1 : -1) : 0;
      return {
        ...leg,
        ivStatus: 'OK',
        iv: roundTo(ivRes.iv, 4),
        ivReason: null,
        greeks: {
          delta: roundTo(unitDelta * scale, 4),
          gamma: 0,
          theta: 0,
          vega: 0,
        },
      };
    }

    const bs = blackScholes(leg.type, spot, leg.strike, effectiveT, rate, effectiveSigma);
    return {
      ...leg,
      ivStatus: 'OK',
      iv: roundTo(ivRes.iv, 4),
      ivReason: null,
      greeks: {
        delta: roundTo(bs.delta * scale, 4),
        gamma: roundTo(bs.gamma * scale, 4),
        theta: roundTo(bs.theta * scale, 4),
        vega: roundTo(bs.vega * scale, 4),
      },
    };
  });

  let netDelta = 0;
  let netGamma = 0;
  let netTheta = 0;
  let netVega = 0;
  let unavailableCount = 0;

  for (const leg of analyzedLegs) {
    if (!leg.greeks) {
      unavailableCount += 1;
      continue;
    }
    netDelta += leg.greeks.delta;
    netGamma += leg.greeks.gamma;
    netTheta += leg.greeks.theta;
    netVega += leg.greeks.vega;
  }

  const netGreeks: NetGreeksResult = {
    delta: roundTo(netDelta, 4),
    gamma: roundTo(netGamma, 4),
    theta: roundTo(netTheta, 4),
    vega: roundTo(netVega, 4),
    hasUnavailableLegs: unavailableCount > 0,
    unavailableCount,
  };

  const expiryMetrics = calculateExactExpiryMetrics(legs, lotSize);

  const minStrike = Math.min(...legs.map((l) => l.strike));
  const maxStrike = Math.max(...legs.map((l) => l.strike));
  const strikeSpan = Math.max(maxStrike - minStrike, spot * 0.04);
  const lowBound = Math.max(1, Math.min(spot * (1 - horizonFraction), minStrike - strikeSpan * 0.6));
  const highBound = Math.max(spot * (1 + horizonFraction), maxStrike + strikeSpan * 0.6);

  // Combine uniform grid with exact strikes, current spot, and exact breakevens for sharp vertices
  const spotSet = new Set<number>();
  for (let i = 0; i <= gridSteps; i++) {
    spotSet.add(round2(lowBound + ((highBound - lowBound) * i) / gridSteps));
  }
  spotSet.add(round2(spot));
  for (const leg of legs) {
    spotSet.add(round2(leg.strike));
  }
  for (const be of expiryMetrics.breakevens) {
    if (be >= lowBound && be <= highBound) {
      spotSet.add(round2(be));
    }
  }

  const sortedSpots = Array.from(spotSet).sort((a, b) => a - b);
  let hasUnavailableTodayCurve = false;

  const payoffCurve: PayoffPoint[] = sortedSpots.map((s) => {
    const expPnl = round2(expiryPnlAtSpot(legs, s, lotSize));
    let todayPnl = 0;

    analyzedLegs.forEach((leg, idx) => {
      const sign = leg.side === 'BUY' ? 1 : -1;
      const scale = sign * leg.lots * lotSize;
      const T = legTimes[idx];
      const effectiveT = Math.max(T - daysForward / 365, 0);

      let theoPrice: number;
      if (effectiveT <= 1e-9) {
        theoPrice = legIntrinsic(leg.type, s, leg.strike);
      } else if (leg.ivStatus === 'OK' && leg.iv !== null) {
        const effectiveSigma = Math.max((leg.iv + ivShiftPoints) / 100, 1e-4);
        theoPrice = blackScholes(leg.type, s, leg.strike, effectiveT, rate, effectiveSigma).price;
      } else {
        hasUnavailableTodayCurve = true;
        theoPrice = legIntrinsic(leg.type, s, leg.strike);
      }

      todayPnl += (theoPrice - leg.ltp) * scale;
    });

    return {
      spot: s,
      expiryPnl: expPnl,
      todayPnl: round2(todayPnl),
    };
  });

  return {
    spot,
    lotSize,
    ratePercent,
    snapshotTime,
    netPremium: expiryMetrics.netPremium,
    maxProfit: expiryMetrics.maxProfit,
    maxLoss: expiryMetrics.maxLoss,
    breakevens: expiryMetrics.breakevens,
    legs: analyzedLegs,
    netGreeks,
    payoffCurve,
    hasUnavailableTodayCurve,
  };
}
