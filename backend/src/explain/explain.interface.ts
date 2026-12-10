import { AnalyzedLeg, NetGreeksResult } from '../engine';

export const EXPLAIN_SERVICE = Symbol('EXPLAIN_SERVICE');

export interface ExplainStrategyInput {
  strategyName: string | null;
  symbol: string;
  spot: number;
  lotSize: number;
  netPremium: number;
  maxProfit: number | 'Unlimited';
  maxLoss: number | 'Unlimited';
  breakevens: number[];
  legs: AnalyzedLeg[];
  netGreeks: NetGreeksResult;
}

export interface ExplainStrategyResult {
  explanation: string;
  provider: 'mock' | 'openai' | 'gemini';
  model: string;
}

export interface ExplainService {
  explain(input: ExplainStrategyInput): Promise<ExplainStrategyResult>;
}
