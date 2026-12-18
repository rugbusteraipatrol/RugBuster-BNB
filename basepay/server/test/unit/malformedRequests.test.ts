import type { AddressInfo } from 'node:net';
import express from 'express';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { clientError, errorHandler, rejectNulBytes } from '../../src/api/middleware.js';

// The December probe got 500s for malformed JSON, a NUL byte in a merchant id
// and amounts too big for bigint. All of those are the caller's fault.
describe('malformed requests', () => {
  let base = '';
  let close: () => void = () => {};

  beforeAll(async () => {
    const app = express();
    app.use(express.json({ limit: '1kb' }));
    app.use(rejectNulBytes());
    app.get('/m/:id', (req, res) => {
      res.json({ id: req.params['id'] });
    });
    app.post('/s', (req, res) => {
      res.json(req.body);
    });
    app.get('/pg', () => {
      throw Object.assign(new Error('value out of range for type bigint'), { code: '22003' });
    });
    app.get('/boom', () => {
      throw new Error('real fault');
    });
    app.use(errorHandler());
    const server = app.listen(0);
    await new Promise<void>((resolve) => server.once('listening', () => resolve()));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    close = () => server.close();
  });
  afterAll(() => close());

  const post = (body: string) => fetch(`${base}/s`, { method: 'POST', headers: { 'content-type': 'application/json' }, body });

  it('answers 400 for malformed JSON instead of 500', async () => {
    for (const body of ['{"amountUsd":1,5}', '{"amountUsd":NaN}', '{']) {
      const res = await post(body);
      expect(res.status).toBe(400);
      expect(((await res.json()) as { error: { code: string } }).error.code).toBe('INVALID_JSON');
    }
  });

  it('answers 413 for an oversized body', async () => {
    const res = await post(JSON.stringify({ x: 'a'.repeat(5000) }));
    expect(res.status).toBe(413);
  });

  it('refuses a NUL byte in the path, the body or the query', async () => {
    expect((await fetch(`${base}/m/shop-1%00`)).status).toBe(400);
    expect((await post(JSON.stringify({ merchantId: 'demo\u0000' }))).status).toBe(400);
    expect((await post(JSON.stringify({ a: { b: ['x\u0000'] } }))).status).toBe(400);
    expect((await fetch(`${base}/m/ok?x=%00`)).status).toBe(400);
  });

  it('lets clean requests through', async () => {
    const res = await fetch(`${base}/m/shop-1`);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ id: 'shop-1' });
    expect((await post(JSON.stringify({ merchantId: 'demo', amountUsd: '1.50' }))).status).toBe(200);
  });

  it('maps Postgres data errors to 400 and keeps real faults at 500', async () => {
    expect((await fetch(`${base}/pg`)).status).toBe(400);
    const boom = await fetch(`${base}/boom`);
    expect(boom.status).toBe(500);
    expect(((await boom.json()) as { error: { code: string } }).error.code).toBe('INTERNAL_ERROR');
  });

  it('does not treat arbitrary errors as client errors', () => {
    expect(clientError(new Error('x'))).toBeNull();
    expect(clientError({ code: '23505' })).toBeNull();
    expect(clientError(null)).toBeNull();
  });
});
