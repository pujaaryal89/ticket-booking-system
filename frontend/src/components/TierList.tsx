import type { Tier } from '../types';
import { TierCard } from './TierCard';

interface Props {
  tiers: Tier[];
  selectedId: number | null;
  onSelect: (tier: Tier) => void;
}

export function TierList({ tiers, selectedId, onSelect }: Props) {
  if (tiers.length === 0) return null;

  return (
    <div className="tier-list">
      {tiers.map((tier) => (
        <TierCard
          key={tier.id}
          tier={tier}
          selected={tier.id === selectedId}
          onSelect={onSelect}
        />
      ))}
    </div>
  );
}
