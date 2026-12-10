import { blackScholes } from './black-scholes';
import { IvSolveResult, OptionType } from './types';

const MIN_SIGMA = 1e-4; // 0.01%
const MAX_SIGMA = 5.0; // 500%
const EXPANDED_MAX_SIGMA = 10.0; // 1000%
const MAX_ITERATIONS = 100;
const PRICE_TOLERANCE = 1e-7;

/**
 * Solves implied volatility (in percentage points, e.g. 18.5) from option LTP using
 * safeguarded Newton-Raphson with bisection fallback. Never throws for boundary prices;
 * instead returns `{ status: 'UNAVAILABLE', reason }` so callers can flag the leg.
 */
export function solveImpliedVolatility(
  type: OptionType,
  marketPrice: number,
  spot: number,
  strike: number,
  T: number,
  rate: number,
): IvSolveResult {
  if (!Number.isFinite(marketPrice) || marketPrice <= 0) {
    return { status: 'UNAVAILABLE', reason: 'Option LTP must be positive to solve IV.' };
  }
  if (!Number.isFinite(spot) || spot <= 0 || !Number.isFinite(strike) || strike <= 0 || T <= 0) {
    return { status: 'UNAVAILABLE', reason: 'Invalid spot, strike, or time to expiry.' };
  }

  const discount = Math.exp(-rate * T);
  const intrinsic = type === 'CE' ? Math.max(spot - strike, 0) : Math.max(strike - spot, 0);
  if (marketPrice < intrinsic - 1e-8) {
    return {
      status: 'UNAVAILABLE',
      reason: 'LTP is below intrinsic value; no implied volatility exists.',
    };
  }

  const discountedLowerBound =
    type === 'CE' ? Math.max(spot - strike * discount, 0) : Math.max(strike * discount - spot, 0);
  if (marketPrice <= discountedLowerBound + 1e-8) {
    return {
      status: 'UNAVAILABLE',
      reason: 'LTP is at or below theoretical Black-Scholes lower bound; no positive IV exists.',
    };
  }

  const upperBound = type === 'CE' ? spot : strike * discount;
  if (marketPrice >= upperBound - 1e-8) {
    return {
      status: 'UNAVAILABLE',
      reason: 'LTP is at or above theoretical Black-Scholes upper bound.',
    };
  }

  let lo = MIN_SIGMA;
  let hi = MAX_SIGMA;
  let priceAtHi = blackScholes(type, spot, strike, T, rate, hi).price;
  if (priceAtHi < marketPrice) {
    hi = EXPANDED_MAX_SIGMA;
    priceAtHi = blackScholes(type, spot, strike, T, rate, hi).price;
    if (priceAtHi < marketPrice) {
      return {
        status: 'UNAVAILABLE',
        reason: 'Implied volatility exceeds 1000% or did not converge.',
      };
    }
  }

  // Brenner-Subrahmanyam initial guess clamped strictly inside (lo, hi)
  const brenner = Math.sqrt((2 * Math.PI) / T) * (marketPrice / spot);
  let sigma = Number.isFinite(brenner) ? Math.min(Math.max(brenner, 0.05), hi * 0.8) : 0.25;
  if (sigma <= lo || sigma >= hi) {
    sigma = 0.5 * (lo + hi);
  }

  for (let i = 1; i <= MAX_ITERATIONS; i++) {
    const bs = blackScholes(type, spot, strike, T, rate, sigma);
    const diff = bs.price - marketPrice;

    if (Math.abs(diff) <= PRICE_TOLERANCE || hi - lo <= 1e-9) {
      return { status: 'OK', iv: sigma * 100, iterations: i };
    }

    if (diff > 0) {
      hi = sigma;
    } else {
      lo = sigma;
    }

    // bs.vega is per 1% IV point, so raw dPrice/dSigma = bs.vega * 100
    const vegaRaw = bs.vega * 100;
    const newtonStep = vegaRaw > 1e-10 ? sigma - diff / vegaRaw : NaN;

    if (Number.isFinite(newtonStep) && newtonStep > lo && newtonStep < hi) {
      sigma = newtonStep;
    } else {
      sigma = 0.5 * (lo + hi);
    }
  }

  const finalCheck = blackScholes(type, spot, strike, T, rate, sigma).price;
  if (Math.abs(finalCheck - marketPrice) <= 1e-4) {
    return { status: 'OK', iv: sigma * 100, iterations: MAX_ITERATIONS };
  }

  return { status: 'UNAVAILABLE', reason: 'IV solver did not converge within 100 iterations.' };
}
