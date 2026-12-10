'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { AppShell } from '@/components/AppShell';
import { ApiError, api } from '@/lib/api';
import { formatNumber } from '@/lib/format';
import {
  OptionChainSnapshot,
  OptionType,
  SavedStrategy,
  StrategyLegDraft,
} from '@/types/optionlens';

const PRESET_NAMES = ['Long straddle', 'Bull call spread', 'Iron condor'] as const;

function BuilderInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialChainId = searchParams.get('chainId');

  const [chains, setChains] = useState<OptionChainSnapshot[]>([]);
  const [selectedChainId, setSelectedChainId] = useState<string>('');
  const [savedStrategies, setSavedStrategies] = useState<SavedStrategy[]>([]);
  const [strategyName, setStrategyName] = useState('My NIFTY Strategy');
  const [activeStrategyId, setActiveStrategyId] = useState<string | undefined>(undefined);
  const [legs, setLegs] = useState<StrategyLegDraft[]>([]);

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const selectedChain = useMemo(
    () => chains.find((c) => c.id === selectedChainId) ?? null,
    [chains, selectedChainId],
  );

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [chainList, stratList] = await Promise.all([api.listChains(), api.listStrategies()]);
      setChains(chainList);
      setSavedStrategies(stratList);

      const chosen =
        (initialChainId && chainList.find((c) => c.id === initialChainId)) || chainList[0] || null;
      if (chosen) {
        setSelectedChainId(chosen.id);
        const defaultContract = chosen.contracts[0];
        if (defaultContract) {
          setLegs([
            {
              side: 'BUY',
              type: defaultContract.type,
              strike: defaultContract.strike,
              expiry: defaultContract.expiry,
              lots: 1,
              ltp: defaultContract.ltp,
            },
          ]);
        }
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load builder data.');
    } finally {
      setLoading(false);
    }
  }, [initialChainId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleChainChange = (chainId: string) => {
    setSelectedChainId(chainId);
    setActiveStrategyId(undefined);
    const chain = chains.find((c) => c.id === chainId);
    if (chain && chain.contracts.length > 0) {
      const first = chain.contracts[0];
      setLegs([
        {
          side: 'BUY',
          type: first.type,
          strike: first.strike,
          expiry: first.expiry,
          lots: 1,
          ltp: first.ltp,
        },
      ]);
    } else {
      setLegs([]);
    }
  };

  const applyPreset = async (presetName: (typeof PRESET_NAMES)[number]) => {
    if (!selectedChain) return;
    setError(null);
    setInfo(null);
    setBusy(true);
    try {
      const res = await api.buildPreset(presetName, selectedChain.id);
      setLegs(res.legs);
      setStrategyName(presetName);
      setActiveStrategyId(undefined);
      setInfo(`Loaded "${presetName}" preset from ${selectedChain.symbol} chain.`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to build preset.');
    } finally {
      setBusy(false);
    }
  };

  const addLeg = () => {
    if (!selectedChain || legs.length >= 4) return;
    const contract = selectedChain.contracts[0];
    if (!contract) return;
    setLegs((prev) => [
      ...prev,
      {
        side: 'BUY',
        type: contract.type,
        strike: contract.strike,
        expiry: contract.expiry,
        lots: 1,
        ltp: contract.ltp,
      },
    ]);
  };

  const updateLeg = (
    index: number,
    patch: Partial<Pick<StrategyLegDraft, 'side' | 'type' | 'strike' | 'lots'>>,
  ) => {
    if (!selectedChain) return;
    setLegs((prev) =>
      prev.map((leg, idx) => {
        if (idx !== index) return leg;
        const nextType: OptionType = patch.type ?? leg.type;
        const typeContracts = selectedChain.contracts.filter((c) => c.type === nextType);
        const requestedStrike = patch.strike ?? leg.strike;
        const match =
          typeContracts.find((c) => c.strike === requestedStrike) ?? typeContracts[0];
        return {
          ...leg,
          ...patch,
          type: nextType,
          strike: match ? match.strike : requestedStrike,
          expiry: match ? match.expiry : leg.expiry,
          ltp: match ? match.ltp : leg.ltp,
        };
      }),
    );
  };

  const removeLeg = (index: number) => {
    if (legs.length <= 1) return;
    setLegs((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSaveStrategy = async () => {
    if (!selectedChain || !legs.length) return;
    setError(null);
    setInfo(null);
    setBusy(true);
    try {
      const saved = await api.saveStrategy(strategyName, selectedChain.id, legs);
      setActiveStrategyId(saved.id);
      setSavedStrategies((prev) => [saved, ...prev]);
      setInfo(`Saved "${saved.name}" to PostgreSQL.`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save strategy.');
    } finally {
      setBusy(false);
    }
  };

  const handleLoadSaved = (saved: SavedStrategy) => {
    setError(null);
    setInfo(null);
    const matchingChain = chains.find((c) => c.id === saved.chainSnapshotId);
    if (matchingChain) {
      setSelectedChainId(matchingChain.id);
    }
    setStrategyName(saved.name);
    setActiveStrategyId(saved.id);
    setLegs(
      saved.legs.map((l) => ({
        side: l.side,
        type: l.type,
        strike: l.strike,
        expiry: l.expiry,
        lots: l.lots,
        ltp: l.ltp,
      })),
    );
    setInfo(`Loaded saved strategy "${saved.name}".`);
  };

  const handleDeleteSaved = async (id: string) => {
    try {
      await api.deleteStrategy(id);
      setSavedStrategies((prev) => prev.filter((s) => s.id !== id));
      if (activeStrategyId === id) setActiveStrategyId(undefined);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to delete strategy.');
    }
  };

  const handleAnalyze = async () => {
    if (!selectedChain || !legs.length) return;
    setError(null);
    setBusy(true);
    try {
      const analysis = await api.analyzeStrategy({
        chainSnapshotId: selectedChain.id,
        strategyId: activeStrategyId,
        strategyName,
        persist: true,
        legs,
      });
      if (analysis.analysisId) {
        router.push(`/results/${analysis.analysisId}`);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Analysis failed.');
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="card">
        <p style={{ margin: 0, color: 'var(--muted)' }}>Loading chains and saved strategies...</p>
      </div>
    );
  }

  if (chains.length === 0) {
    return (
      <div className="card" style={{ display: 'grid', gap: '0.85rem' }}>
        <h2 style={{ margin: 0 }}>No option chains yet</h2>
        <p style={{ margin: 0, color: 'var(--muted)' }}>
          Upload an option chain CSV first before building a strategy.
        </p>
        <div>
          <Link href="/upload" className="btn btn-primary">
            Upload a chain
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div style={{ display: 'grid', gap: '1.5rem' }}>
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
          <h1 style={{ margin: 0, fontSize: '1.5rem' }}>Build a strategy</h1>
          <p style={{ margin: '0.25rem 0 0', color: 'var(--muted)', fontSize: '0.92rem' }}>
            Compose 1–4 option legs using prices from your uploaded snapshot or start from a preset.
          </p>
        </div>
        <button
          type="button"
          className="btn btn-primary"
          disabled={busy || !legs.length}
          onClick={() => void handleAnalyze()}
        >
          {busy ? 'Computing...' : 'Analyze Payoff & Greeks →'}
        </button>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {info && <div className="alert alert-success">{info}</div>}

      <div className="card" style={{ display: 'grid', gap: '1rem' }}>
        <div className="grid-2">
          <div>
            <label className="label" htmlFor="chainSelect">
              Option Chain Snapshot
            </label>
            <select
              id="chainSelect"
              className="select"
              value={selectedChainId}
              onChange={(e) => handleChainChange(e.target.value)}
            >
              {chains.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.symbol} • Expiry {c.expiry} • Spot {c.spot} • Lot {c.lotSize} ({c.snapshotTime}{' '}
                  IST)
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="label" htmlFor="strategyName">
              Strategy Name
            </label>
            <input
              id="strategyName"
              className="input"
              maxLength={80}
              value={strategyName}
              onChange={(e) => setStrategyName(e.target.value)}
            />
          </div>
        </div>

        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
          <span style={{ fontSize: '0.84rem', color: 'var(--muted)', fontWeight: 600 }}>
            Presets:
          </span>
          {PRESET_NAMES.map((preset) => (
            <button
              key={preset}
              type="button"
              className="btn btn-secondary"
              disabled={busy}
              onClick={() => void applyPreset(preset)}
            >
              {preset}
            </button>
          ))}
        </div>

        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Side</th>
                <th>Type</th>
                <th>Strike</th>
                <th>Expiry</th>
                <th>Lots</th>
                <th>Entry LTP</th>
                <th>IV %</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {legs.map((leg, idx) => {
                const typeContracts =
                  selectedChain?.contracts.filter((c) => c.type === leg.type) ?? [];
                const activeContract = typeContracts.find((c) => c.strike === leg.strike);
                return (
                  <tr key={idx}>
                    <td className="mono">{idx + 1}</td>
                    <td>
                      <select
                        className="select"
                        style={{ minWidth: 92 }}
                        value={leg.side}
                        onChange={(e) =>
                          updateLeg(idx, { side: e.target.value as 'BUY' | 'SELL' })
                        }
                      >
                        <option value="BUY">BUY</option>
                        <option value="SELL">SELL</option>
                      </select>
                    </td>
                    <td>
                      <select
                        className="select"
                        style={{ minWidth: 82 }}
                        value={leg.type}
                        onChange={(e) => updateLeg(idx, { type: e.target.value as OptionType })}
                      >
                        <option value="CE">CE</option>
                        <option value="PE">PE</option>
                      </select>
                    </td>
                    <td>
                      <select
                        className="select mono"
                        style={{ minWidth: 112 }}
                        value={leg.strike}
                        onChange={(e) => updateLeg(idx, { strike: Number(e.target.value) })}
                      >
                        {typeContracts.map((c) => (
                          <option key={c.strike} value={c.strike}>
                            {c.strike}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="mono">{leg.expiry}</td>
                    <td>
                      <input
                        className="input mono"
                        type="number"
                        min={1}
                        max={10000}
                        style={{ width: 82 }}
                        value={leg.lots}
                        onChange={(e) =>
                          updateLeg(idx, { lots: Math.max(1, Number(e.target.value) || 1) })
                        }
                      />
                    </td>
                    <td className="mono">
                      ₹{formatNumber(activeContract?.ltp ?? leg.ltp ?? 0)}
                    </td>
                    <td className="mono">
                      {activeContract?.ivStatus === 'OK' && activeContract.iv !== null ? (
                        `${formatNumber(activeContract.iv)}%`
                      ) : (
                        <span className="badge badge-warn">Unavailable</span>
                      )}
                    </td>
                    <td>
                      <button
                        type="button"
                        className="btn btn-danger"
                        style={{ padding: '0.35rem 0.65rem', fontSize: '0.8rem' }}
                        disabled={legs.length <= 1}
                        onClick={() => removeLeg(idx)}
                      >
                        Remove
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '0.75rem',
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={legs.length >= 4}
              onClick={addLeg}
            >
              + Add Leg ({legs.length}/4)
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={busy || !legs.length}
              onClick={() => void handleSaveStrategy()}
            >
              Save Strategy
            </button>
          </div>

          <button
            type="button"
            className="btn btn-primary"
            disabled={busy || !legs.length}
            onClick={() => void handleAnalyze()}
          >
            {busy ? 'Computing...' : 'Analyze Payoff & Greeks →'}
          </button>
        </div>
      </div>

      <div className="card" style={{ display: 'grid', gap: '0.85rem' }}>
        <h2 style={{ margin: 0, fontSize: '1.1rem' }}>Saved strategies</h2>
        {savedStrategies.length === 0 ? (
          <p style={{ margin: 0, color: 'var(--muted)' }}>
            No saved strategies yet. Click &ldquo;Save Strategy&rdquo; above to persist one.
          </p>
        ) : (
          <div style={{ display: 'grid', gap: '0.65rem' }}>
            {savedStrategies.map((strat) => (
              <div
                key={strat.id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '1rem',
                  padding: '0.8rem',
                  borderRadius: 10,
                  border: '1px solid var(--border)',
                  background: 'var(--surface-soft)',
                  flexWrap: 'wrap',
                }}
              >
                <div>
                  <div style={{ fontWeight: 700 }}>
                    {strat.name}{' '}
                    <span className="badge badge-info" style={{ marginLeft: '0.35rem' }}>
                      {strat.symbol}
                    </span>
                  </div>
                  <div className="mono" style={{ fontSize: '0.8rem', color: 'var(--muted)' }}>
                    {strat.legs
                      .map((l) => `${l.side} ${l.lots}x ${l.strike}${l.type} @₹${l.ltp}`)
                      .join(' • ')}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => handleLoadSaved(strat)}
                  >
                    Load
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger"
                    onClick={() => void handleDeleteSaved(strat.id)}
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default function BuilderPage() {
  return (
    <AppShell>
      <Suspense fallback={<div className="card">Loading strategy builder...</div>}>
        <BuilderInner />
      </Suspense>
    </AppShell>
  );
}
