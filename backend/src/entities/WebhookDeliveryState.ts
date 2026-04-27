import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, ManyToOne, JoinColumn } from 'typeorm';
import { Property } from './Property';
import { Resident } from './Resident';
import { WebhookStatus } from '../types/enums';

@Entity('webhook_delivery_state')
export class WebhookDeliveryState {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'property_id' })
  propertyId!: string;

  @ManyToOne(() => Property)
  @JoinColumn({ name: 'property_id' })
  property!: Property;

  @Column({ name: 'resident_id' })
  residentId!: string;

  @ManyToOne(() => Resident)
  @JoinColumn({ name: 'resident_id' })
  resident!: Resident;

  @Column({ name: 'event_type', length: 100 })
  eventType!: string;

  @Column({ name: 'event_id', length: 255, unique: true })
  eventId!: string;

  @Column({ type: 'jsonb' })
  payload!: object;

  @Column({ length: 50, default: WebhookStatus.PENDING })
  status!: WebhookStatus;

  @Column({ name: 'attempt_count', default: 0 })
  attemptCount!: number;

  @Column({ name: 'last_attempt_at', type: 'timestamp', nullable: true })
  lastAttemptAt!: Date | null;

  @Column({ name: 'next_retry_at', type: 'timestamp', nullable: true })
  nextRetryAt!: Date | null;

  @Column({ name: 'rms_response', type: 'text', nullable: true })
  rmsResponse!: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
