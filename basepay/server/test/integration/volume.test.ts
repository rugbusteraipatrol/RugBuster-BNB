import type pg from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { getMerchant, setMerchantPlan } from '../../src/db/merchants.js';
import type { MerchantPlan } from '../../src/db/types.js';
import { monthStart } from '../../src/merchants/plans.js';
import { getVolumeStatus } from '../../src/merchants/volume.js';
import { SessionService } from '../../src/sessions/sessionService.js';
import { Watcher } from '../../src/watcher/watcher.js';
import { createTestPool, hasDatabase, resetDatabase } from '../helpers/db.js';
import { FakeChain } from '../helpers/fakeChain.js';
import { BUYER_ADDRESS, fixedPriceService, seedMerchant, testConfig } from '../helpers/fixtures.js';

const DAY_MS = 86_400_000;

describe.skipIf(!hasDatabase)('monthly sales volume', () => {
  let pool: pg.Pool;
  // Grace of 0 days makes "over" mean "blocked", whatever day of the month the test runs on.
  const strict = { VOLUME_LIMITS_FROM: '2020-01-01', VOLUME_GRACE_DAYS: '0', FREE_PLAN_MONTHLY_ORDERS: '0' };

  beforeAll(async () => {
    pool = await createTestPool();
  });
  afterAll(async () => {
    await pool.end();
  });
  beforeEach(async () => {
    await resetDatabase(pool);
    await seedMerchant(pool);
    await seedMerchant(pool, { id: 'basepay-billing', walletAddress: BUYER_ADDRESS });
  });

  const service = (env: Record<string, string>) => new SessionService(pool, testConfig(env), fixedPriceService());

  async function sale(amountUsd: string, seenAt = new Date(), status = 'paid') {
    const view = await service({ FREE_PLAN_MONTHLY_ORDERS: '0' }).createSession({ merchantId: 'demo', amountUsd });
    await pool.query(`UPDATE sessions SET status = $2, first_seen_at = $3 WHERE id = $1`, [view.sessionId, status, seenAt]);
  }
  const checkout = (env: Record<string, string>) => service(env).createSession({ merchantId: 'demo', amountUsd: '5' });
  const plan = (p: MerchantPlan, expiresAt: Date | null = null) => setMerchantPlan(pool, 'demo', p, expiresAt);

  it('lets one large payment through whole, then refuses the next checkout once grace is over', async () => {
    await sale('999');
    await expect(service(strict).createSession({ merchantId: 'demo', amountUsd: '50000' })).resolves.toBeDefined();
    await sale('50000');
    await expect(checkout(strict)).rejects.toMatchObject({ code: 'PLAN_LIMIT_REACHED' });
    // Seven days of grace, the default, keep the shop open.
    await expect(checkout({ ...strict, VOLUME_GRACE_DAYS: '7' })).resolves.toBeDefined();
  });

  it('does nothing until a start date is set', async () => {
    await sale('50000');
    await expect(checkout({ FREE_PLAN_MONTHLY_ORDERS: '0' })).resolves.toBeDefined();
  });

  it('moves the limit with the plan: Pro to 25,000, Business to none', async () => {
    await sale('20000');
    await expect(checkout(strict)).rejects.toMatchObject({ code: 'PLAN_LIMIT_REACHED' });
    await plan('pro');
    await expect(checkout(strict)).resolves.toBeDefined();
    await sale('5001');
    await expect(checkout(strict)).rejects.toMatchObject({ code: 'PLAN_LIMIT_REACHED' });
    await plan('business');
    await expect(checkout(strict)).resolves.toBeDefined();
    await plan('business', new Date(Date.now() - DAY_MS));
    await expect(checkout(strict)).rejects.toMatchObject({ code: 'PLAN_LIMIT_REACHED' });
  });

  it('adds up this month only, counts money on the way, and finds when the limit was crossed', async () => {
    const month = monthStart();
    const lastMonth = new Date(month.getTime() - DAY_MS);
    await sale('700', lastMonth);
    await sale('400', new Date(lastMonth.getTime() + 1000));
    await sale('600', new Date(month.getTime() + 1000));
    await sale('300', new Date(month.getTime() + 2000), 'confirming');
    await sale('9000', new Date(month.getTime() + 3000), 'underpaid');

    const status = async () => {
      const merchant = await getMerchant(pool, 'demo');
      return getVolumeStatus(pool, testConfig({ VOLUME_LIMITS_FROM: '2020-01-01' }), merchant!);
    };
    expect(await status()).toMatchObject({ usedCents: 90_000n, state: 'warning', pausesAt: null });

    await sale('200', new Date(month.getTime() + 4000));
    // Last month went over on its second sale, so the seven days run from there.
    expect(await status()).toMatchObject({
      usedCents: 110_000n,
      pausesAt: new Date(lastMonth.getTime() + 1000 + 7 * DAY_MS),
    });
  });

  it('never limits the merchant that plans are paid to', async () => {
    await sale('50000');
    await pool.query(`UPDATE sessions SET merchant_id = 'basepay-billing'`);
    await expect(
      service(strict).createSession({ merchantId: 'basepay-billing', amountUsd: '99', orderRef: 'BUSINESS-demo' }),
    ).resolves.toBeDefined();
  });

  describe('buying plans', () => {
    async function buy(amountUsd: string, orderRef: string) {
      const config = testConfig({ WATCHER_ENABLED: 'true', CONFIRMATIONS_REQUIRED: '1' });
      const chain = new FakeChain('0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913', 5);
      const watcher = new Watcher(pool, config, chain.asClient());
      await watcher.tick();
      const view = await new SessionService(pool, config, fixedPriceService()).createSession({
        merchantId: 'basepay-billing',
        amountUsd,
        orderRef,
      });
      chain.mine([{ to: BUYER_ADDRESS, value: BigInt(view.amountUsdcMicro) }]);
      await watcher.tick();
      await watcher.tick();
      const merchant = (await getMerchant(pool, 'demo'))!;
      const days = merchant.planExpiresAt ? (merchant.planExpiresAt.getTime() - Date.now()) / DAY_MS : null;
      return { plan: merchant.plan, days };
    }
    const inDays = (n: number) => new Date(Date.now() + n * DAY_MS);

    it('sells Business for 99 and not for less', async () => {
      expect((await buy('98.99', 'BUSINESS-demo')).plan).toBe('free');
      expect((await buy('12', 'BUSINESS-demo')).plan).toBe('free');
      const bought = await buy('99', 'BUSINESS-demo');
      expect(bought.plan).toBe('business');
      expect(bought.days).toBeCloseTo(30, 1);
    });

    it('carries unused Pro days over to Business at their price', async () => {
      await plan('pro', inDays(33));
      const bought = await buy('99', 'BUSINESS-demo');
      expect(bought.plan).toBe('business');
      expect(bought.days).toBeCloseTo(30 + (33 * 12) / 99, 1);
    });

    it('never downgrades a Business shop that pays for Pro', async () => {
      await plan('business', inDays(10));
      const bought = await buy('12', 'PRO-demo');
      expect(bought.plan).toBe('business');
      expect(bought.days).toBeCloseTo(10 + (30 * 12) / 99, 1);
    });

    it('starts from today after a lapse, and leaves an open-ended plan alone', async () => {
      await plan('business', inDays(-5));
      expect(await buy('12', 'PRO-demo')).toMatchObject({ plan: 'pro' });
      await plan('business');
      expect(await buy('99', 'BUSINESS-demo')).toEqual({ plan: 'business', days: null });
    });
  });
});
