import React from 'react';
import { PaginationMeta, RiskFlag, RiskSortBy, SortOrder, TierFilter } from '../api/renewalRisk';
import RiskRow from './RiskRow';

interface Props {
  flags: RiskFlag[];
  pagination: PaginationMeta;
  propertyId: string;
  tier: TierFilter;
  sortBy: RiskSortBy;
  sortOrder: SortOrder;
  loading: boolean;
  onTierChange: (tier: TierFilter) => void;
  onSortChange: (sortBy: RiskSortBy, sortOrder: SortOrder) => void;
  onPageChange: (page: number) => void;
}

const TIER_OPTIONS: { value: TierFilter; label: string }[] = [
  { value: TierFilter.ALL, label: 'All' },
  { value: TierFilter.HIGH, label: 'High' },
  { value: TierFilter.MEDIUM, label: 'Medium' },
];

export default function RiskTable({
  flags,
  pagination,
  propertyId,
  tier,
  sortBy,
  sortOrder,
  loading,
  onTierChange,
  onSortChange,
  onPageChange,
}: Props): React.ReactElement {
  function handleSortClick(column: RiskSortBy): void {
    if (sortBy === column) {
      onSortChange(column, sortOrder === SortOrder.DESC ? SortOrder.ASC : SortOrder.DESC);
    } else {
      onSortChange(column, SortOrder.DESC);
    }
  }

  return (
    <div>
      <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '0.75rem', alignItems: 'center', flexWrap: 'wrap' }}>
        <span style={{ color: '#6b7280', fontSize: '0.8125rem' }}>Filter:</span>
        {TIER_OPTIONS.map((opt) => (
          <button
            key={opt.value}
            onClick={() => onTierChange(opt.value)}
            disabled={loading}
            style={{
              background: tier === opt.value ? '#2563eb' : '#e5e7eb',
              color: tier === opt.value ? '#fff' : '#374151',
              opacity: loading ? 0.6 : 1,
            }}
          >
            {opt.label}
          </button>
        ))}
        <span style={{ color: '#6b7280', fontSize: '0.8125rem', marginLeft: '1rem' }}>Sort:</span>
        <SortButton label="Risk Score" active={sortBy === RiskSortBy.SCORE} order={sortOrder} onClick={() => handleSortClick(RiskSortBy.SCORE)} disabled={loading} />
        <SortButton label="Days to Expiry" active={sortBy === RiskSortBy.DAYS} order={sortOrder} onClick={() => handleSortClick(RiskSortBy.DAYS)} disabled={loading} />
      </div>

      {loading ? (
        <p style={{ color: '#6b7280', padding: '2rem', textAlign: 'center' }}>Loading…</p>
      ) : flags.length === 0 ? (
        <p style={{ color: '#6b7280', padding: '2rem', textAlign: 'center' }}>No residents match this filter.</p>
      ) : (
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', background: '#fff', borderRadius: '0.5rem', overflow: 'hidden', boxShadow: '0 1px 3px rgba(0,0,0,0.08)' }}>
            <thead>
              <tr style={{ background: '#f9fafb', textAlign: 'left' }}>
                {['Resident', 'Unit', 'Days to Expiry', 'Risk Score / Tier', 'Actions'].map((h) => (
                  <th key={h} style={{ padding: '0.625rem 1rem', fontWeight: 600, color: '#374151', fontSize: '0.8125rem', borderBottom: '1px solid #e5e7eb' }}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {flags.map((flag) => (
                <RiskRow key={flag.residentId} flag={flag} propertyId={propertyId} />
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Pagination pagination={pagination} loading={loading} onPageChange={onPageChange} />
    </div>
  );
}

function SortButton({ label, active, order, onClick, disabled }: { label: string; active: boolean; order: SortOrder; onClick: () => void; disabled: boolean }): React.ReactElement {
  const arrow = active ? (order === SortOrder.DESC ? ' ↓' : ' ↑') : '';
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      style={{ background: active ? '#2563eb' : '#e5e7eb', color: active ? '#fff' : '#374151', opacity: disabled ? 0.6 : 1 }}
    >
      {label}{arrow}
    </button>
  );
}

function Pagination({ pagination, loading, onPageChange }: { pagination: PaginationMeta; loading: boolean; onPageChange: (p: number) => void }): React.ReactElement | null {
  if (pagination.total === 0) return null;
  const { page, totalPages, total, pageSize } = pagination;
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);

  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '1rem', padding: '0.5rem 0.25rem', flexWrap: 'wrap', gap: '0.5rem' }}>
      <span style={{ color: '#6b7280', fontSize: '0.8125rem' }}>
        Showing {from}–{to} of {total}
      </span>
      <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
        <button
          onClick={() => onPageChange(page - 1)}
          disabled={loading || page <= 1}
          style={{ background: '#e5e7eb', color: '#374151', opacity: page <= 1 || loading ? 0.5 : 1 }}
        >
          Previous
        </button>
        <span style={{ color: '#374151', fontSize: '0.8125rem' }}>
          Page {page} of {totalPages}
        </span>
        <button
          onClick={() => onPageChange(page + 1)}
          disabled={loading || page >= totalPages}
          style={{ background: '#e5e7eb', color: '#374151', opacity: page >= totalPages || loading ? 0.5 : 1 }}
        >
          Next
        </button>
      </div>
    </div>
  );
}
