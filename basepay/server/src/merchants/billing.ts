import type { Config } from '../config.js';
import { getMerchant, setMerchantPlan } from '../db/merchants.js';
import type { Queryable } from '../db/pool.js';
import type { MerchantPlan, Session } from '../db/types.js';
import { logger } from '../logger.js';
import { effectivePlan } from './plans.js';

const DAY_MS = 86_400_000;

export type PaidPlan = Exclude<MerchantPlan, 'free'>;

/** Order ref a plan payment carries: `PRO-{merchantId}` or `BUSINESS-{merchantId}`. */
export const planOrderRef = (plan: PaidPlan, merchantId: string): string => `${plan.toUpperCase()}-${merchantId}`;

/**
 * Plans are paid for with BasePay itself: a session for the billing merchant,
 * order ref `PRO-{merchantId}` or `BUSINESS-{merchantId}`, at least that plan's
 * price. When it settles, the named merchant gets the plan for another period.
 * The money goes to the operator's wallet like any other payment; this only
 * flips the plan.
 *
 * Anyone can open a session for any merchant at any amount, so the amount
 * check is what makes this safe: a one-cent "PRO-" session buys nothing.
 *
 * Time already paid for is never lost. On the same plan it stacks; across plans
 * it is converted by price, and the merchant keeps the higher plan of the two.
 */
export async function applyPlanPayment(db: Queryable, config: Config, session: Session): Promise<boolean> {
  const billing = config.billing;
  if (!billing.merchantId || session.merchantId !== billing.merchantId) return false;
  const match = /^(PRO|BUSINESS)-(.+)$/.exec(session.orderRef ?? '');
  if (!match?.[1] || !match[2]) return false;

  const bought: PaidPlan = match[1] === 'BUSINESS' ? 'business' : 'pro';
  const merchantId = match[2];
  const price: Record<PaidPlan, number> = { pro: billing.proPriceUsdCents, business: billing.businessPriceUsdCents };
  if (session.amountUsdCents < BigInt(price[bought])) {
    logger.warn({ sessionId: session.id, merchantId, bought, amountUsdCents: session.amountUsdCents.toString() }, 'Plan payment below its price; plan unchanged');
    return false;
  }
  const merchant = await getMerchant(db, merchantId);
  if (!merchant) {
    logger.warn({ sessionId: session.id, merchantId, bought }, 'Plan payment for an unknown merchant; plan unchanged');
    return false;
  }

  const now = Date.now();
  const current = effectivePlan(merchant, new Date(now));
  const plan: PaidPlan = current === 'business' ? 'business' : bought;
  // A plan with no expiry (granted by an operator) stays open-ended.
  if (current === plan && merchant.planExpiresAt === null) return true;

  const remainingMs = current !== 'free' && merchant.planExpiresAt ? merchant.planExpiresAt.getTime() - now : 0;
  const worth = (ms: number, from: PaidPlan): number => (ms * price[from]) / price[plan];
  const expiresAt = new Date(
    now + (current === 'free' ? 0 : worth(remainingMs, current)) + worth(billing.proPeriodDays * DAY_MS, bought),
  );
  await setMerchantPlan(db, merchantId, plan, expiresAt);
  logger.info({ merchantId, sessionId: session.id, bought, plan, expiresAt: expiresAt.toISOString() }, 'Plan paid');
  return true;
}
