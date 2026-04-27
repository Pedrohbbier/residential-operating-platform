import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, ManyToOne, JoinColumn } from 'typeorm';
import { WebhookDeliveryState } from './WebhookDeliveryState';

@Entity('webhook_dead_letter_queue')
export class WebhookDeadLetterQueue {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'webhook_delivery_state_id' })
  webhookDeliveryStateId!: string;

  @ManyToOne(() => WebhookDeliveryState)
  @JoinColumn({ name: 'webhook_delivery_state_id' })
  webhookDeliveryState!: WebhookDeliveryState;

  @Column({ type: 'text', nullable: true })
  reason!: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}
