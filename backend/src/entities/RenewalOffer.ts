import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, ManyToOne, JoinColumn } from 'typeorm';
import { Property } from './Property';
import { Resident } from './Resident';
import { Lease } from './Lease';
import { RenewalOfferStatus } from '../types/enums';

@Entity('renewal_offers')
export class RenewalOffer {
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

  @Column({ name: 'lease_id' })
  leaseId!: string;

  @ManyToOne(() => Lease)
  @JoinColumn({ name: 'lease_id' })
  lease!: Lease;

  @Column({ name: 'renewal_start_date', type: 'date' })
  renewalStartDate!: string;

  @Column({ name: 'renewal_end_date', type: 'date', nullable: true })
  renewalEndDate!: string;

  @Column({ name: 'proposed_rent', type: 'decimal', precision: 10, scale: 2, nullable: true })
  proposedRent!: number;

  @Column({ name: 'offer_expiration_date', type: 'date', nullable: true })
  offerExpirationDate!: string;

  @Column({ length: 50, default: RenewalOfferStatus.PENDING })
  status!: RenewalOfferStatus;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
