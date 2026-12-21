import { INestApplication } from '@nestjs/common';
import { createHash } from 'node:crypto';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { createApp } from './helpers.js';

const creds = { email: 'demo@example.com', password: 'password123' };

/** "refresh_token=abc" from a response's Set-Cookie header. */
function refreshCookie(res: request.Response): string {
  const all = res.headers['set-cookie'] as unknown as string[];
  const c = all.find((x) => x.startsWith('refresh_token='));
  if (!c) throw new Error('no refresh_token cookie');
  return c.split(';')[0];
}

const tokenHash = (cookie: string) =>
  createHash('sha256').update(cookie.split('=')[1]).digest('hex');

describe('refresh tokens (e2e)', () => {
  let app: INestApplication;
  let server: ReturnType<INestApplication['getHttpServer']>;

  beforeAll(async () => {
    app = await createApp();
    server = app.getHttpServer();
  });

  afterAll(() => app.close());

  const login = () =>
    request(server).post('/auth/login').send(creds).expect(200);
  const refresh = (cookie: string) =>
    request(server).post('/auth/refresh').set('Cookie', cookie);

  it('login sets an httpOnly cookie scoped to /auth, not a token in the body', async () => {
    const res = await login();
    const raw = (res.headers['set-cookie'] as unknown as string[]).join(';');
    expect(raw).toMatch(/HttpOnly/i);
    expect(raw).toMatch(/Path=\/auth/);
    expect(raw).toMatch(/SameSite=Strict/i);
    expect(res.body.refreshToken).toBeUndefined();
    expect(res.body.accessToken).toBeDefined();
  });

  it('refresh rotates the cookie and returns a working access token', async () => {
    const first = refreshCookie(await login());
    const res = await refresh(first).expect(200);
    const second = refreshCookie(res);

    expect(second).not.toBe(first);
    await request(server)
      .get('/bookings')
      .set('Authorization', `Bearer ${res.body.accessToken}`)
      .expect(200);
  });

  it('a reused token revokes the whole family', async () => {
    const first = refreshCookie(await login());
    const second = refreshCookie(await refresh(first).expect(200));

    // Move the first token's use outside the grace window.
    await app
      .get(DataSource)
      .query(
        `UPDATE refresh_tokens SET revoked_at = now() - interval '1 minute' WHERE token_hash = $1`,
        [tokenHash(first)],
      );

    await refresh(first).expect(401); // replay -> family revoked
    await refresh(second).expect(401); // the legit token died too
  });

  it('two parallel refreshes with one token: exactly one wins', async () => {
    const cookie = refreshCookie(await login());
    const results = await Promise.all([refresh(cookie), refresh(cookie)]);
    const codes = results.map((r) => r.status).sort();
    expect(codes).toEqual([200, 401]);
  });

  it('an expired token is rejected', async () => {
    const cookie = refreshCookie(await login());
    await app
      .get(DataSource)
      .query(
        `UPDATE refresh_tokens SET expires_at = now() - interval '1 second' WHERE token_hash = $1`,
        [tokenHash(cookie)],
      );
    await refresh(cookie).expect(401);
  });

  it('refresh without a cookie is 401', () =>
    request(server).post('/auth/refresh').expect(401));

  it('logout revokes the token and clears the cookie', async () => {
    const cookie = refreshCookie(await login());
    const out = await request(server)
      .post('/auth/logout')
      .set('Cookie', cookie)
      .expect(204);

    const cleared = (out.headers['set-cookie'] as unknown as string[])[0];
    expect(cleared).toMatch(/^refresh_token=;/);
    expect(cleared).toMatch(/Path=\/auth/);
    await refresh(cookie).expect(401);
  });

  it('logout without a cookie still returns 204', () =>
    request(server).post('/auth/logout').expect(204));

  it('logging out one device keeps the other logged in', async () => {
    const a = refreshCookie(await login());
    const b = refreshCookie(await login());
    await request(server).post('/auth/logout').set('Cookie', a).expect(204);
    await refresh(b).expect(200);
  });

  it('logout-all logs out every device and needs an access token', async () => {
    await request(server).post('/auth/logout-all').expect(401);

    const resA = await login();
    const b = refreshCookie(await login());
    await request(server)
      .post('/auth/logout-all')
      .set('Authorization', `Bearer ${resA.body.accessToken}`)
      .expect(204);

    await refresh(refreshCookie(resA)).expect(401);
    await refresh(b).expect(401);
  });
});
