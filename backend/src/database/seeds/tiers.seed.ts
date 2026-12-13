import dataSource from '../data-source.js';
import { Tier } from '../../modules/tiers/entities/tier.entity.js';
import { User } from '../../modules/users/entities/user.entity.js';

const tiers = [
  { name: 'VIP', priceCents: 10000, available: 100 },
  { name: 'Front Row', priceCents: 5000, available: 200 },
  { name: 'GA', priceCents: 1000, available: 1000 },
];

async function seed() {
  await dataSource.initialize();
  await dataSource.getRepository(Tier).upsert(tiers, ['name']);
  console.log('Tiers seeded');
  // Demo user: bookings need an existing user (FK), callers send X-User-Id: 1.
  await dataSource
    .getRepository(User)
    .upsert({ email: 'demo@example.com', name: 'Demo User' }, ['email']);
  console.log('Demo user seeded');
  await dataSource.destroy();
}

seed().catch((err) => {
  console.error(err);
  process.exit(1);
});
