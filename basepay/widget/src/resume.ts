import type { SessionView, WidgetOptions } from './types.js';
import { SESSION_PARAM } from './walletApps.js';

/**
 * Picking up a payment that is already open: after a reload, or after the page
 * was reopened inside a wallet app. One order then keeps one quote, instead of
 * several near-identical ones that a rounded payment could not be told between.
 */

/** Less time than this left on a quote and a fresh one serves the buyer better. */
const MIN_REMAINING_MS = 120_000;
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

type Purchase = Pick<WidgetOptions, 'merchantId' | 'amountUsd' | 'orderRef'>;

const storageKey = (p: Purchase): string => `stablecart:${p.merchantId}:${p.orderRef}:${p.amountUsd}`;

const sameAmount = (a: string, b: string): boolean => Math.abs(Number(a) - Number(b)) < 0.005;

/** Without an order ref two purchases look the same, so nothing is remembered. */
export function rememberSession(p: Purchase, sessionId: string): void {
  if (!p.orderRef) return;
  try {
    window.sessionStorage.setItem(storageKey(p), sessionId);
  } catch {
    // Storage can be blocked; the only loss is a fresh quote after a reload.
  }
}

function rememberedSession(p: Purchase): string | null {
  if (!p.orderRef) return null;
  try {
    return window.sessionStorage.getItem(storageKey(p));
  } catch {
    return null;
  }
}

export function canResume(session: SessionView, p: Purchase, fromUrl: boolean, now = Date.now()): boolean {
  if (session.merchantId !== p.merchantId || session.orderRef !== p.orderRef) return false;
  if (!sameAmount(session.amountUsd, p.amountUsd)) return false;
  if (session.status === 'confirming') return true;
  // Paid in the other browser: say so. From storage it could be an earlier purchase.
  if (session.status === 'paid') return fromUrl;
  return session.status === 'pending' && new Date(session.expiresAt).getTime() - now > MIN_REMAINING_MS;
}

/** The session to continue, or null when a new one should be created. */
export async function findOpenSession(
  p: Purchase,
  fetchSession: (id: string) => Promise<SessionView>,
): Promise<SessionView | null> {
  const linked = new URLSearchParams(window.location.search).get(SESSION_PARAM);
  for (const [id, fromUrl] of [[linked, true], [rememberedSession(p), false]] as const) {
    if (!id || !UUID.test(id)) continue;
    try {
      const session = await fetchSession(id);
      if (canResume(session, p, fromUrl)) return session;
    } catch {
      // Gone or unreachable: fall through to a new session, which reports real errors.
    }
  }
  return null;
}
