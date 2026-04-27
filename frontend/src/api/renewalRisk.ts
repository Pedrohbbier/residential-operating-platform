import { LeaseStatus, RiskSortBy, RiskTier, SortOrder, TierFilter } from './enums';

const BASE = '/api/v1';

export { LeaseStatus, RiskSortBy, RiskTier, SortOrder, TierFilter };

export interface DefaultResponse<T> {
  success: boolean;
  message: string;
  data: T | null;
}

export interface PaginationMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface RiskSignals {
  daysToExpiryDays: number | null;
  paymentHistoryDelinquent: boolean;
  noRenewalOfferYet: boolean;
  rentGrowthAboveMarket: boolean;
}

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

export interface ScoresPageResult {
  propertyId: string;
  calculatedAt: string;
  totalResidents: number;
  flaggedCount: number;
  riskTiers: RiskTierCounts;
  flags: RiskFlag[];
  pagination: PaginationMeta;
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
  page?: number;
  pageSize?: number;
  tier?: TierFilter;
  sortBy?: RiskSortBy;
  sortOrder?: SortOrder;
}

async function unwrap<T>(res: Response): Promise<T> {
  const body = (await res.json().catch(() => null)) as DefaultResponse<T> | null;
  if (!res.ok || !body || !body.success || body.data === null) {
    throw new Error(body?.message ?? `HTTP ${res.status}`);
  }
  return body.data;
}

export async function getRiskScores(propertyId: string, query: ScoresQuery = {}): Promise<ScoresPageResult> {
  const params = new URLSearchParams();
  if (query.page) params.set('page', String(query.page));
  if (query.pageSize) params.set('pageSize', String(query.pageSize));
  if (query.tier) params.set('tier', query.tier);
  if (query.sortBy) params.set('sortBy', query.sortBy);
  if (query.sortOrder) params.set('sortOrder', query.sortOrder);

  const qs = params.toString();
  const url = `${BASE}/properties/${propertyId}/renewal-risk${qs ? `?${qs}` : ''}`;
  const res = await fetch(url);
  return unwrap<ScoresPageResult>(res);
}

export async function calculateRisk(propertyId: string, asOfDate: string): Promise<RiskCalculationResult> {
  const res = await fetch(`${BASE}/properties/${propertyId}/renewal-risk/calculate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ asOfDate }),
  });
  return unwrap<RiskCalculationResult>(res);
}

export async function triggerRenewalEvent(
  propertyId: string,
  residentId: string,
  flag: Pick<RiskFlag, 'riskScore' | 'riskTier' | 'daysToExpiry' | 'signals'>
): Promise<{ eventId: string; status: string }> {
  const res = await fetch(`${BASE}/properties/${propertyId}/renewal-risk/${residentId}/trigger`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      riskScore: flag.riskScore,
      riskTier: flag.riskTier,
      daysToExpiry: flag.daysToExpiry,
      signals: flag.signals,
    }),
  });
  return unwrap<{ eventId: string; status: string }>(res);
}
