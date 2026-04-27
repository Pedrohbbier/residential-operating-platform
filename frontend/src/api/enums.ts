/**
 * Mirror of backend enums (backend/src/types/enums.ts).
 * Kept in sync manually because we don't share a package between FE/BE.
 * String values match the wire format exactly.
 */

export enum RiskTier {
  HIGH = 'high',
  MEDIUM = 'medium',
  LOW = 'low',
}

export enum TierFilter {
  ALL = 'all',
  HIGH = 'high',
  MEDIUM = 'medium',
}

export enum LeaseStatus {
  ACTIVE = 'active',
  EXPIRED = 'expired',
  MTM = 'mtm',
}

export enum RiskSortBy {
  SCORE = 'score',
  DAYS = 'days',
}

export enum SortOrder {
  ASC = 'asc',
  DESC = 'desc',
}

export enum EntityStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
}
