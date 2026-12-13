import { registerAs } from '@nestjs/config';

const DEV_SECRET = 'dev-only-insecure-secret-change-me';

export default registerAs('jwt', () => {
  const secret = process.env.JWT_SECRET;
  // Never fall back to a known secret in production.
  if (!secret && process.env.NODE_ENV === 'production') {
    throw new Error('JWT_SECRET must be set in production');
  }
  return {
    secret: secret ?? DEV_SECRET,
    expiresInSeconds: parseInt(
      process.env.JWT_EXPIRES_IN_SECONDS ?? '3600',
      10,
    ),
  };
});
