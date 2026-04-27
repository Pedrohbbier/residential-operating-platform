import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { listProperties, PropertySummary } from '../api/properties';
import { EntityStatus } from '../api/enums';

export default function HomePage(): React.ReactElement {
  const [properties, setProperties] = useState<PropertySummary[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void load();
  }, []);

  async function load(): Promise<void> {
    setLoading(true);
    setError(null);
    try {
      const result = await listProperties();
      setProperties(result);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load properties');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div style={{ width: '100%', maxWidth: '68.75rem', margin: '0 auto', padding: '1.5rem 1rem' }}>
      <header style={{ marginBottom: '1.5rem' }}>
        <h1 style={{ fontSize: '1.375rem', fontWeight: 700, marginBottom: '0.25rem' }}>ROP — Renewal Risk</h1>
        <p style={{ color: '#6b7280', fontSize: '0.8125rem' }}>Select a property to view its renewal risk dashboard.</p>
      </header>

      {loading && <p style={{ color: '#6b7280', textAlign: 'center', padding: '2.5rem' }}>Loading…</p>}

      {error && (
        <div style={{ background: '#fee2e2', border: '1px solid #fca5a5', borderRadius: '0.375rem', padding: '0.75rem 1rem', marginBottom: '1rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
          <span style={{ color: '#b91c1c' }}>{error}</span>
          <button onClick={() => void load()} style={{ background: '#b91c1c', color: '#fff' }}>Retry</button>
        </div>
      )}

      {!loading && !error && properties && properties.length === 0 && (
        <div style={{ textAlign: 'center', padding: '3.75rem 0', color: '#6b7280' }}>
          <p style={{ marginBottom: '0.5rem' }}>No properties found.</p>
          <p style={{ fontSize: '0.75rem' }}>Run the seed script: <code>docker compose -f docker-compose.dev.yml exec backend npm run seed</code></p>
        </div>
      )}

      {!loading && !error && properties && properties.length > 0 && (
        <ul style={{ listStyle: 'none', display: 'grid', gap: '0.75rem', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 20rem), 1fr))' }}>
          {properties.map((p) => (
            <li key={p.id}>
              <Link
                to={`/properties/${p.id}/renewal-risk`}
                style={{
                  display: 'block',
                  background: '#fff',
                  borderRadius: '0.5rem',
                  padding: '1rem 1.25rem',
                  boxShadow: '0 1px 3px rgba(0,0,0,0.08)',
                  border: '1px solid transparent',
                  transition: 'border-color 0.15s',
                }}
                onMouseEnter={(e) => (e.currentTarget.style.borderColor = '#2563eb')}
                onMouseLeave={(e) => (e.currentTarget.style.borderColor = 'transparent')}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.5rem', marginBottom: '0.375rem' }}>
                  <span style={{ fontWeight: 600, fontSize: '0.9375rem', color: '#111' }}>{p.name}</span>
                  <StatusPill status={p.status} />
                </div>
                <div style={{ color: '#6b7280', fontSize: '0.8125rem', marginBottom: '0.25rem' }}>
                  {[p.address, p.city, p.state, p.zipCode].filter(Boolean).join(', ') || 'No address on file'}
                </div>
                <div style={{ color: '#2563eb', fontSize: '0.8125rem', fontWeight: 500 }}>
                  View renewal risk →
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function StatusPill({ status }: { status: EntityStatus }): React.ReactElement {
  const isActive = status === EntityStatus.ACTIVE;
  return (
    <span
      style={{
        fontSize: '0.6875rem',
        padding: '0.125rem 0.5rem',
        borderRadius: '0.75rem',
        background: isActive ? '#dcfce7' : '#e5e7eb',
        color: isActive ? '#166534' : '#374151',
        fontWeight: 600,
        textTransform: 'uppercase',
        whiteSpace: 'nowrap',
      }}
    >
      {status}
    </span>
  );
}
