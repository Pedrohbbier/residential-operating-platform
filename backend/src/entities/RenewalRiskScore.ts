import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, ManyToOne, JoinColumn } from 'typeorm';
import { Property } from './Property';
import { Resident } from './Resident';
import { Lease } from './Lease';
import { RiskTier } from '../types/enums';

export interface RiskSignals {
  daysToExpiryDays: number | null;
  paymentHistoryDelinquent: boolean;
  noRenewalOfferYet: boolean;
  rentGrowthAboveMarket: boolean;
}

@Entity('renewal_risk_scores')
export class RenewalRiskScore {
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

  @Column({ name: 'risk_score', type: 'decimal', precision: 5, scale: 2 })
  riskScore!: number;

  @Column({ name: 'risk_tier', length: 20 })
  riskTier!: RiskTier;

  @Column({ name: 'days_to_expiry', nullable: true })
  daysToExpiry!: number;

  @Column({ name: 'payment_history_delinquent', default: false })
  paymentHistoryDelinquent!: boolean;

  @Column({ name: 'no_renewal_offer_yet', default: true })
  noRenewalOfferYet!: boolean;

  @Column({ name: 'rent_growth_above_market', default: false })
  rentGrowthAboveMarket!: boolean;

  @Column({ name: 'signals_json', type: 'jsonb' })
  signalsJson!: RiskSignals;

  @Column({ name: 'calculated_at', type: 'timestamp' })
  calculatedAt!: Date;

  @Column({ name: 'as_of_date', type: 'date' })
  asOfDate!: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}
