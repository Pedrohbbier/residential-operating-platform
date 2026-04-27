import React, { useState } from 'react';
import { LeaseStatus, RiskFlag, triggerRenewalEvent } from '../api/renewalRisk';
import RiskBadge from './RiskBadge';

interface Props {
  flag: RiskFlag;
  propertyId: string;
}

export default function RiskRow({ flag, propertyId }: Props): React.ReactElement {
  const [expanded, setExpanded] = useState(false);
  const [triggering, setTriggering] = useState(false);
  const [eventStatus, setEventStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleTrigger(): Promise<void> {
    setTriggering(true);
    setError(null);
    try {
      const result = await triggerRenewalEvent(propertyId, flag.residentId, flag);
      setEventStatus(`Queued — ${result.eventId}`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to trigger event');
    } finally {
      setTriggering(false);
    }
  }

  return (
    <>
      <tr style={{ borderBottom: '1px solid #e5e7eb' }}>
        <td style={td}>{flag.name}</td>
        <td style={td}>{flag.unitNumber || flag.unitId.slice(0, 8)}</td>
        <td style={td}>
          <DaysCell flag={flag} />
        </td>
        <td style={td}>
          <RiskBadge tier={flag.riskTier} score={flag.riskScore} />
        </td>
        <td style={td}>
          <button
            onClick={() => setExpanded((e) => !e)}
            style={{ background: '#f3f4f6', color: '#374151', marginRight: '0.5rem' }}
          >
            {expanded ? 'Hide' : 'Details'}
          </button>
          {eventStatus ? (
            <span style={{ color: '#166534', fontSize: '0.75rem' }}>{eventStatus}</span>
          ) : (
            <button
              onClick={handleTrigger}
              disabled={triggering}
              style={{ background: '#2563eb', color: '#fff', opacity: triggering ? 0.6 : 1 }}
            >
              {triggering ? 'Sending…' : 'Trigger Renewal Event'}
            </button>
          )}
          {error && <span style={{ color: '#b91c1c', fontSize: '0.75rem', marginLeft: '0.5rem' }}>{error}</span>}
        </td>
      </tr>
      {expanded && (
        <tr style={{ background: '#f9fafb' }}>
          <td colSpan={5} style={{ padding: '0.75rem 1rem' }}>
            <SignalList flag={flag} />
          </td>
        </tr>
      )}
    </>
  );
}

function DaysCell({ flag }: { flag: RiskFlag }): React.ReactElement {
  if (flag.leaseStatus === LeaseStatus.MTM) {
    return <span>MTM</span>;
  }
  if (flag.leaseStatus === LeaseStatus.EXPIRED) {
    const daysAgo = Math.abs(flag.daysToExpiry ?? 0);
    return (
      <span style={{ color: '#b91c1c', fontWeight: 600 }}>
        Expired <span style={{ color: '#6b7280', fontWeight: 400, fontSize: '0.75rem' }}>({daysAgo}d ago)</span>
      </span>
    );
  }
  return <span>{flag.daysToExpiry}d</span>;
}

function SignalList({ flag }: { flag: RiskFlag }): React.ReactElement {
  const { signals, leaseStatus } = flag;
  const isExpired = leaseStatus === LeaseStatus.EXPIRED;
  const days = signals.daysToExpiryDays;

  const daysValue = leaseStatus === LeaseStatus.MTM
    ? 'Month-to-month'
    : isExpired
      ? `Lease expired ${Math.abs(days ?? 0)} days ago`
      : `${days} days`;

  const items = [
    {
      label: 'Days to lease expiry',
      value: daysValue,
      flag: leaseStatus !== LeaseStatus.ACTIVE || (days ?? 999) <= 90,
    },
    {
      label: 'Payment delinquency',
      value: signals.paymentHistoryDelinquent ? 'Yes — missed payment in last 6 months' : 'No',
      flag: signals.paymentHistoryDelinquent,
    },
    {
      label: 'No renewal offer',
      value: isExpired
        ? 'N/A — lease already expired'
        : signals.noRenewalOfferYet
          ? 'No offer sent yet'
          : 'Offer already sent',
      flag: !isExpired && signals.noRenewalOfferYet,
    },
    {
      label: 'Market rent above actual',
      value: signals.rentGrowthAboveMarket ? 'Market rent >10% above current rent' : 'Within range',
      flag: signals.rentGrowthAboveMarket,
    },
  ];

  return (
    <ul style={{ listStyle: 'none', display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
      {items.map((item) => (
        <li key={item.label} style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center' }}>
          <span style={{ fontSize: '0.875rem' }}>{item.flag ? '🔴' : '🟢'}</span>
          <span style={{ color: '#6b7280', minWidth: '12.5rem' }}>{item.label}:</span>
          <span style={{ fontWeight: item.flag ? 600 : 400 }}>{item.value}</span>
        </li>
      ))}
    </ul>
  );
}

const td: React.CSSProperties = {
  padding: '0.625rem 1rem',
  verticalAlign: 'middle',
};
