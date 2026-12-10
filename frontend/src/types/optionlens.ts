export type OptionType = 'CE' | 'PE';
export type LegSide = 'BUY' | 'SELL';
export type IvStatus = 'OK' | 'UNAVAILABLE';

export interface AuthUser {
  id: string;
  email: string;
}

export interface AuthResponse {
  accessToken: string;
  user: AuthUser;
}

export interface ContractQuote {
  symbol: string;
  expiry: string;
  strike: number;
  type: OptionType;
  ltp: number;
  bid: number;
  ask: number;
  oi: number;
  ivStatus: IvStatus;
  iv: number | null;
  ivReason: string | null;
}

export interface OptionChainSnapshot {
  id: string;
  symbol: string;
  expiry: string;
  spot: number;
  lotSize: number;
  riskFreeRatePercent: number;
  snapshotTime: string;
  contracts: ContractQuote[];
  createdAt?: string;
}

export interface StrategyLegDraft {
  side: LegSide;
  type: OptionType;
  strike: number;
  expiry: string;
  lots: number;
  ltp?: number;
}

export interface SavedStrategy {
  id: string;
  name: string;
  chainSnapshotId: string;
  symbol: string;
  createdAt: string;
  legs: Array<StrategyLegDraft & { id: string; legOrder: number; ltp: number }>;
}

export interface GreeksValues {
  delta: number;
  gamma: number;
  theta: number;
  vega: number;
}

export interface AnalyzedLeg {
  side: LegSide;
  type: OptionType;
  strike: number;
  expiry: string;
  lots: number;
  ltp: number;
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

export interface ExplainRecord {
  text: string;
  provider: string;
  model: string;
  generatedAt: string;
}

export interface StrategyAnalysisResponse {
  analysisId: string | null;
  chainSnapshotId: string;
  symbol?: string;
  expiry?: string;
  strategyId: string | null;
  strategyName: string | null;
  ivShiftPoints: number;
  daysForward: number;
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
  explanation?: ExplainRecord | null;
}

export interface CsvRowError {
  row: number;
  symbol: string;
  expiry: string;
  strike: string | number;
  type: string;
  errors: string[];
}
