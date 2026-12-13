import type { Tier } from '../types';
import { formatPrice } from '../utils/formatPrice';

export type TierTheme = 'premium' | 'plus' | 'standard';

const BADGE: Record<TierTheme, string> = {
  premium: '★ Premium',
  plus: 'Up close',
  standard: 'Standard',
};

// Short perks for the seeded tiers; a tier an admin adds just has none.
const PERKS: Record<string, string> = {
  VIP: 'Best seats · Lounge access · Fast-track entry',
  'Front Row': 'Right in front of the stage',
  GA: 'Standing area · Great atmosphere',
};

interface Props {
  tier: Tier;
  theme: TierTheme;
  selected: boolean;
  onSelect: (tier: Tier) => void;
}

export function TierCard({ tier, theme, selected, onSelect }: Props) {
  const soldOut = tier.available === 0;
  const perks = PERKS[tier.name];

  return (
    <button
      type="button"
      className={`tier-card tier-${theme}${selected ? ' selected' : ''}`}
      disabled={soldOut}
      aria-pressed={selected}
      onClick={() => onSelect(tier)}
    >
      <span className="tier-badge">{BADGE[theme]}</span>
      <span className="tier-name">{tier.name}</span>
      <span className="tier-price">{formatPrice(tier.priceCents)}</span>
      {perks && <span className="tier-perks">{perks}</span>}
      <span className={`tier-stock${soldOut ? ' sold-out' : ''}`}>
        {soldOut ? 'Sold out' : `${tier.available} left`}
      </span>
    </button>
  );
}
