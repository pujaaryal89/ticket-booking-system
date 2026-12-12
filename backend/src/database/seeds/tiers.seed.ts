import dataSource from '../data-source.js';
import { Tier } from '../../modules/tiers/entities/tier.entity.js';

const tiers = [
  { name: 'VIP', priceCents: 10000, available: 100 },
  { name: 'Front Row', priceCents: 5000, available: 200 },
  { name: 'GA', priceCents: 1000, available: 1000 },
];

async function seed() {
  await dataSource.initialize();
  await dataSource.getRepository(Tier).upsert(tiers, ['name']);
  console.log('Tiers seeded');
  await dataSource.destroy();
}

seed().catch((err) => {
  console.error(err);
  process.exit(1);
});
