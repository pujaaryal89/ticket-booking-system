import type { Tier } from '../types';
import { formatPrice } from '../utils/formatPrice';

interface Props {
  tier: Tier;
  selected: boolean;
  onSelect: (tier: Tier) => void;
}

export function TierCard({ tier, selected, onSelect }: Props) {
  const soldOut = tier.available === 0;

  return (
    <button
      type="button"
      className={`tier-card${selected ? ' selected' : ''}`}
      disabled={soldOut}
      aria-pressed={selected}
      onClick={() => onSelect(tier)}
    >
      <span className="tier-name">{tier.name}</span>
      <span className="tier-price">{formatPrice(tier.priceCents)}</span>
      <span className={`tier-stock${soldOut ? ' sold-out' : ''}`}>
        {soldOut ? 'Sold out' : `${tier.available} left`}
      </span>
    </button>
  );
}
