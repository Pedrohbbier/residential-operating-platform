import { AppDataSource } from '../config/database';
import { Property } from '../entities/Property';
import { RenewalRiskScore } from '../entities/RenewalRiskScore';
import { RenewalRiskRepository, ResidentRiskData } from '../repositories/RenewalRiskRepository';
import { LeaseStatus, LeaseType, RiskTier } from '../types/enums';
import {
  deriveLeaseStatus,
  RiskCalculationResult,
  RiskFlag,
  RiskSignals,
  ScoresPageResult,
  ScoresQuery,
} from '../types/risk';

// Returns urgency points contributed directly by the days-to-expiry signal (0–75 scale).
// MTM is treated as medium urgency (resident can leave at any month boundary but hasn't yet).
// Expired leases still flagged as active are maximum urgency.
function daysToUrgencyScore(days: number | null, leaseType: LeaseType): number {
  if (leaseType === LeaseType.MONTH_TO_MONTH) return 45;
  if (days === null || days <= 0) return 75; // expired but still active
  if (days <= 30) return 75;
  if (days <= 45) return 65;
  if (days <= 180) return 20;
  return 0;
}

function scoreResident(data: ResidentRiskData, asOfDate: string): {
  score: number;
  tier: RiskTier;
  signals: RiskSignals;
  leaseStatus: LeaseStatus;
} {
  const leaseEnd = new Date(data.leaseEndDate);
  const asOf = new Date(asOfDate);
  const daysToExpiry = data.leaseType === LeaseType.MONTH_TO_MONTH
    ? null
    : Math.floor((leaseEnd.getTime() - asOf.getTime()) / (1000 * 60 * 60 * 24));

  const leaseStatus = deriveLeaseStatus(daysToExpiry);

  const daysComponent = daysToUrgencyScore(daysToExpiry, data.leaseType);
  const delinqComponent = data.hasDelinquency ? 25 : 0;
  // If lease already expired, the renewal-offer window has passed — don't double-count
  // it as additional risk (urgency is already maxed). Keeps active-but-expiring leases
  // ranked above already-expired ones, since the actionable risk is greater there.
  const noOfferComponent = !data.hasRenewalOffer && leaseStatus !== LeaseStatus.EXPIRED ? 20 : 0;

  const rentGrowthAboveMarket = data.marketRent !== null
    ? data.marketRent > data.monthlyRent * 1.15
    : false;
  const marketComponent = rentGrowthAboveMarket ? 15 : 0;

  const score = Math.min(100, Math.round(daysComponent + delinqComponent + noOfferComponent + marketComponent));

  const tier: RiskTier = score >= 70 ? RiskTier.HIGH : score >= 40 ? RiskTier.MEDIUM : RiskTier.LOW;

  const signals: RiskSignals = {
    daysToExpiryDays: daysToExpiry,
    paymentHistoryDelinquent: data.hasDelinquency,
    noRenewalOfferYet: !data.hasRenewalOffer,
    rentGrowthAboveMarket,
  };

  return { score, tier, signals, leaseStatus };
}

async function ensureProperty(propertyId: string): Promise<void> {
  const property = await AppDataSource.getRepository(Property).findOneBy({ id: propertyId });
  if (!property) {
    const err = new Error('Property not found');
    (err as NodeJS.ErrnoException).code = 'NOT_FOUND';
    throw err;
  }
}

export const RenewalRiskService = {
  async calculate(propertyId: string, asOfDate: string): Promise<RiskCalculationResult> {
    await ensureProperty(propertyId);

    const residents = await RenewalRiskRepository.fetchResidentDataForProperty(propertyId, asOfDate);

    const scoredRecords: Partial<RenewalRiskScore>[] = [];
    const flags: RiskFlag[] = [];

    for (const resident of residents) {
      const { score, tier, signals, leaseStatus } = scoreResident(resident, asOfDate);

      scoredRecords.push({
        propertyId,
        residentId: resident.residentId,
        leaseId: resident.leaseId,
        riskScore: score,
        riskTier: tier,
        daysToExpiry: signals.daysToExpiryDays ?? undefined,
        paymentHistoryDelinquent: signals.paymentHistoryDelinquent,
        noRenewalOfferYet: signals.noRenewalOfferYet,
        rentGrowthAboveMarket: signals.rentGrowthAboveMarket,
        signalsJson: signals,
        asOfDate,
      });

      if (tier !== RiskTier.LOW) {
        flags.push({
          residentId: resident.residentId,
          name: `${resident.firstName} ${resident.lastName}`,
          unitId: resident.unitId,
          unitNumber: resident.unitNumber,
          riskScore: score,
          riskTier: tier,
          daysToExpiry: signals.daysToExpiryDays,
          leaseStatus,
          signals,
        });
      }
    }

    await RenewalRiskRepository.bulkUpsert(scoredRecords);

    flags.sort((a, b) => b.riskScore - a.riskScore);

    return {
      propertyId,
      calculatedAt: new Date().toISOString(),
      totalResidents: residents.length,
      flaggedCount: flags.length,
      riskTiers: {
        high: flags.filter((f) => f.riskTier === RiskTier.HIGH).length,
        medium: flags.filter((f) => f.riskTier === RiskTier.MEDIUM).length,
        low: 0,
      },
      flags,
    };
  },

  async getLatestScores(propertyId: string, query: ScoresQuery): Promise<ScoresPageResult | null> {
    await ensureProperty(propertyId);

    const asOfDate = await RenewalRiskRepository.findLatestAsOfDate(propertyId);
    if (!asOfDate) return null;

    const summary = await RenewalRiskRepository.getScoreSummary(propertyId, asOfDate);
    const { items, total } = await RenewalRiskRepository.getScoresPage(propertyId, asOfDate, query);

    const totalPages = Math.max(1, Math.ceil(total / query.pageSize));

    return {
      propertyId,
      calculatedAt: new Date().toISOString(),
      totalResidents: summary.totalResidents,
      flaggedCount: summary.flaggedCount,
      riskTiers: summary.tierCounts,
      flags: items,
      pagination: {
        page: query.page,
        pageSize: query.pageSize,
        total,
        totalPages,
      },
    };
  },
};
