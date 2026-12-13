import dataSource from '../data-source.js';
import { Tier } from '../../modules/tiers/entities/tier.entity.js';
import bcrypt from 'bcryptjs';
import { User } from '../../modules/users/entities/user.entity.js';
import { UserRole } from '../../modules/users/enums/user-role.enum.js';

const tiers = [
  { name: 'VIP', priceCents: 10000, available: 100 },
  { name: 'Front Row', priceCents: 5000, available: 200 },
  { name: 'GA', priceCents: 1000, available: 1000 },
];

async function seed() {
  await dataSource.initialize();
  await dataSource.getRepository(Tier).upsert(tiers, ['name']);
  console.log('Tiers seeded');
  // Demo accounts for local development ONLY (known passwords).
  const users = [
    {
      email: 'demo@example.com',
      name: 'Demo User',
      role: UserRole.USER,
      password: 'password123',
    },
    {
      email: 'admin@example.com',
      name: 'Admin',
      role: UserRole.ADMIN,
      password: 'admin12345',
    },
  ];
  await dataSource.getRepository(User).upsert(
    users.map(({ password, ...u }) => ({
      ...u,
      passwordHash: bcrypt.hashSync(password, 10),
    })),
    ['email'],
  );
  console.log('Demo users seeded');
  await dataSource.destroy();
}

seed().catch((err) => {
  console.error(err);
  process.exit(1);
});
