import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, ManyToOne, JoinColumn } from 'typeorm';
import { Unit } from './Unit';

@Entity('unit_pricing')
export class UnitPricing {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'unit_id' })
  unitId!: string;

  @ManyToOne(() => Unit)
  @JoinColumn({ name: 'unit_id' })
  unit!: Unit;

  @Column({ name: 'base_rent', type: 'decimal', precision: 10, scale: 2 })
  baseRent!: number;

  @Column({ name: 'market_rent', type: 'decimal', precision: 10, scale: 2 })
  marketRent!: number;

  @Column({ name: 'effective_date', type: 'date' })
  effectiveDate!: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}
