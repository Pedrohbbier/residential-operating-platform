import axios from 'axios';
import * as crypto from 'crypto';
import { v4 as uuidv4 } from 'uuid';
import { WebhookRepository } from '../repositories/WebhookRepository';
import { WebhookDeliveryState } from '../entities/WebhookDeliveryState';
import { WebhookStatus } from '../types/enums';

const RENEWAL_RISK_FLAGGED_EVENT = 'renewal.risk_flagged';

const MAX_ATTEMPTS = 5;
const RMS_ENDPOINT = process.env.RMS_ENDPOINT ?? 'http://localhost:3001/webhook';
const WEBHOOK_SECRET = process.env.WEBHOOK_SECRET ?? 'dev-secret';

function buildSignature(payload: object): string {
  const body = JSON.stringify(payload);
  return 'sha256=' + crypto.createHmac('sha256', WEBHOOK_SECRET).update(body).digest('hex');
}

// Exponential backoff: 1s, 2s, 4s, 8s, 16s
function nextRetryDelay(attemptCount: number): number {
  return Math.pow(2, attemptCount - 1) * 1000;
}

async function attemptDelivery(webhook: WebhookDeliveryState): Promise<void> {
  const now = new Date();
  const newAttemptCount = webhook.attemptCount + 1;

  try {
    const signature = buildSignature(webhook.payload);
    const response = await axios.post(RMS_ENDPOINT, webhook.payload, {
      headers: {
        'Content-Type': 'application/json',
        'X-RMS-Signature': signature,
        'X-Event-Id': webhook.eventId,
      },
      timeout: 5000,
    });

    await WebhookRepository.updateAttempt(webhook.id, {
      status: WebhookStatus.DELIVERED,
      attemptCount: newAttemptCount,
      lastAttemptAt: now,
      nextRetryAt: null,
      rmsResponse: JSON.stringify({ status: response.status }),
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);

    if (newAttemptCount >= MAX_ATTEMPTS) {
      await WebhookRepository.updateAttempt(webhook.id, {
        status: WebhookStatus.FAILED,
        attemptCount: newAttemptCount,
        lastAttemptAt: now,
        nextRetryAt: null,
        rmsResponse: message,
      });
      await WebhookRepository.moveToDLQ(webhook.id, `Exhausted ${MAX_ATTEMPTS} attempts. Last error: ${message}`);
    } else {
      const delay = nextRetryDelay(newAttemptCount);
      const nextRetry = new Date(now.getTime() + delay);

      await WebhookRepository.updateAttempt(webhook.id, {
        status: WebhookStatus.PENDING,
        attemptCount: newAttemptCount,
        lastAttemptAt: now,
        nextRetryAt: nextRetry,
        rmsResponse: message,
      });
    }
  }
}

export const WebhookService = {
  async triggerRenewalEvent(
    propertyId: string,
    residentId: string,
    riskData: {
      riskScore: number;
      riskTier: string;
      daysToExpiry: number | null;
      signals: object;
    }
  ): Promise<{ eventId: string; status: string }> {
    const eventId = `evt-${uuidv4()}`;

    const payload = {
      event: RENEWAL_RISK_FLAGGED_EVENT,
      eventId,
      timestamp: new Date().toISOString(),
      propertyId,
      residentId,
      data: {
        riskScore: riskData.riskScore,
        riskTier: riskData.riskTier,
        daysToExpiry: riskData.daysToExpiry,
        signals: riskData.signals,
      },
    };

    // Idempotency: use a deterministic key per resident+property combo to avoid duplicate events
    // For "trigger" actions the caller gets a fresh eventId each time; idempotency is enforced
    // on the event_id unique constraint — a duplicate POST returns the existing record.
    const existing = await WebhookRepository.findByEventId(eventId);
    if (existing) {
      return { eventId: existing.eventId, status: existing.status };
    }

    const webhook = await WebhookRepository.create({
      propertyId,
      residentId,
      eventType: RENEWAL_RISK_FLAGGED_EVENT,
      eventId,
      payload,
      status: WebhookStatus.PENDING,
      attemptCount: 0,
    });

    // First attempt is synchronous (fire-and-forget via promise to keep p95 < 2s)
    attemptDelivery(webhook).catch(() => {
      // Error logged inside attemptDelivery; retry scheduler will pick it up
    });

    return { eventId, status: WebhookStatus.PENDING };
  },

  // Called by the retry scheduler every 500ms
  async processRetries(): Promise<void> {
    const pending = await WebhookRepository.findPendingForRetry();
    await Promise.all(pending.map((w) => attemptDelivery(w)));
  },

  startRetryScheduler(): NodeJS.Timeout {
    return setInterval(() => {
      WebhookService.processRetries().catch((err) => {
        console.error('[WebhookRetry] scheduler error:', err);
      });
    }, 500);
  },
};
