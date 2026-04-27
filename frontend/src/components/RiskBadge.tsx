import React from 'react';
import { RiskTier } from '../api/enums';

interface Props {
  tier: RiskTier;
  score: number;
}

const COLORS: Record<RiskTier, { bg: string; color: string }> = {
  [RiskTier.HIGH]: { bg: '#fee2e2', color: '#b91c1c' },
  [RiskTier.MEDIUM]: { bg: '#fef3c7', color: '#92400e' },
  [RiskTier.LOW]: { bg: '#dcfce7', color: '#166534' },
};

export default function RiskBadge({ tier, score }: Props): React.ReactElement {
  const style = COLORS[tier] ?? COLORS[RiskTier.LOW];
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '0.375rem',
        padding: '0.125rem 0.5rem',
        borderRadius: '0.75rem',
        fontSize: '0.75rem',
        fontWeight: 600,
        background: style.bg,
        color: style.color,
        whiteSpace: 'nowrap',
      }}
    >
      {score} — {tier.toUpperCase()}
    </span>
  );
}
