import { BlackScholesResult, OptionType } from './types';

const SQRT_2PI = Math.sqrt(2 * Math.PI);
const SQRT_2 = Math.sqrt(2);
const DAYS_PER_YEAR = 365;

/**
 * Standard normal cumulative distribution function N(x) via Abramowitz & Stegun 7.1.26.
 * Guarantees exact symmetry N(x) + N(-x) = 1 for put-call parity.
 */
export function normalCdf(x: number): number {
  const sign = x < 0 ? -1 : 1;
  const z = Math.abs(x) / SQRT_2;
  const t = 1 / (1 + 0.3275911 * z);
  const erf =
    1 -
    (((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) *
      t) *
      Math.exp(-z * z);
  return 0.5 * (1 + sign * erf);
}

/**
 * Standard normal probability density function n(x).
 */
export function normalPdf(x: number): number {
  return Math.exp(-0.5 * x * x) / SQRT_2PI;
}

/**
 * Computes European Black-Scholes option fair value and per-unit Greeks (no dividends).
 *
 * - `sigma` is annualized volatility as a decimal (e.g. 0.18 for 18%).
 * - `rate` is continuously compounded annual risk-free rate as a decimal (e.g. 0.065 for 6.5%).
 * - `delta` is price change per ₹1 underlying move.
 * - `gamma` is delta change per ₹1 underlying move.
 * - `theta` is price change per calendar day (annual theta / 365).
 * - `vega` is price change per 1 percentage point of IV (dPrice/dSigma / 100).
 */
export function blackScholes(
  type: OptionType,
  spot: number,
  strike: number,
  T: number,
  rate: number,
  sigma: number,
): BlackScholesResult {
  if (spot <= 0 || strike <= 0 || T <= 0 || sigma <= 0) {
    throw new Error('Spot, strike, time to expiry, and volatility must all be positive.');
  }

  const rootT = Math.sqrt(T);
  const volRootT = sigma * rootT;
  const d1 = (Math.log(spot / strike) + (rate + 0.5 * sigma * sigma) * T) / volRootT;
  const d2 = d1 - volRootT;
  const discount = Math.exp(-rate * T);
  const pdfD1 = normalPdf(d1);

  const isCall = type === 'CE';
  const nd1 = normalCdf(d1);
  const nd2 = normalCdf(d2);

  const price = isCall
    ? spot * nd1 - strike * discount * nd2
    : strike * discount * normalCdf(-d2) - spot * normalCdf(-d1);

  const delta = isCall ? nd1 : nd1 - 1;
  const gamma = pdfD1 / (spot * volRootT);

  const annualTheta = isCall
    ? -(spot * pdfD1 * sigma) / (2 * rootT) - rate * strike * discount * nd2
    : -(spot * pdfD1 * sigma) / (2 * rootT) + rate * strike * discount * normalCdf(-d2);

  const vega = (spot * pdfD1 * rootT) / 100;

  return {
    price,
    iv: sigma * 100,
    delta,
    gamma,
    theta: annualTheta / DAYS_PER_YEAR,
    vega,
  };
}
