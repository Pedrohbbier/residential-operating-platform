import 'reflect-metadata';
import { DataSource } from 'typeorm';
import * as dotenv from 'dotenv';
import { Property } from '../entities/Property';
import { UnitType } from '../entities/UnitType';
import { Unit } from '../entities/Unit';
import { UnitPricing } from '../entities/UnitPricing';
import { Resident } from '../entities/Resident';
import { Lease } from '../entities/Lease';
import { ResidentLedger } from '../entities/ResidentLedger';
import { RenewalOffer } from '../entities/RenewalOffer';
import { RenewalRiskScore } from '../entities/RenewalRiskScore';
import { WebhookDeliveryState } from '../entities/WebhookDeliveryState';
import { WebhookDeadLetterQueue } from '../entities/WebhookDeadLetterQueue';

dotenv.config();

export const AppDataSource = new DataSource({
  type: 'postgres',
  url: process.env.DATABASE_URL,
  synchronize: false,
  logging: process.env.NODE_ENV === 'development',
  entities: [
    Property,
    UnitType,
    Unit,
    UnitPricing,
    Resident,
    Lease,
    ResidentLedger,
    RenewalOffer,
    RenewalRiskScore,
    WebhookDeliveryState,
    WebhookDeadLetterQueue,
  ],
});
