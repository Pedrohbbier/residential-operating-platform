import { Request, Response, NextFunction } from 'express';
import { fail } from '../types/api';

export function errorHandler(err: Error, _req: Request, res: Response, _next: NextFunction): void {
  console.error('[Unhandled]', err);
  res.status(500).json(fail('Internal server error'));
}
