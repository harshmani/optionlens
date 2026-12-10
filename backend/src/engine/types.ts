export type OptionType = 'CE' | 'PE';
export type LegSide = 'BUY' | 'SELL';
export type IvStatus = 'OK' | 'UNAVAILABLE';

export interface ContractQuote {
  symbol: string;
  expiry: string;
  strike: number;
  type: OptionType;
  ltp: number;
  bid: number;
  ask: number;
  oi: number;
  ivStatus?: IvStatus;
  iv?: number | null;
  ivReason?: string | null;
}

export interface StrategyLegInput {
  side: LegSide;
  type: OptionType;
  strike: number;
  expiry: string;
  lots: number;
  ltp: number;
}

export interface GreeksValues {
  delta: number;
  gamma: number;
  theta: number;
  vega: number;
}

export interface BlackScholesResult extends GreeksValues {
  price: number;
  iv: number;
}

export type IvSolveResult =
  | { status: 'OK'; iv: number; iterations: number }
  | { status: 'UNAVAILABLE'; reason: string };

export interface AnalyzedLeg extends StrategyLegInput {
  ivStatus: IvStatus;
  iv: number | null;
  ivReason: string | null;
  greeks: GreeksValues | null;
}

export interface NetGreeksResult extends GreeksValues {
  hasUnavailableLegs: boolean;
  unavailableCount: number;
}

export interface PayoffPoint {
  spot: number;
  expiryPnl: number;
  todayPnl: number;
}

export interface StrategyAnalysisInput {
  legs: StrategyLegInput[];
  spot: number;
  lotSize: number;
  ratePercent: number;
  snapshotTime: string;
  ivShiftPoints?: number;
  daysForward?: number;
  horizonFraction?: number;
  gridSteps?: number;
}

export interface StrategyAnalysisResult {
  spot: number;
  lotSize: number;
  ratePercent: number;
  snapshotTime: string;
  netPremium: number;
  maxProfit: number | 'Unlimited';
  maxLoss: number | 'Unlimited';
  breakevens: number[];
  legs: AnalyzedLeg[];
  netGreeks: NetGreeksResult;
  payoffCurve: PayoffPoint[];
  hasUnavailableTodayCurve: boolean;
}
