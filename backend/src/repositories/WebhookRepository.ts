import { AppDataSource } from '../config/database';
import { WebhookDeliveryState } from '../entities/WebhookDeliveryState';
import { WebhookDeadLetterQueue } from '../entities/WebhookDeadLetterQueue';
import { WebhookStatus } from '../types/enums';

export const WebhookRepository = {
  async create(data: Partial<WebhookDeliveryState>): Promise<WebhookDeliveryState> {
    const repo = AppDataSource.getRepository(WebhookDeliveryState);
    const record = repo.create(data);
    return repo.save(record);
  },

  async findByEventId(eventId: string): Promise<WebhookDeliveryState | null> {
    return AppDataSource.getRepository(WebhookDeliveryState).findOneBy({ eventId });
  },

  async findById(id: string): Promise<WebhookDeliveryState | null> {
    return AppDataSource.getRepository(WebhookDeliveryState).findOneBy({ id });
  },

  async updateAttempt(
    id: string,
    update: {
      status: WebhookStatus;
      attemptCount: number;
      lastAttemptAt: Date;
      nextRetryAt: Date | null;
      rmsResponse: string | null;
    }
  ): Promise<void> {
    await AppDataSource.getRepository(WebhookDeliveryState).update(id, {
      status: update.status,
      attemptCount: update.attemptCount,
      lastAttemptAt: update.lastAttemptAt,
      nextRetryAt: update.nextRetryAt,
      rmsResponse: update.rmsResponse,
    });
  },

  async findPendingForRetry(): Promise<WebhookDeliveryState[]> {
    return AppDataSource.getRepository(WebhookDeliveryState)
      .createQueryBuilder('w')
      .where('w.status = :status', { status: WebhookStatus.PENDING })
      .andWhere('w.next_retry_at <= NOW()')
      .andWhere('w.attempt_count > 0')
      .getMany();
  },

  // Atomic: update state to dlq + insert DLQ record in a single transaction
  async moveToDLQ(id: string, reason: string): Promise<void> {
    await AppDataSource.transaction(async (manager) => {
      await manager.update(WebhookDeliveryState, id, { status: WebhookStatus.DLQ, nextRetryAt: null });
      const dlqRecord = manager.create(WebhookDeadLetterQueue, {
        webhookDeliveryStateId: id,
        reason,
      });
      await manager.save(dlqRecord);
    });
  },
};
