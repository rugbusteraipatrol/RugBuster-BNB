import { describe, expect, it } from 'vitest';
import { loadConfig } from '../../src/config.js';
import { volumeStatus } from '../../src/merchants/volume.js';

const at = (day: string) => new Date(`${day}T12:00:00Z`);
const rules = { capCents: 100_000n, graceDays: 7, limitsFrom: new Date('2027-01-25T00:00:00Z') };
const usage = (usedCents: bigint, exceededAt: Date | null = null, exceededLastMonthAt: Date | null = null) => ({
  usedCents,
  exceededAt,
  exceededLastMonthAt,
});

describe('volumeStatus', () => {
  it('warns from 80% of the limit, and exactly the limit is still within it', () => {
    expect(volumeStatus(usage(79_999n), rules, null, at('2027-03-10')).state).toBe('ok');
    expect(volumeStatus(usage(80_000n), rules, null, at('2027-03-10')).state).toBe('warning');
    expect(volumeStatus(usage(100_000n), rules, null, at('2027-03-10'))).toMatchObject({ state: 'warning', pausesAt: null });
  });

  it('gives seven days after going over, then blocks', () => {
    const over = usage(10_000_000n, at('2027-03-10'));
    expect(volumeStatus(over, rules, null, at('2027-03-10'))).toMatchObject({ state: 'grace', pausesAt: at('2027-03-17') });
    expect(volumeStatus(over, rules, null, new Date('2027-03-17T11:59:59Z')).state).toBe('grace');
    expect(volumeStatus(over, rules, null, at('2027-03-17')).state).toBe('blocked');
  });

  it('gives no second grace period to a shop that was over last month', () => {
    expect(volumeStatus(usage(200_000n, at('2027-04-02'), at('2027-03-05')), rules, null, at('2027-04-02')).state).toBe('blocked');
    // Over only at the very end of last month: what is left of those seven days.
    expect(volumeStatus(usage(200_000n, at('2027-04-02'), at('2027-03-30')), rules, null, at('2027-04-02'))).toMatchObject({
      state: 'grace',
      pausesAt: at('2027-04-06'),
    });
  });

  it('blocks nobody before the announced date, plus the grace period', () => {
    const over = usage(200_000n, at('2027-01-05'));
    expect(volumeStatus(over, rules, null, at('2027-01-24'))).toMatchObject({
      state: 'grace',
      pausesAt: new Date('2027-02-01T00:00:00Z'),
    });
  });

  it('counts the days from the lapse when a paid plan has just ended', () => {
    const over = usage(2_000_000n, at('2027-03-02'), at('2027-02-02'));
    expect(volumeStatus(over, rules, at('2027-03-20'), at('2027-03-21')).state).toBe('grace');
    expect(volumeStatus(over, rules, at('2027-03-20'), at('2027-03-28')).state).toBe('blocked');
  });
});

describe('volume settings', () => {
  const load = (env: Record<string, string>) => loadConfig({ DATABASE_URL: 'postgres://x/y', ...env }).merchants;

  it('keeps the limits off until a start date is set', () => {
    expect(load({}).volumeLimitsFrom).toBeNull();
    expect(load({ VOLUME_LIMITS_FROM: '' }).volumeLimitsFrom).toBeNull();
    expect(load({ VOLUME_LIMITS_FROM: '2027-01-25' }).volumeLimitsFrom).toEqual(new Date('2027-01-25T00:00:00Z'));
    expect(load({}).volumeCapCents).toEqual({ free: 100_000n, pro: 2_500_000n });
  });

  it('refuses a date it cannot read rather than guessing', () => {
    expect(() => load({ VOLUME_LIMITS_FROM: '25.01.2027' })).toThrow();
    expect(() => load({ VOLUME_LIMITS_FROM: '2027-02-31' })).toThrow();
  });
});
