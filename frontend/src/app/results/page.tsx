'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { AppShell } from '@/components/AppShell';
import { ApiError, api } from '@/lib/api';
import { formatInr } from '@/lib/format';
import { StrategyAnalysisResponse } from '@/types/optionlens';

export default function ResultsIndexPage() {
  const router = useRouter();
  const [analyses, setAnalyses] = useState<StrategyAnalysisResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const list = await api.listAnalyses();
        if (cancelled) return;
        if (list.length === 1 && list[0].analysisId) {
          router.replace(`/results/${list[0].analysisId}`);
          return;
        }
        setAnalyses(list);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof ApiError ? err.message : 'Failed to load recent analyses.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [router]);

  return (
    <AppShell>
      <div style={{ display: 'grid', gap: '1.25rem' }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '1rem',
            flexWrap: 'wrap',
          }}
        >
          <h1 style={{ margin: 0, fontSize: '1.5rem' }}>Recent analyses</h1>
          <Link href="/builder" className="btn btn-primary">
            New analysis
          </Link>
        </div>

        {error && <div className="alert alert-error">{error}</div>}

        {loading ? (
          <div className="card">Loading analysis snapshots...</div>
        ) : analyses.length === 0 ? (
          <div className="card" style={{ display: 'grid', gap: '0.85rem' }}>
            <p style={{ margin: 0, color: 'var(--muted)' }}>
              No analyses computed yet. Build a strategy and click Analyze to view payoff &amp;
              Greeks.
            </p>
            <div>
              <Link href="/builder" className="btn btn-primary">
                Go to Strategy Builder →
              </Link>
            </div>
          </div>
        ) : (
          <div style={{ display: 'grid', gap: '0.75rem' }}>
            {analyses.map((a) => (
              <Link
                key={a.analysisId}
                href={`/results/${a.analysisId}`}
                className="card"
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '1rem',
                  flexWrap: 'wrap',
                }}
              >
                <div>
                  <div style={{ fontWeight: 700, fontSize: '1.05rem' }}>
                    {a.strategyName || 'Analyzed Strategy'}
                  </div>
                  <div className="mono" style={{ fontSize: '0.82rem', color: 'var(--muted)' }}>
                    Spot {a.spot} • {a.legs.length} leg(s) • Breakevens:{' '}
                    {a.breakevens.length ? a.breakevens.join(', ') : 'None'}
                  </div>
                </div>
                <div className="mono" style={{ textAlign: 'right', fontSize: '0.88rem' }}>
                  <div style={{ color: 'var(--profit)' }}>Max Profit: {formatInr(a.maxProfit)}</div>
                  <div style={{ color: 'var(--loss)' }}>Max Loss: {formatInr(a.maxLoss)}</div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
