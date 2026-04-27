import { Request, Response } from 'express';
import { RenewalRiskService } from '../services/RenewalRiskService';
import { WebhookService } from '../services/WebhookService';
import { DefaultResponse, fail, ok } from '../types/api';
import {
  isRiskSortBy,
  isSortOrder,
  isTierFilter,
  RiskSortBy,
  SortOrder,
  TierFilter,
} from '../types/enums';
import { ScoresQuery } from '../types/risk';

const DEFAULT_PAGE = 1;
const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 100;

function parseScoresQuery(req: Request): ScoresQuery | { error: string } {
  const tier = (req.query.tier as string | undefined) ?? TierFilter.ALL;
  const sortBy = (req.query.sortBy as string | undefined) ?? RiskSortBy.SCORE;
  const sortOrder = (req.query.sortOrder as string | undefined) ?? SortOrder.DESC;

  if (!isTierFilter(tier)) {
    return { error: `tier must be one of: ${Object.values(TierFilter).join(', ')}` };
  }
  if (!isRiskSortBy(sortBy)) {
    return { error: `sortBy must be one of: ${Object.values(RiskSortBy).join(', ')}` };
  }
  if (!isSortOrder(sortOrder)) {
    return { error: `sortOrder must be one of: ${Object.values(SortOrder).join(', ')}` };
  }

  const page = Math.max(1, parseInt((req.query.page as string) ?? '', 10) || DEFAULT_PAGE);
  const rawPageSize = parseInt((req.query.pageSize as string) ?? '', 10) || DEFAULT_PAGE_SIZE;
  const pageSize = Math.min(MAX_PAGE_SIZE, Math.max(1, rawPageSize));

  return { tier, sortBy, sortOrder, page, pageSize };
}

function send<T>(res: Response, status: number, body: DefaultResponse<T>): void {
  res.status(status).json(body);
}

export const RenewalRiskController = {
  async calculate(req: Request, res: Response): Promise<void> {
    const { propertyId } = req.params;
    const { asOfDate } = req.body as { asOfDate?: string };

    if (!asOfDate) {
      send(res, 400, fail('asOfDate is required'));
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(asOfDate)) {
      send(res, 400, fail('asOfDate must be in YYYY-MM-DD format'));
      return;
    }

    try {
      const result = await RenewalRiskService.calculate(propertyId, asOfDate);
      send(res, 200, ok(
        result,
        `Renewal risk calculated for ${result.totalResidents} residents (${result.flaggedCount} flagged: ${result.riskTiers.high} high, ${result.riskTiers.medium} medium)`
      ));
    } catch (err: unknown) {
      if ((err as NodeJS.ErrnoException).code === 'NOT_FOUND') {
        send(res, 404, fail('Property not found'));
        return;
      }
      console.error('[calculate]', err);
      send(res, 500, fail('Internal server error'));
    }
  },

  async getScores(req: Request, res: Response): Promise<void> {
    const { propertyId } = req.params;

    const parsed = parseScoresQuery(req);
    if ('error' in parsed) {
      send(res, 400, fail(parsed.error));
      return;
    }

    try {
      const result = await RenewalRiskService.getLatestScores(propertyId, parsed);
      if (!result) {
        send(res, 200, ok(
          {
            propertyId,
            calculatedAt: new Date().toISOString(),
            totalResidents: 0,
            flaggedCount: 0,
            riskTiers: { high: 0, medium: 0, low: 0 },
            flags: [],
            pagination: { page: parsed.page, pageSize: parsed.pageSize, total: 0, totalPages: 1 },
          },
          'No risk calculation has been run for this property yet'
        ));
        return;
      }
      send(res, 200, ok(
        result,
        `Renewal risk scores retrieved (page ${result.pagination.page} of ${result.pagination.totalPages}, ${result.flags.length} of ${result.pagination.total} on this page)`
      ));
    } catch (err: unknown) {
      if ((err as NodeJS.ErrnoException).code === 'NOT_FOUND') {
        send(res, 404, fail('Property not found'));
        return;
      }
      console.error('[getScores]', err);
      send(res, 500, fail('Internal server error'));
    }
  },

  async triggerEvent(req: Request, res: Response): Promise<void> {
    const { propertyId, residentId } = req.params;
    const body = req.body as {
      riskScore?: number;
      riskTier?: string;
      daysToExpiry?: number | null;
      signals?: object;
    };

    if (body.riskScore === undefined || !body.riskTier) {
      send(res, 400, fail('riskScore and riskTier are required'));
      return;
    }

    try {
      const result = await WebhookService.triggerRenewalEvent(propertyId, residentId, {
        riskScore: body.riskScore,
        riskTier: body.riskTier,
        daysToExpiry: body.daysToExpiry ?? null,
        signals: body.signals ?? {},
      });
      send(res, 202, ok(result, 'Renewal event queued for delivery'));
    } catch (err: unknown) {
      console.error('[triggerEvent]', err);
      send(res, 500, fail('Internal server error'));
    }
  },
};
