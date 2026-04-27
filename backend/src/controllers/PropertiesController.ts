import { Request, Response } from 'express';
import { AppDataSource } from '../config/database';
import { Property } from '../entities/Property';
import { fail, ok } from '../types/api';
import { EntityStatus } from '../types/enums';

export interface PropertySummary {
  id: string;
  name: string;
  address: string | null;
  city: string | null;
  state: string | null;
  zipCode: string | null;
  status: EntityStatus;
}

export const PropertiesController = {
  async list(_req: Request, res: Response): Promise<void> {
    try {
      const properties = await AppDataSource.getRepository(Property).find({
        order: { name: 'ASC' },
      });

      const data: PropertySummary[] = properties.map((p) => ({
        id: p.id,
        name: p.name,
        address: p.address ?? null,
        city: p.city ?? null,
        state: p.state ?? null,
        zipCode: p.zipCode ?? null,
        status: p.status,
      }));

      const word = data.length === 1 ? 'property' : 'properties';
      res.status(200).json(ok(data, `Retrieved ${data.length} ${word}`));
    } catch (err) {
      console.error('[Properties.list]', err);
      res.status(500).json(fail('Internal server error'));
    }
  },
};
