import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, ManyToOne, JoinColumn } from 'typeorm';
import { Property } from './Property';
import { Resident } from './Resident';
import { TransactionType } from '../types/enums';

@Entity('resident_ledger')
export class ResidentLedger {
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

  @Column({ name: 'transaction_type', length: 50 })
  transactionType!: TransactionType;

  @Column({ name: 'charge_code', length: 100, nullable: true })
  chargeCode!: string;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  amount!: number;

  @Column({ name: 'transaction_date', type: 'date' })
  transactionDate!: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}
