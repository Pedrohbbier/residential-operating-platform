import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, ManyToOne, JoinColumn } from 'typeorm';
import { Property } from './Property';
import { Resident } from './Resident';
import { Unit } from './Unit';
import { EntityStatus, LeaseType } from '../types/enums';

@Entity('leases')
export class Lease {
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

  @Column({ name: 'unit_id' })
  unitId!: string;

  @ManyToOne(() => Unit)
  @JoinColumn({ name: 'unit_id' })
  unit!: Unit;

  @Column({ name: 'lease_start_date', type: 'date' })
  leaseStartDate!: string;

  @Column({ name: 'lease_end_date', type: 'date' })
  leaseEndDate!: string;

  @Column({ name: 'monthly_rent', type: 'decimal', precision: 10, scale: 2 })
  monthlyRent!: number;

  @Column({ name: 'lease_type', length: 50, default: LeaseType.FIXED })
  leaseType!: LeaseType;

  @Column({ length: 50, default: EntityStatus.ACTIVE })
  status!: EntityStatus;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
