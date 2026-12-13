import type { Tier } from '../types';
import { TierCard, type TierTheme } from './TierCard';

interface Props {
  tiers: Tier[];
  selectedId: number | null;
  onSelect: (tier: Tier) => void;
}

// Tiers come from the API (an admin can add more), so the look is chosen by
// price rank rather than by name: most expensive = premium, next = plus,
// everything else = standard.
function themeFor(tier: Tier, tiers: Tier[]): TierTheme {
  const prices = [...new Set(tiers.map((t) => t.priceCents))].sort((a, b) => b - a);
  const rank = prices.indexOf(tier.priceCents);
  if (rank === 0 && prices.length > 1) return 'premium';
  if (rank === 1 && prices.length > 2) return 'plus';
  return 'standard';
}

export function TierList({ tiers, selectedId, onSelect }: Props) {
  if (tiers.length === 0) return null;

  return (
    <div className="tier-list">
      {tiers.map((tier) => (
        <TierCard
          key={tier.id}
          tier={tier}
          theme={themeFor(tier, tiers)}
          selected={tier.id === selectedId}
          onSelect={onSelect}
        />
      ))}
    </div>
  );
}
