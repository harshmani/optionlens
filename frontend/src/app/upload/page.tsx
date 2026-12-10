'use client';

import Link from 'next/link';
import { FormEvent, useCallback, useEffect, useState } from 'react';
import { AppShell } from '@/components/AppShell';
import { ApiError, api } from '@/lib/api';
import { formatNumber } from '@/lib/format';
import { CsvRowError, OptionChainSnapshot } from '@/types/optionlens';

function currentLocalDateTime() {
  const now = new Date();
  now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
  return now.toISOString().slice(0, 16);
}

export default function UploadPage() {
  const [file, setFile] = useState<File | null>(null);
  const [spot, setSpot] = useState('24800');
  const [lotSize, setLotSize] = useState('75');
  const [ratePercent, setRatePercent] = useState('6.5');
  const [snapshotTime, setSnapshotTime] = useState(currentLocalDateTime);

  const [uploading, setUploading] = useState(false);
  const [loadingChains, setLoadingChains] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [rowErrors, setRowErrors] = useState<CsvRowError[]>([]);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [chains, setChains] = useState<OptionChainSnapshot[]>([]);
  const [selectedChain, setSelectedChain] = useState<OptionChainSnapshot | null>(null);

  const loadChains = useCallback(async () => {
    setLoadingChains(true);
    try {
      const list = await api.listChains();
      setChains(list);
      setSelectedChain((prev) => {
        if (prev) {
          return list.find((c) => c.id === prev.id) ?? list[0] ?? null;
        }
        return list[0] ?? null;
      });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load option chains.');
    } finally {
      setLoadingChains(false);
    }
  }, []);

  useEffect(() => {
    void loadChains();
  }, [loadChains]);

  const handleUpload = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setRowErrors([]);
    setSuccessMsg(null);

    if (!file) {
      setError('Please select a CSV file to upload.');
      return;
    }

    const formData = new FormData();
    formData.append('file', file);
    formData.append('spot', spot);
    formData.append('lotSize', lotSize);
    formData.append('ratePercent', ratePercent);
    formData.append('snapshotTime', snapshotTime);

    setUploading(true);
    try {
      const created = await api.uploadChain(formData);
      setSuccessMsg(
        `Uploaded ${created.symbol} (${created.expiry}) with ${created.contracts.length} contracts.`,
      );
      setFile(null);
      await loadChains();
      setSelectedChain(created);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
        if (err.rowErrors) setRowErrors(err.rowErrors);
      } else {
        setError('Upload failed.');
      }
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await api.deleteChain(id);
      await loadChains();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not delete chain.');
    }
  };

  return (
    <AppShell>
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
            <h1 style={{ margin: 0, fontSize: '1.5rem' }}>Option chain snapshots</h1>
            <p style={{ margin: '0.25rem 0 0', color: 'var(--muted)', fontSize: '0.92rem' }}>
              Import one expiry at a time. CSV columns: <code className="mono">symbol,expiry,strike,type,ltp,bid,ask,oi</code>.
              Time to expiry uses calendar days to 15:30 IST.
            </p>
          </div>
          {selectedChain && (
            <Link href={`/builder?chainId=${selectedChain.id}`} className="btn btn-primary">
              Build Strategy on {selectedChain.symbol} →
            </Link>
          )}
        </div>

        <div className="grid-2" style={{ alignItems: 'start' }}>
          <form className="card" onSubmit={handleUpload} style={{ display: 'grid', gap: '0.95rem' }}>
            <h2 style={{ margin: 0, fontSize: '1.1rem' }}>Upload a snapshot</h2>

            <div className="alert" style={{ display: 'grid', gap: '0.55rem' }}>
              <strong>Prepare your file in Excel</strong>
              <span>
                Download the CSV template, open it in Excel, and add one option per row. Keep the
                header row unchanged and use CE or PE for the option type. Save the edited file as
                CSV UTF-8 (comma-delimited) before uploading; .xlsx files are not supported.
              </span>
              <a
                className="btn btn-secondary"
                href="/templates/option-chain-template.csv"
                download="option-chain-template.csv"
                style={{ justifySelf: 'start' }}
              >
                Download CSV template
              </a>
              <small style={{ color: 'var(--muted)' }}>
                Each file must contain one symbol and one expiry. Expiry format: YYYY-MM-DD.
              </small>
            </div>

            {error && <div className="alert alert-error">{error}</div>}
            {successMsg && <div className="alert alert-success">{successMsg}</div>}

            {rowErrors.length > 0 && (
              <div className="alert alert-error">
                <strong>Row validation failures:</strong>
                <ul style={{ margin: '0.5rem 0 0', paddingLeft: '1.25rem' }}>
                  {rowErrors.map((r) => (
                    <li key={`${r.row}-${r.strike}-${r.type}`}>
                      <strong>Row {r.row}</strong> ({r.symbol || '?'} {r.strike} {r.type}):{' '}
                      {r.errors.join('; ')}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div>
              <label className="label" htmlFor="csvFile">
                Option Chain CSV
              </label>
              <input
                id="csvFile"
                className="input"
                type="file"
                accept=".csv,text/csv"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              />
            </div>

            <div className="grid-2">
              <div>
                <label className="label" htmlFor="spot">
                  Spot Price
                </label>
                <input
                  id="spot"
                  className="input mono"
                  type="number"
                  step="0.01"
                  required
                  value={spot}
                  onChange={(e) => setSpot(e.target.value)}
                />
              </div>

              <div>
                <label className="label" htmlFor="lotSize">
                  Lot Size
                </label>
                <input
                  id="lotSize"
                  className="input mono"
                  type="number"
                  step="1"
                  min="1"
                  required
                  value={lotSize}
                  onChange={(e) => setLotSize(e.target.value)}
                />
              </div>
            </div>

            <div className="grid-2">
              <div>
                <label className="label" htmlFor="snapshotTime">
                  Snapshot Time (IST)
                </label>
                <input
                  id="snapshotTime"
                  className="input mono"
                  type="datetime-local"
                  required
                  value={snapshotTime}
                  onChange={(e) => setSnapshotTime(e.target.value)}
                />
              </div>

              <div>
                <label className="label" htmlFor="ratePercent">
                  Risk-free Rate (% p.a.)
                </label>
                <input
                  id="ratePercent"
                  className="input mono"
                  type="number"
                  step="0.01"
                  value={ratePercent}
                  onChange={(e) => setRatePercent(e.target.value)}
                />
              </div>
            </div>

            <button type="submit" className="btn btn-primary" disabled={uploading}>
              {uploading ? 'Validating & Solving IVs...' : 'Upload & Solve IVs'}
            </button>
          </form>

          <div className="card" style={{ display: 'grid', gap: '0.85rem' }}>
            <h2 style={{ margin: 0, fontSize: '1.1rem' }}>Saved snapshots</h2>
            {loadingChains ? (
              <p style={{ color: 'var(--muted)', margin: 0 }}>Loading snapshots...</p>
            ) : chains.length === 0 ? (
              <p style={{ color: 'var(--muted)', margin: 0 }}>
                No snapshots uploaded yet. Upload <code>sample_option_chain.csv</code> on the left.
              </p>
            ) : (
              <div style={{ display: 'grid', gap: '0.6rem' }}>
                {chains.map((chain) => {
                  const active = selectedChain?.id === chain.id;
                  return (
                    <div
                      key={chain.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '0.75rem',
                        padding: '0.75rem',
                        borderRadius: 10,
                        border: active ? '1px solid var(--primary)' : '1px solid var(--border)',
                        background: active ? '#eef5ef' : 'var(--surface-soft)',
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedChain(chain)}
                        style={{
                          all: 'unset',
                          cursor: 'pointer',
                          flex: 1,
                        }}
                      >
                        <div style={{ fontWeight: 700 }}>
                          {chain.symbol} • Expiry {chain.expiry}
                        </div>
                        <div className="mono" style={{ fontSize: '0.8rem', color: 'var(--muted)' }}>
                          Spot {chain.spot} | Lot {chain.lotSize} | Snapshot {chain.snapshotTime}{' '}
                          IST | {chain.contracts.length} contracts
                        </div>
                      </button>
                      <button
                        type="button"
                        className="btn btn-danger"
                        style={{ padding: '0.35rem 0.65rem', fontSize: '0.8rem' }}
                        onClick={() => void handleDelete(chain.id)}
                      >
                        Delete
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {selectedChain && (
          <div className="card">
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '0.85rem',
                flexWrap: 'wrap',
                gap: '0.5rem',
              }}
            >
              <h2 style={{ margin: 0, fontSize: '1.1rem' }}>
                Contracts in {selectedChain.symbol} ({selectedChain.expiry})
              </h2>
              <span className="mono" style={{ fontSize: '0.84rem', color: 'var(--muted)' }}>
                Rate: {selectedChain.riskFreeRatePercent}% | Spot: {selectedChain.spot}
              </span>
            </div>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Strike</th>
                    <th>Type</th>
                    <th>LTP</th>
                    <th>Bid</th>
                    <th>Ask</th>
                    <th>OI</th>
                    <th>Solved IV (from LTP)</th>
                  </tr>
                </thead>
                <tbody className="mono">
                  {selectedChain.contracts.map((c) => (
                    <tr key={`${c.strike}-${c.type}`}>
                      <td>{c.strike}</td>
                      <td>
                        <span className={`badge ${c.type === 'CE' ? 'badge-info' : 'badge-warn'}`}>
                          {c.type}
                        </span>
                      </td>
                      <td>₹{formatNumber(c.ltp)}</td>
                      <td>₹{formatNumber(c.bid)}</td>
                      <td>₹{formatNumber(c.ask)}</td>
                      <td>{c.oi.toLocaleString('en-IN')}</td>
                      <td>
                        {c.ivStatus === 'OK' && c.iv !== null ? (
                          `${formatNumber(c.iv, 2)}%`
                        ) : (
                          <span
                            className="badge badge-warn"
                            title={c.ivReason ?? 'IV unavailable'}
                          >
                            Unavailable ({c.ivReason})
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
