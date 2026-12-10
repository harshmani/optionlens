'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AppShell } from '@/components/AppShell';
import { PayoffChart } from '@/components/PayoffChart';
import { ApiError, api } from '@/lib/api';
import { formatInr, formatNumber } from '@/lib/format';
import { StrategyAnalysisResponse } from '@/types/optionlens';

export default function ResultDetailPage() {
  const params = useParams<{ id: string }>();
  const analysisId = params.id;

  const [baseAnalysis, setBaseAnalysis] = useState<StrategyAnalysisResponse | null>(null);
  const [liveAnalysis, setLiveAnalysis] = useState<StrategyAnalysisResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [updatingCurve, setUpdatingCurve] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [ivShiftPoints, setIvShiftPoints] = useState(0);
  const [daysForward, setDaysForward] = useState(0);

  const [explaining, setExplaining] = useState(false);
  const [explanation, setExplanation] = useState<{
    text: string;
    provider: string;
    model: string;
  } | null>(null);
  const [explainError, setExplainError] = useState<string | null>(null);

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const data = await api.getAnalysis(analysisId);
        if (cancelled) return;
        setBaseAnalysis(data);
        setLiveAnalysis(data);
        setIvShiftPoints(data.ivShiftPoints ?? 0);
        setDaysForward(data.daysForward ?? 0);
        if (data.explanation) {
          setExplanation({
            text: data.explanation.text,
            provider: data.explanation.provider,
            model: data.explanation.model,
          });
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof ApiError ? err.message : 'Could not load analysis.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [analysisId]);

  // Max days to expiry from snapshotTime to earliest leg expiry
  const maxDaysForward = useMemo(() => {
    if (!baseAnalysis?.legs.length) return 30;
    const snapMs = new Date(`${baseAnalysis.snapshotTime}:00+05:30`).getTime();
    const expMs = new Date(`${baseAnalysis.legs[0].expiry}T15:30:00+05:30`).getTime();
    if (!Number.isFinite(snapMs) || !Number.isFinite(expMs)) return 30;
    return Math.max(0, Math.floor((expMs - snapMs) / 86_400_000));
  }, [baseAnalysis]);

  const handleSliderChange = (nextIvShift: number, nextDaysForward: number) => {
    setIvShiftPoints(nextIvShift);
    setDaysForward(nextDaysForward);

    if (!baseAnalysis) return;
    if (debounceRef.current) clearTimeout(debounceRef.current);

    debounceRef.current = setTimeout(async () => {
      setUpdatingCurve(true);
      try {
        const updated = await api.analyzeStrategy({
          chainSnapshotId: baseAnalysis.chainSnapshotId,
          strategyId: baseAnalysis.strategyId ?? undefined,
          strategyName: baseAnalysis.strategyName ?? undefined,
          ivShiftPoints: nextIvShift,
          daysForward: nextDaysForward,
          persist: false,
          legs: baseAnalysis.legs.map((l) => ({
            side: l.side,
            type: l.type,
            strike: l.strike,
            expiry: l.expiry,
            lots: l.lots,
          })),
        });
        setLiveAnalysis(updated);
      } catch {
        // Keep last valid curve if transient error occurs during drag
      } finally {
        setUpdatingCurve(false);
      }
    }, 120);
  };

  const handleExplain = async () => {
    if (!baseAnalysis?.analysisId) return;
    setExplainError(null);
    setExplaining(true);
    try {
      const res = await api.explainAnalysis(baseAnalysis.analysisId, baseAnalysis.strategyName);
      setExplanation({
        text: res.explanation,
        provider: res.provider,
        model: res.model,
      });
    } catch (err) {
      setExplainError(err instanceof ApiError ? err.message : 'Could not explain strategy.');
    } finally {
      setExplaining(false);
    }
  };

  const data = liveAnalysis ?? baseAnalysis;

  return (
    <AppShell>
      {loading ? (
        <div className="card">Loading strategy results...</div>
      ) : error || !data ? (
        <div className="alert alert-error">{error || 'Analysis not found.'}</div>
      ) : (
        <div style={{ display: 'grid', gap: '1.35rem' }}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '1rem',
              flexWrap: 'wrap',
            }}
          >
            <div>
              <h1 style={{ margin: 0, fontSize: '1.5rem' }}>
                {data.strategyName || 'Strategy Analysis'}
              </h1>
              <p className="mono" style={{ margin: '0.25rem 0 0', color: 'var(--muted)', fontSize: '0.85rem' }}>
                Spot ₹{formatNumber(data.spot)} • Lot Size {data.lotSize} • Rate {data.ratePercent}%
                • Snapshot {data.snapshotTime} IST
              </p>
            </div>
            <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
              <Link href="/builder" className="btn btn-secondary">
                ← Back to Builder
              </Link>
              <button
                type="button"
                className="btn btn-primary"
                disabled={explaining}
                onClick={() => void handleExplain()}
              >
                {explaining ? 'Generating Explanation...' : 'Explain this strategy'}
              </button>
            </div>
          </div>

          {data.netGreeks.hasUnavailableLegs && (
            <div className="alert alert-warn">
              <strong>Partial IV Warning:</strong> {data.netGreeks.unavailableCount} leg(s) had
              an LTP for which no Black–Scholes implied volatility exists (e.g. below intrinsic
              value). Those legs are marked &ldquo;Unavailable&rdquo; below instead of crashing.
            </div>
          )}

          {/* KPI Cards */}
          <div className="grid-4">
            <div className="card">
              <div className="label">Net Premium ({data.netPremium >= 0 ? 'Credit' : 'Debit'})</div>
              <div
                className="mono"
                style={{
                  fontSize: '1.35rem',
                  fontWeight: 700,
                  color: data.netPremium >= 0 ? 'var(--profit)' : 'var(--accent)',
                }}
              >
                {formatInr(data.netPremium)}
              </div>
            </div>

            <div className="card">
              <div className="label">Max Profit (at Expiry)</div>
              <div
                className="mono"
                style={{ fontSize: '1.35rem', fontWeight: 700, color: 'var(--profit)' }}
              >
                {formatInr(data.maxProfit)}
              </div>
            </div>

            <div className="card">
              <div className="label">Max Loss (at Expiry)</div>
              <div
                className="mono"
                style={{ fontSize: '1.35rem', fontWeight: 700, color: 'var(--loss)' }}
              >
                {formatInr(data.maxLoss)}
              </div>
            </div>

            <div className="card">
              <div className="label">Exact Breakeven(s)</div>
              <div className="mono" style={{ fontSize: '1.15rem', fontWeight: 700 }}>
                {data.breakevens.length
                  ? data.breakevens.map((b) => formatNumber(b, 2)).join(' / ')
                  : 'None'}
              </div>
            </div>
          </div>

          {/* Payoff Chart + Interactive Scenario Sliders */}
          <div className="card" style={{ display: 'grid', gap: '1rem' }}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '0.5rem',
              }}
            >
              <h2 style={{ margin: 0, fontSize: '1.12rem' }}>
                Payoff at Expiry vs. Theoretical P&amp;L Today
              </h2>
              {updatingCurve && (
                <span style={{ fontSize: '0.82rem', color: 'var(--accent)' }}>
                  Updating today curve...
                </span>
              )}
            </div>

            <div
              className="grid-2"
              style={{
                background: 'var(--surface-soft)',
                padding: '0.9rem 1rem',
                borderRadius: 10,
                border: '1px solid var(--border)',
              }}
            >
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem' }}>
                  <span style={{ fontWeight: 600 }}>IV Shift (Scenario Slider)</span>
                  <span className="mono" style={{ color: 'var(--accent)' }}>
                    {ivShiftPoints > 0 ? `+${ivShiftPoints}` : ivShiftPoints} pts
                  </span>
                </div>
                <input
                  type="range"
                  min={-10}
                  max={10}
                  step={0.5}
                  value={ivShiftPoints}
                  onChange={(e) => handleSliderChange(Number(e.target.value), daysForward)}
                  style={{ width: '100%', marginTop: '0.35rem' }}
                />
              </div>

              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem' }}>
                  <span style={{ fontWeight: 600 }}>Days Forward</span>
                  <span className="mono" style={{ color: 'var(--accent)' }}>
                    +{daysForward} / {maxDaysForward} days
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={Math.max(1, maxDaysForward)}
                  step={1}
                  value={daysForward}
                  onChange={(e) => handleSliderChange(ivShiftPoints, Number(e.target.value))}
                  style={{ width: '100%', marginTop: '0.35rem' }}
                />
              </div>
            </div>

            <PayoffChart data={data.payoffCurve} spot={data.spot} breakevens={data.breakevens} />
          </div>

          {/* Net Greeks */}
          <div className="card" style={{ display: 'grid', gap: '0.85rem' }}>
            <h2 style={{ margin: 0, fontSize: '1.12rem' }}>
              Net Position Greeks (Scaled by Lots × Lot Size)
            </h2>
            <div className="grid-4">
              <div style={{ background: 'var(--surface-soft)', padding: '0.8rem', borderRadius: 8 }}>
                <div className="label">Net Delta (per ₹1 move)</div>
                <div className="mono" style={{ fontSize: '1.15rem', fontWeight: 700 }}>
                  {formatNumber(data.netGreeks.delta, 2)}
                </div>
              </div>
              <div style={{ background: 'var(--surface-soft)', padding: '0.8rem', borderRadius: 8 }}>
                <div className="label">Net Gamma</div>
                <div className="mono" style={{ fontSize: '1.15rem', fontWeight: 700 }}>
                  {formatNumber(data.netGreeks.gamma, 4)}
                </div>
              </div>
              <div style={{ background: 'var(--surface-soft)', padding: '0.8rem', borderRadius: 8 }}>
                <div className="label">Net Theta (per day)</div>
                <div
                  className="mono"
                  style={{
                    fontSize: '1.15rem',
                    fontWeight: 700,
                    color: data.netGreeks.theta >= 0 ? 'var(--profit)' : 'var(--loss)',
                  }}
                >
                  {formatInr(data.netGreeks.theta)}
                </div>
              </div>
              <div style={{ background: 'var(--surface-soft)', padding: '0.8rem', borderRadius: 8 }}>
                <div className="label">Net Vega (per 1% IV)</div>
                <div className="mono" style={{ fontSize: '1.15rem', fontWeight: 700 }}>
                  {formatInr(data.netGreeks.vega)}
                </div>
              </div>
            </div>
          </div>

          {/* Legs Table */}
          <div className="card" style={{ display: 'grid', gap: '0.85rem' }}>
            <h2 style={{ margin: 0, fontSize: '1.12rem' }}>Strategy Legs &amp; Greeks</h2>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Side</th>
                    <th>Contract</th>
                    <th>Lots</th>
                    <th>Entry LTP</th>
                    <th>Solved IV</th>
                    <th>Delta</th>
                    <th>Gamma</th>
                    <th>Theta / day</th>
                    <th>Vega / 1% IV</th>
                  </tr>
                </thead>
                <tbody className="mono">
                  {data.legs.map((leg, i) => (
                    <tr key={i}>
                      <td>
                        <span
                          className={`badge ${leg.side === 'BUY' ? 'badge-buy' : 'badge-sell'}`}
                        >
                          {leg.side}
                        </span>
                      </td>
                      <td>
                        {leg.strike} {leg.type} ({leg.expiry})
                      </td>
                      <td>{leg.lots}</td>
                      <td>₹{formatNumber(leg.ltp)}</td>
                      <td>
                        {leg.ivStatus === 'OK' && leg.iv !== null ? (
                          `${formatNumber(leg.iv, 2)}%`
                        ) : (
                          <span className="badge badge-warn" title={leg.ivReason ?? ''}>
                            Unavailable
                          </span>
                        )}
                      </td>
                      <td>{leg.greeks ? formatNumber(leg.greeks.delta, 2) : '—'}</td>
                      <td>{leg.greeks ? formatNumber(leg.greeks.gamma, 4) : '—'}</td>
                      <td>{leg.greeks ? formatInr(leg.greeks.theta) : '—'}</td>
                      <td>{leg.greeks ? formatInr(leg.greeks.vega) : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* AI Strategy Explanation */}
          <div className="card" style={{ display: 'grid', gap: '0.85rem' }}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '1rem',
                flexWrap: 'wrap',
              }}
            >
              <h2 style={{ margin: 0, fontSize: '1.12rem' }}>Plain-English Strategy Explanation</h2>
              {explanation && (
                <span className="badge badge-info mono">
                  {explanation.provider} • {explanation.model}
                </span>
              )}
            </div>

            {explainError && <div className="alert alert-error">{explainError}</div>}

            {explanation ? (
              <div style={{ whiteSpace: 'pre-line', color: 'var(--text)', fontSize: '0.95rem' }}>
                {explanation.text}
              </div>
            ) : (
              <p style={{ margin: 0, color: 'var(--muted)' }}>
                Click &ldquo;Explain this strategy&rdquo; to generate a beginner-friendly summary
                using only the exact calculated numbers above.
              </p>
            )}
          </div>
        </div>
      )}
    </AppShell>
  );
}
