import { useState } from 'react';
import { createTier, updateTier } from '../api/tiers.api';
import { useTiers } from '../hooks/useTiers';
import type { Tier } from '../types';
import { formatPrice } from '../utils/formatPrice';

const toCents = (dollars: string) => Math.round(Number(dollars) * 100);

function TierRow({ tier, onSaved }: { tier: Tier; onSaved: () => void }) {
  const [price, setPrice] = useState(String(tier.priceCents / 100));
  const [available, setAvailable] = useState(String(tier.available));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function save() {
    setSaving(true);
    setError(null);
    try {
      await updateTier(tier.id, {
        priceCents: toCents(price),
        available: Number(available),
      });
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save');
    } finally {
      setSaving(false);
    }
  }

  return (
    <tr>
      <td>{tier.name}</td>
      <td>
        <input
          type="number"
          min="0.01"
          step="0.01"
          value={price}
          onChange={(e) => setPrice(e.target.value)}
          aria-label={`${tier.name} price in USD`}
        />
      </td>
      <td>
        <input
          type="number"
          min="0"
          step="1"
          value={available}
          onChange={(e) => setAvailable(e.target.value)}
          aria-label={`${tier.name} tickets available`}
        />
      </td>
      <td>
        <button type="button" onClick={() => void save()} disabled={saving}>
          {saving ? 'Saving…' : 'Save'}
        </button>
        {error && <div className="alert">{error}</div>}
      </td>
    </tr>
  );
}

export function AdminPage() {
  const { tiers, loading, error: loadError, reload } = useTiers();
  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [available, setAvailable] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setCreating(true);
    setError(null);
    try {
      await createTier({
        name,
        priceCents: toCents(price),
        available: Number(available),
      });
      setName('');
      setPrice('');
      setAvailable('');
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create tier');
    } finally {
      setCreating(false);
    }
  }

  return (
    <main className="page">
      <header className="page-head">
        <h1>Manage tiers</h1>
        <p className="muted">Admin only. Prices in USD.</p>
      </header>

      {loading && tiers.length === 0 && <p className="muted">Loading…</p>}
      {loadError && <div className="alert">{loadError}</div>}

      {tiers.length > 0 && (
        <table className="admin-table">
          <thead>
            <tr>
              <th>Tier</th>
              <th>Price ($)</th>
              <th>Available</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {tiers.map((t) => (
              // key includes the saved values so the row resets after a reload
              <TierRow
                key={`${t.id}-${t.priceCents}-${t.available}`}
                tier={t}
                onSaved={() => void reload()}
              />
            ))}
          </tbody>
        </table>
      )}

      <form className="card summary admin-create" onSubmit={handleCreate}>
        <h2>New tier</h2>
        <label>
          Name
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={50}
            required
          />
        </label>
        <label>
          Price ($)
          <input
            type="number"
            min="0.01"
            step="0.01"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            required
          />
        </label>
        <label>
          Available
          <input
            type="number"
            min="0"
            step="1"
            value={available}
            onChange={(e) => setAvailable(e.target.value)}
            required
          />
        </label>
        {price && <p className="muted">= {formatPrice(toCents(price))} each</p>}
        {error && <div className="alert">{error}</div>}
        <button type="submit" className="primary" disabled={creating}>
          {creating ? 'Creating…' : 'Create tier'}
        </button>
      </form>
    </main>
  );
}
