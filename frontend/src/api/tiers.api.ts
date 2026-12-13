import type { Tier } from '../types';
import { request } from './client';

export function fetchTiers(): Promise<Tier[]> {
  return request<Tier[]>('/tiers');
}
