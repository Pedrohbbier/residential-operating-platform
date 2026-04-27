import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, ManyToOne, JoinColumn } from 'typeorm';
import { Property } from './Property';

@Entity('unit_types')
export class UnitType {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'property_id' })
  propertyId!: string;

  @ManyToOne(() => Property)
  @JoinColumn({ name: 'property_id' })
  property!: Property;

  @Column({ length: 100 })
  name!: string;

  @Column({ nullable: true })
  bedrooms!: number;

  @Column({ type: 'decimal', precision: 3, scale: 1, nullable: true })
  bathrooms!: number;

  @Column({ name: 'square_footage', nullable: true })
  squareFootage!: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}
