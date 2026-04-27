/**
 * String enums shared across services, repositories, controllers, and entities.
 * Using string enums (not unions) so that:
 *   1. Comparisons are nominal: `tier === RiskTier.HIGH` instead of `tier === 'high'`.
 *   2. Values survive serialization to/from the DB and HTTP JSON unchanged.
 *   3. Refactors (rename, find-usages) work via TS tooling instead of grep.
 */

export enum RiskTier {
  HIGH = 'high',
  MEDIUM = 'medium',
  LOW = 'low',
}

/** Query-param filter; superset of RiskTier with an "all" sentinel. */
export enum TierFilter {
  ALL = 'all',
  HIGH = 'high',
  MEDIUM = 'medium',
  LOW = 'low',
}

export enum LeaseStatus {
  ACTIVE = 'active',
  EXPIRED = 'expired',
  MTM = 'mtm',
}

export enum LeaseType {
  FIXED = 'fixed',
  MONTH_TO_MONTH = 'month_to_month',
}

export enum RiskSortBy {
  SCORE = 'score',
  DAYS = 'days',
}

export enum SortOrder {
  ASC = 'asc',
  DESC = 'desc',
}

export enum WebhookStatus {
  PENDING = 'pending',
  DELIVERED = 'delivered',
  FAILED = 'failed',
  DLQ = 'dlq',
}

export enum TransactionType {
  PAYMENT = 'payment',
  CHARGE = 'charge',
}

export enum ChargeCode {
  RENT = 'rent',
}

export enum RenewalOfferStatus {
  PENDING = 'pending',
  ACCEPTED = 'accepted',
  DECLINED = 'declined',
}

export enum EntityStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
}

export enum UnitStatus {
  AVAILABLE = 'available',
  OCCUPIED = 'occupied',
  OUT_OF_SERVICE = 'out_of_service',
}

/** Type guards — exported so query-param parsing and other runtime validation can reuse them. */
export function isTierFilter(value: string): value is TierFilter {
  return Object.values(TierFilter).includes(value as TierFilter);
}

export function isRiskSortBy(value: string): value is RiskSortBy {
  return Object.values(RiskSortBy).includes(value as RiskSortBy);
}

export function isSortOrder(value: string): value is SortOrder {
  return Object.values(SortOrder).includes(value as SortOrder);
}
