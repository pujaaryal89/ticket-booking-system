import type { Tier, TierInput } from '../types';
import { request } from './client';

export function fetchTiers(): Promise<Tier[]> {
  return request<Tier[]>('/tiers');
}

// Admin only (the API answers 403 for other roles).
export function createTier(body: TierInput): Promise<Tier> {
  return request<Tier>('/tiers', { method: 'POST', body: JSON.stringify(body) });
}

export function updateTier(
  id: number,
  body: Partial<TierInput>,
): Promise<Tier> {
  return request<Tier>(`/tiers/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(body),
  });
}
