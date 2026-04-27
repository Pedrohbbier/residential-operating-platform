import { RiskSignals } from '../entities/RenewalRiskScore';
import { PaginationMeta } from './api';
import { LeaseStatus, RiskSortBy, RiskTier, SortOrder, TierFilter } from './enums';

export { RiskSignals };
export { LeaseStatus, RiskSortBy, RiskTier, SortOrder, TierFilter };

export interface RiskFlag {
  residentId: string;
  name: string;
  unitId: string;
  unitNumber: string;
  riskScore: number;
  riskTier: RiskTier;
  daysToExpiry: number | null;
  leaseStatus: LeaseStatus;
  signals: RiskSignals;
}

export interface RiskTierCounts {
  high: number;
  medium: number;
  low: number;
}

export interface RiskCalculationResult {
  propertyId: string;
  calculatedAt: string;
  totalResidents: number;
  flaggedCount: number;
  riskTiers: RiskTierCounts;
  flags: RiskFlag[];
}

export interface ScoresQuery {
  page: number;
  pageSize: number;
  tier: TierFilter;
  sortBy: RiskSortBy;
  sortOrder: SortOrder;
}

export interface ScoresPageResult {
  propertyId: string;
  calculatedAt: string;
  totalResidents: number;
  flaggedCount: number;
  riskTiers: RiskTierCounts;
  flags: RiskFlag[];
  pagination: PaginationMeta;
}

export function deriveLeaseStatus(daysToExpiry: number | null): LeaseStatus {
  if (daysToExpiry === null) return LeaseStatus.MTM;
  if (daysToExpiry < 0) return LeaseStatus.EXPIRED;
  return LeaseStatus.ACTIVE;
}
