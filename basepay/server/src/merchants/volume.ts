import type { Config } from '../config.js';
import type { Queryable } from '../db/pool.js';
import { getVolumeUsage, type VolumeUsage } from '../db/sessions.js';
import type { Merchant } from '../db/types.js';
import { effectivePlan, monthStart } from './plans.js';

const DAY_MS = 86_400_000;
/** Share of the limit at which a shop is told it is getting close. */
const WARN_PERCENT = 80n;

export type VolumeState = 'ok' | 'warning' | 'grace' | 'blocked';

export interface VolumeStatus {
  state: VolumeState;
  usedCents: bigint;
  capCents: bigint;
  /** When new checkouts stop, if the shop is over the limit; null otherwise. */
  pausesAt: Date | null;
}

export interface VolumeRules {
  capCents: bigint;
  graceDays: number;
  /** Limits are announced ahead of this date and stop nobody before it. */
  limitsFrom: Date;
}

/**
 * Where a merchant stands against its plan's monthly sales volume.
 *
 * Going over never refuses the payment that did it. It starts a grace period,
 * and only when that runs out are new checkouts refused, until the next month
 * or an upgrade. A shop that was already over last month does not get a second
 * grace period, or the limit would be a free week every month. One whose paid
 * plan lapsed gets its days from the lapse.
 */
export function volumeStatus(
  usage: VolumeUsage,
  rules: VolumeRules,
  lapsedAt: Date | null,
  now = new Date(),
): VolumeStatus {
  const base = { usedCents: usage.usedCents, capCents: rules.capCents };
  if (!usage.exceededAt) {
    const close = usage.usedCents * 100n >= rules.capCents * WARN_PERCENT;
    return { ...base, state: close ? 'warning' : 'ok', pausesAt: null };
  }
  const start = Math.max(
    (usage.exceededLastMonthAt ?? usage.exceededAt).getTime(),
    rules.limitsFrom.getTime(),
    lapsedAt?.getTime() ?? 0,
  );
  const pausesAt = new Date(start + rules.graceDays * DAY_MS);
  return { ...base, state: now.getTime() >= pausesAt.getTime() ? 'blocked' : 'grace', pausesAt };
}

/** Null when no volume limit applies: limits off, Business, or the billing merchant itself. */
export async function getVolumeStatus(
  db: Queryable,
  config: Config,
  merchant: Merchant,
  now = new Date(),
): Promise<VolumeStatus | null> {
  const { volumeLimitsFrom, volumeGraceDays, volumeCapCents } = config.merchants;
  const plan = effectivePlan(merchant, now);
  if (!volumeLimitsFrom || plan === 'business' || merchant.id === config.billing.merchantId) return null;
  const capCents = volumeCapCents[plan];
  if (capCents === 0n) return null;

  const month = monthStart(now);
  const lastMonth = new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth() - 1, 1));
  const usage = await getVolumeUsage(db, merchant.id, capCents, month, lastMonth);
  const lapsedAt = plan !== merchant.plan ? merchant.planExpiresAt : null;
  return volumeStatus(usage, { capCents, graceDays: volumeGraceDays, limitsFrom: volumeLimitsFrom }, lapsedAt, now);
}
