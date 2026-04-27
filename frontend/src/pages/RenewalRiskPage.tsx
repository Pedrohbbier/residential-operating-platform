import React, { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  getRiskScores,
  calculateRisk,
  ScoresPageResult,
  TierFilter,
  RiskSortBy,
  SortOrder,
} from '../api/renewalRisk';
import RiskTable from '../components/RiskTable';

const DEFAULT_PAGE_SIZE = 10;

export default function RenewalRiskPage(): React.ReactElement {
  const { propertyId } = useParams<{ propertyId: string }>();

  const [data, setData] = useState<ScoresPageResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [calculating, setCalculating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [tier, setTier] = useState<TierFilter>(TierFilter.ALL);
  const [sortBy, setSortBy] = useState<RiskSortBy>(RiskSortBy.SCORE);
  const [sortOrder, setSortOrder] = useState<SortOrder>(SortOrder.DESC);
  const [page, setPage] = useState(1);

  const load = useCallback(async (): Promise<void> => {
    if (!propertyId) return;
    setLoading(true);
    setError(null);
    try {
      const result = await getRiskScores(propertyId, {
        page,
        pageSize: DEFAULT_PAGE_SIZE,
        tier,
        sortBy,
        sortOrder,
      });
      setData(result);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load risk data');
    } finally {
      setLoading(false);
    }
  }, [propertyId, page, tier, sortBy, sortOrder]);

  useEffect(() => {
    void load();
  }, [load]);

  async function runCalculation(): Promise<void> {
    if (!propertyId) return;
    setCalculating(true);
    setError(null);
    try {
      const today = new Date().toISOString().split('T')[0];
      await calculateRisk(propertyId, today);
      setPage(1);
      await load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Calculation failed');
    } finally {
      setCalculating(false);
    }
  }

  function handleTierChange(next: TierFilter): void {
    setTier(next);
    setPage(1);
  }

  function handleSortChange(nextBy: RiskSortBy, nextOrder: SortOrder): void {
    setSortBy(nextBy);
    setSortOrder(nextOrder);
    setPage(1);
  }

  const noData = !loading && data && data.totalResidents === 0;

  return (
    <div style={{ width: '100%', maxWidth: '68.75rem', margin: '0 auto', padding: '1.5rem 1rem' }}>
      <header style={{ marginBottom: '1.5rem' }}>
        <h1 style={{ fontSize: '1.25rem', fontWeight: 700, marginBottom: '0.25rem' }}>Renewal Risk Dashboard</h1>
        <p style={{ color: '#6b7280', fontSize: '0.8125rem', wordBreak: 'break-all' }}>Property: {propertyId}</p>
      </header>

      {error && <ErrorBanner message={error} onRetry={() => void load()} />}

      {data && !noData && (
        <SummaryBar data={data} onRecalculate={runCalculation} calculating={calculating} />
      )}

      {loading && !data ? (
        <LoadingState />
      ) : noData ? (
        <EmptyState onCalculate={runCalculation} calculating={calculating} />
      ) : data ? (
        <RiskTable
          flags={data.flags}
          pagination={data.pagination}
          propertyId={propertyId!}
          tier={tier}
          sortBy={sortBy}
          sortOrder={sortOrder}
          loading={loading}
          onTierChange={handleTierChange}
          onSortChange={handleSortChange}
          onPageChange={setPage}
        />
      ) : null}
    </div>
  );
}

function SummaryBar({ data, onRecalculate, calculating }: { data: ScoresPageResult; onRecalculate: () => void; calculating: boolean }): React.ReactElement {
  return (
    <div style={{ display: 'flex', gap: '1rem', marginBottom: '1.25rem', alignItems: 'center', flexWrap: 'wrap' }}>
      <StatCard label="Total Residents" value={data.totalResidents} />
      <StatCard label="Flagged" value={data.flaggedCount} />
      <StatCard label="High Risk" value={data.riskTiers.high} color="#b91c1c" />
      <StatCard label="Medium Risk" value={data.riskTiers.medium} color="#92400e" />
      <div style={{ marginLeft: 'auto' }}>
        <button
          onClick={onRecalculate}
          disabled={calculating}
          style={{ background: '#2563eb', color: '#fff', opacity: calculating ? 0.6 : 1 }}
        >
          {calculating ? 'Calculating…' : 'Re-run Calculation'}
        </button>
      </div>
    </div>
  );
}

function StatCard({ label, value, color }: { label: string; value: number; color?: string }): React.ReactElement {
  return (
    <div style={{ background: '#fff', borderRadius: '0.5rem', padding: '0.75rem 1.25rem', boxShadow: '0 1px 3px rgba(0,0,0,0.08)', minWidth: '6.25rem', flex: '1 1 6.25rem', textAlign: 'center' }}>
      <div style={{ fontSize: '1.375rem', fontWeight: 700, color: color ?? '#111' }}>{value}</div>
      <div style={{ fontSize: '0.75rem', color: '#6b7280' }}>{label}</div>
    </div>
  );
}

function EmptyState({ onCalculate, calculating }: { onCalculate: () => void; calculating: boolean }): React.ReactElement {
  return (
    <div style={{ textAlign: 'center', padding: '3.75rem 0' }}>
      <p style={{ color: '#6b7280', marginBottom: '1rem' }}>No risk data yet. Run the calculation to identify at-risk residents.</p>
      <button
        onClick={onCalculate}
        disabled={calculating}
        style={{ background: '#2563eb', color: '#fff', padding: '0.625rem 1.5rem', fontSize: '0.875rem', opacity: calculating ? 0.6 : 1 }}
      >
        {calculating ? 'Calculating…' : 'Run Risk Calculation'}
      </button>
    </div>
  );
}

function LoadingState(): React.ReactElement {
  return <p style={{ color: '#6b7280', textAlign: 'center', padding: '2.5rem' }}>Loading…</p>;
}

function ErrorBanner({ message, onRetry }: { message: string; onRetry: () => void }): React.ReactElement {
  return (
    <div style={{ background: '#fee2e2', border: '1px solid #fca5a5', borderRadius: '0.375rem', padding: '0.75rem 1rem', marginBottom: '1rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
      <span style={{ color: '#b91c1c' }}>{message}</span>
      <button onClick={onRetry} style={{ background: '#b91c1c', color: '#fff' }}>Retry</button>
    </div>
  );
}
