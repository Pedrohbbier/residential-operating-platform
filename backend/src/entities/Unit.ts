import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, ManyToOne, JoinColumn } from 'typeorm';
import { Property } from './Property';
import { UnitType } from './UnitType';
import { UnitStatus } from '../types/enums';

@Entity('units')
export class Unit {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'property_id' })
  propertyId!: string;

  @ManyToOne(() => Property)
  @JoinColumn({ name: 'property_id' })
  property!: Property;

  @Column({ name: 'unit_type_id' })
  unitTypeId!: string;

  @ManyToOne(() => UnitType)
  @JoinColumn({ name: 'unit_type_id' })
  unitType!: UnitType;

  @Column({ name: 'unit_number', length: 50 })
  unitNumber!: string;

  @Column({ nullable: true })
  floor!: number;

  @Column({ length: 50, default: UnitStatus.AVAILABLE })
  status!: UnitStatus;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
