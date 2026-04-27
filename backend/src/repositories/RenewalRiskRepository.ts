import { AppDataSource } from '../config/database';
import { RenewalRiskScore } from '../entities/RenewalRiskScore';
import {
  ChargeCode,
  EntityStatus,
  LeaseType,
  RenewalOfferStatus,
  RiskSortBy,
  RiskTier,
  SortOrder,
  TierFilter,
  TransactionType,
} from '../types/enums';
import { deriveLeaseStatus, RiskFlag, RiskSignals, RiskTierCounts } from '../types/risk';

export interface ResidentRiskData {
  residentId: string;
  firstName: string;
  lastName: string;
  unitNumber: string;
  unitId: string;
  leaseId: string;
  leaseEndDate: string;
  leaseType: LeaseType;
  monthlyRent: number;
  marketRent: number | null;
  hasDelinquency: boolean;
  hasRenewalOffer: boolean;
}

interface RawScoreRow {
  residentId: string;
  firstName: string;
  lastName: string;
  unitNumber: string;
  unitId: string;
  riskScore: number;
  riskTier: RiskTier;
  daysToExpiry: number | null;
  signalsJson: RiskSignals;
}

const SORT_COLUMN: Record<RiskSortBy, string> = {
  [RiskSortBy.SCORE]: 'rrs.risk_score',
  [RiskSortBy.DAYS]: 'rrs.days_to_expiry',
};

export const RenewalRiskRepository = {
  /**
   * Single JOIN query: loads residents + leases + latest pricing + delinquency + offer status.
   * LATERAL subqueries avoid N+1 across potentially thousands of residents.
   */
  async fetchResidentDataForProperty(propertyId: string, asOfDate: string): Promise<ResidentRiskData[]> {
    return AppDataSource.query<ResidentRiskData[]>(
      `
      SELECT
        r.id AS "residentId",
        r.first_name AS "firstName",
        r.last_name AS "lastName",
        u.unit_number AS "unitNumber",
        u.id AS "unitId",
        l.id AS "leaseId",
        l.lease_end_date AS "leaseEndDate",
        l.lease_type AS "leaseType",
        l.monthly_rent::float AS "monthlyRent",
        up.market_rent::float AS "marketRent",
        COALESCE(delinq.has_delinquency, false) AS "hasDelinquency",
        COALESCE(offer.has_offer, false) AS "hasRenewalOffer"
      FROM residents r
      INNER JOIN leases l
        ON l.resident_id = r.id
        AND l.property_id = $1
        AND l.status = $3
      INNER JOIN units u ON u.id = r.unit_id
      LEFT JOIN LATERAL (
        SELECT market_rent
        FROM unit_pricing
        WHERE unit_id = u.id AND effective_date <= $2::date
        ORDER BY effective_date DESC
        LIMIT 1
      ) up ON true
      LEFT JOIN LATERAL (
        SELECT true AS has_delinquency
        FROM resident_ledger rl_charge
        WHERE rl_charge.resident_id = r.id
          AND rl_charge.transaction_type = $4
          AND rl_charge.charge_code = $6
          AND rl_charge.transaction_date >= ($2::date - INTERVAL '6 months')
          AND NOT EXISTS (
            SELECT 1 FROM resident_ledger rl_pay
            WHERE rl_pay.resident_id = r.id
              AND rl_pay.transaction_type = $5
              AND rl_pay.charge_code = $6
              AND DATE_TRUNC('month', rl_pay.transaction_date) = DATE_TRUNC('month', rl_charge.transaction_date)
          )
        LIMIT 1
      ) delinq ON true
      LEFT JOIN LATERAL (
        SELECT true AS has_offer
        FROM renewal_offers ro
        WHERE ro.resident_id = r.id
          AND ro.status = ANY($7::text[])
        LIMIT 1
      ) offer ON true
      WHERE r.property_id = $1
        AND r.status = $3
      `,
      [
        propertyId,
        asOfDate,
        EntityStatus.ACTIVE,
        TransactionType.CHARGE,
        TransactionType.PAYMENT,
        ChargeCode.RENT,
        [RenewalOfferStatus.PENDING, RenewalOfferStatus.ACCEPTED],
      ]
    );
  },

  async findLatestAsOfDate(propertyId: string): Promise<string | null> {
    const rows = await AppDataSource.query<{ as_of_date: string }[]>(
      `SELECT as_of_date FROM renewal_risk_scores WHERE property_id = $1 ORDER BY calculated_at DESC LIMIT 1`,
      [propertyId]
    );
    return rows[0]?.as_of_date ?? null;
  },

  /**
   * Aggregates for the calculated batch: total residents scored + counts per tier.
   * Counts ALL flagged residents (not just the current page).
   */
  async getScoreSummary(
    propertyId: string,
    asOfDate: string
  ): Promise<{ totalResidents: number; flaggedCount: number; tierCounts: RiskTierCounts }> {
    const rows = await AppDataSource.query<{ risk_tier: string; count: string }[]>(
      `SELECT risk_tier, COUNT(*) AS count
       FROM renewal_risk_scores
       WHERE property_id = $1 AND as_of_date = $2
       GROUP BY risk_tier`,
      [propertyId, asOfDate]
    );

    const tierCounts: RiskTierCounts = { high: 0, medium: 0, low: 0 };
    let totalResidents = 0;
    for (const row of rows) {
      const n = parseInt(row.count, 10);
      totalResidents += n;
      switch (row.risk_tier) {
        case RiskTier.HIGH:
          tierCounts.high = n;
          break;
        case RiskTier.MEDIUM:
          tierCounts.medium = n;
          break;
        case RiskTier.LOW:
          tierCounts.low = n;
          break;
      }
    }
    return {
      totalResidents,
      flaggedCount: tierCounts.high + tierCounts.medium,
      tierCounts,
    };
  },

  /**
   * Paginated, filtered, sorted page of flags for the dashboard.
   * TierFilter.ALL means high+medium (low is never shown). LOW is allowed for completeness.
   */
  async getScoresPage(
    propertyId: string,
    asOfDate: string,
    opts: { tier: TierFilter; sortBy: RiskSortBy; sortOrder: SortOrder; page: number; pageSize: number }
  ): Promise<{ items: RiskFlag[]; total: number }> {
    const { tier, sortBy, sortOrder, page, pageSize } = opts;

    const tierClause =
      tier === TierFilter.ALL
        ? `AND rrs.risk_tier = ANY($3::text[])`
        : `AND rrs.risk_tier = $3`;

    const sortColumn = SORT_COLUMN[sortBy];
    const direction = sortOrder === SortOrder.ASC ? 'ASC' : 'DESC';
    const nullsClause = sortBy === RiskSortBy.DAYS
      ? (sortOrder === SortOrder.ASC ? 'NULLS FIRST' : 'NULLS LAST')
      : '';

    const params: unknown[] = [propertyId, asOfDate];
    params.push(tier === TierFilter.ALL ? [RiskTier.HIGH, RiskTier.MEDIUM] : tier);
    const limitIdx = params.length + 1;
    const offsetIdx = params.length + 2;
    params.push(pageSize, (page - 1) * pageSize);

    const items = await AppDataSource.query<RawScoreRow[]>(
      `
      SELECT
        rrs.resident_id AS "residentId",
        r.first_name AS "firstName",
        r.last_name AS "lastName",
        u.unit_number AS "unitNumber",
        u.id AS "unitId",
        rrs.risk_score::float AS "riskScore",
        rrs.risk_tier AS "riskTier",
        rrs.days_to_expiry AS "daysToExpiry",
        rrs.signals_json AS "signalsJson"
      FROM renewal_risk_scores rrs
      INNER JOIN residents r ON r.id = rrs.resident_id
      INNER JOIN units u ON u.id = r.unit_id
      WHERE rrs.property_id = $1 AND rrs.as_of_date = $2
        ${tierClause}
      ORDER BY ${sortColumn} ${direction} ${nullsClause}
      LIMIT $${limitIdx} OFFSET $${offsetIdx}
      `,
      params
    );

    const countParams: unknown[] = [propertyId, asOfDate];
    countParams.push(tier === TierFilter.ALL ? [RiskTier.HIGH, RiskTier.MEDIUM] : tier);
    const totalRow = await AppDataSource.query<{ count: string }[]>(
      `SELECT COUNT(*) AS count
       FROM renewal_risk_scores rrs
       WHERE rrs.property_id = $1 AND rrs.as_of_date = $2
       ${tierClause}`,
      countParams
    );

    const flags: RiskFlag[] = items.map((row) => ({
      residentId: row.residentId,
      name: `${row.firstName} ${row.lastName}`,
      unitId: row.unitId,
      unitNumber: row.unitNumber,
      riskScore: row.riskScore,
      riskTier: row.riskTier,
      daysToExpiry: row.daysToExpiry,
      leaseStatus: deriveLeaseStatus(row.daysToExpiry),
      signals: row.signalsJson,
    }));

    return { items: flags, total: parseInt(totalRow[0].count, 10) };
  },

  async bulkUpsert(scores: Partial<RenewalRiskScore>[]): Promise<void> {
    if (scores.length === 0) return;
    const repo = AppDataSource.getRepository(RenewalRiskScore);
    for (const score of scores) {
      await repo
        .createQueryBuilder()
        .insert()
        .into(RenewalRiskScore)
        .values({ ...score, calculatedAt: new Date() })
        .orUpdate(
          ['risk_score', 'risk_tier', 'days_to_expiry', 'payment_history_delinquent',
           'no_renewal_offer_yet', 'rent_growth_above_market', 'signals_json', 'calculated_at'],
          ['resident_id', 'as_of_date']
        )
        .execute();
    }
  },
};
