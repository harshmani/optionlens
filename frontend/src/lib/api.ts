import {
  AuthResponse,
  AuthUser,
  CsvRowError,
  OptionChainSnapshot,
  SavedStrategy,
  StrategyAnalysisResponse,
  StrategyLegDraft,
} from '@/types/optionlens';

const API_BASE = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000').replace(/\/$/, '');
const TOKEN_KEY = 'optionlens_jwt';
const USER_KEY = 'optionlens_user';

export class ApiError extends Error {
  statusCode: number;
  rowErrors?: CsvRowError[];
  details?: unknown;

  constructor(message: string, statusCode: number, rowErrors?: CsvRowError[], details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.statusCode = statusCode;
    this.rowErrors = rowErrors;
    this.details = details;
  }
}

export function getStoredToken(): string | null {
  if (typeof window === 'undefined') return null;
  return window.localStorage.getItem(TOKEN_KEY);
}

export function getStoredUser(): AuthUser | null {
  if (typeof window === 'undefined') return null;
  const raw = window.localStorage.getItem(USER_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as AuthUser;
  } catch {
    return null;
  }
}

export function saveAuthSession(auth: AuthResponse): void {
  window.localStorage.setItem(TOKEN_KEY, auth.accessToken);
  window.localStorage.setItem(USER_KEY, JSON.stringify(auth.user));
}

export function clearAuthSession(): void {
  window.localStorage.removeItem(TOKEN_KEY);
  window.localStorage.removeItem(USER_KEY);
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers = new Headers(init.headers);
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (!(init.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers,
  });

  const text = await res.text();
  let data: Record<string, unknown> = {};
  if (text) {
    try {
      data = JSON.parse(text) as Record<string, unknown>;
    } catch {
      data = { message: text };
    }
  }

  if (!res.ok) {
    const message =
      typeof data.message === 'string' ? data.message : `Request failed (${res.status})`;
    const rowErrors = Array.isArray(data.rowErrors) ? (data.rowErrors as CsvRowError[]) : undefined;
    throw new ApiError(message, res.status, rowErrors, data);
  }

  return data as T;
}

export const api = {
  signup(email: string, password: string) {
    return request<AuthResponse>('/auth/signup', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
  },
  login(email: string, password: string) {
    return request<AuthResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
  },
  me() {
    return request<AuthUser>('/auth/me');
  },
  listChains() {
    return request<OptionChainSnapshot[]>('/chains');
  },
  getChain(id: string) {
    return request<OptionChainSnapshot>(`/chains/${encodeURIComponent(id)}`);
  },
  uploadChain(formData: FormData) {
    return request<OptionChainSnapshot>('/chains/upload', {
      method: 'POST',
      body: formData,
    });
  },
  deleteChain(id: string) {
    return request<{ deleted: boolean }>(`/chains/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },
  listPresets() {
    return request<string[]>('/strategies/presets');
  },
  buildPreset(name: 'Long straddle' | 'Bull call spread' | 'Iron condor', chainSnapshotId: string) {
    return request<{ name: string; chainSnapshotId: string; legs: StrategyLegDraft[] }>(
      '/strategies/preset',
      {
        method: 'POST',
        body: JSON.stringify({ name, chainSnapshotId }),
      },
    );
  },
  listStrategies() {
    return request<SavedStrategy[]>('/strategies');
  },
  saveStrategy(name: string, chainSnapshotId: string, legs: StrategyLegDraft[]) {
    return request<SavedStrategy>('/strategies', {
      method: 'POST',
      body: JSON.stringify({
        name,
        chainSnapshotId,
        legs: legs.map((l) => ({
          side: l.side,
          type: l.type,
          strike: l.strike,
          expiry: l.expiry,
          lots: l.lots,
        })),
      }),
    });
  },
  deleteStrategy(id: string) {
    return request<{ deleted: boolean }>(`/strategies/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },
  analyzeStrategy(payload: {
    chainSnapshotId: string;
    strategyId?: string;
    strategyName?: string;
    ivShiftPoints?: number;
    daysForward?: number;
    persist?: boolean;
    legs: StrategyLegDraft[];
  }) {
    return request<StrategyAnalysisResponse>('/strategies/analyze', {
      method: 'POST',
      body: JSON.stringify({
        ...payload,
        legs: payload.legs.map((l) => ({
          side: l.side,
          type: l.type,
          strike: l.strike,
          expiry: l.expiry,
          lots: l.lots,
        })),
      }),
    });
  },
  listAnalyses() {
    return request<StrategyAnalysisResponse[]>('/strategies/analyses');
  },
  getAnalysis(id: string) {
    return request<StrategyAnalysisResponse>(`/strategies/analyses/${encodeURIComponent(id)}`);
  },
  explainAnalysis(analysisId: string, strategyName?: string | null) {
    return request<{ explanation: string; provider: string; model: string }>('/explain', {
      method: 'POST',
      body: JSON.stringify({ analysisId, strategyName: strategyName || undefined }),
    });
  },
};
