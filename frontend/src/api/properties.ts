import { EntityStatus } from './enums';

const BASE = '/api/v1';

interface DefaultResponse<T> {
  success: boolean;
  message: string;
  data: T | null;
}

export interface PropertySummary {
  id: string;
  name: string;
  address: string | null;
  city: string | null;
  state: string | null;
  zipCode: string | null;
  status: EntityStatus;
}

async function unwrap<T>(res: Response): Promise<T> {
  const body = (await res.json().catch(() => null)) as DefaultResponse<T> | null;
  if (!res.ok || !body || !body.success || body.data === null) {
    throw new Error(body?.message ?? `HTTP ${res.status}`);
  }
  return body.data;
}

export async function listProperties(): Promise<PropertySummary[]> {
  const res = await fetch(`${BASE}/properties`);
  return unwrap<PropertySummary[]>(res);
}
