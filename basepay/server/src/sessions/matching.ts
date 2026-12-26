/**
 * Attribution: deciding which open session (if any) an observed USDC transfer
 * belongs to. Pure, so it can be tested exhaustively — this is the single place
 * where a bug silently sends a buyer's money into the void.
 *
 * The primary key is the exact amount. Every open session of a merchant is
 * quoted a distinct micro-USDC amount, so `(to, value)` identifies a session.
 *
 * The tolerance paths exist because a wallet pays the exact quote but a fiat
 * on-ramp does not: it delivers roughly the requested amount, minus fees or
 * rounded to its own precision. Those paths only ever fire when exactly one open
 * session could plausibly be meant. Ambiguity is never guessed — an ambiguous
 * transfer is recorded unmatched and surfaced to the operator instead.
 *
 * A buyer may also type a rounded amount: 27 USDC for a 27.010561 quote. That is
 * a payment, not an underpayment, so a transfer within `roundingTolerance` of
 * its quote settles the session.
 */

/** Ratios are held as integers scaled by RATIO_SCALE so no float touches an amount. */
export const RATIO_SCALE = 1_000_000n;

export interface MatchableSession {
  id: string;
  amountUsdc: bigint;
  /**
   * Whether the near-miss paths may attribute to this session. The watcher sets
   * it only for `pending` sessions: once a session is `confirming`, its exact
   * transfer has already been seen and a second, differently-sized transfer is
   * far more likely to be someone else's money than a correction to this one.
   * Defaults to true so callers that do not care can ignore it.
   */
  toleranceEligible?: boolean;
}

export interface MatchOptions {
  /** Whether a transfer short by no more than `roundingTolerance` settles in full. */
  acceptRounded: boolean;
  /** A transfer below the quote attributes only if value >= quote * this. */
  underpayMinRatioScaled: bigint;
  /** A transfer above the quote attributes only if value <= quote * this. */
  overpayMaxRatioScaled: bigint;
}

export type MatchResult<S extends MatchableSession> =
  | { kind: 'exact'; session: S }
  | { kind: 'rounded'; session: S; shortfall: bigint }
  | { kind: 'underpaid'; session: S; shortfall: bigint }
  | { kind: 'overpaid'; session: S; excess: bigint }
  | { kind: 'unmatched'; reason: 'no-candidates' | 'ambiguous'; candidateIds: string[] };

export function ratioToScaled(ratio: number): bigint {
  if (!Number.isFinite(ratio) || ratio < 0) throw new Error('ratio must be a non-negative finite number');
  return BigInt(Math.round(ratio * Number(RATIO_SCALE)));
}

const ONE_CENT = 10_000n;
const ONE_USDC = 1_000_000n;

/**
 * How far below its quote (micro-USDC) a transfer may fall and still count as
 * paid: 0.1% of the quote, which covers the gap between a dollar price and its
 * USDC quote. At least a cent so small orders work, but never above 1% of the
 * quote, so a tiny order cannot be had for nothing, and never above 1 USDC.
 */
export function roundingTolerance(quote: bigint): bigint {
  const wanted = max(quote / 1000n, ONE_CENT);
  return min(min(wanted, quote / 100n), ONE_USDC);
}

/** Whether `received` pays `quote` in full, allowing for rounding when enabled. */
export function coversQuote(received: bigint, quote: bigint, acceptRounded: boolean): boolean {
  return received >= quote - (acceptRounded ? roundingTolerance(quote) : 0n);
}

/**
 * The range of quotes a transfer of `value` could possibly belong to. Used to
 * bound the candidate query; the decision itself is made by `matchTransfer`.
 *
 *   value >= quote * underpayMin   =>  quote <= value / underpayMin
 *   value <= quote * overpayMax    =>  quote >= value / overpayMax
 */
export function quoteWindow(value: bigint, options: MatchOptions): { minQuote: bigint; maxQuote: bigint } {
  const minQuote =
    options.overpayMaxRatioScaled === 0n
      ? value
      : ceilDiv(value * RATIO_SCALE, options.overpayMaxRatioScaled);
  const maxQuote =
    options.underpayMinRatioScaled === 0n
      ? // No lower bound configured: any quote at or above the value is a candidate.
        value * RATIO_SCALE
      : (value * RATIO_SCALE) / options.underpayMinRatioScaled;
  return { minQuote, maxQuote };
}

/**
 * @param value      micro-USDC actually transferred
 * @param candidates open sessions for the receiving address (any quote)
 */
export function matchTransfer<S extends MatchableSession>(
  value: bigint,
  candidates: readonly S[],
  options: MatchOptions,
): MatchResult<S> {
  const exact = candidates.filter((c) => c.amountUsdc === value);
  // The open-amount reservation makes >1 exact match impossible per merchant; if
  // two merchants somehow share an address, the oldest session still wins
  // deterministically rather than the transfer going unattributed.
  if (exact[0]) return { kind: 'exact', session: exact[0] };

  const tolerated = candidates.filter(
    (c) => c.toleranceEligible !== false && withinTolerance(value, c.amountUsdc, options),
  );
  if (tolerated.length === 0) {
    return { kind: 'unmatched', reason: 'no-candidates', candidateIds: [] };
  }
  // A transfer a hair away from one quote is meant for it, even while a very
  // different checkout is open. Both directions count, so a transfer that falls
  // between two neighbouring quotes stays ambiguous.
  const close = options.acceptRounded
    ? tolerated.filter((c) => distance(value, c.amountUsdc) <= roundingTolerance(c.amountUsdc))
    : [];
  const meant = close.length > 0 ? close : tolerated;
  if (meant.length > 1) {
    return { kind: 'unmatched', reason: 'ambiguous', candidateIds: meant.map((c) => c.id) };
  }

  const session = meant[0] as S;
  if (value > session.amountUsdc) return { kind: 'overpaid', session, excess: value - session.amountUsdc };
  const shortfall = session.amountUsdc - value;
  return coversQuote(value, session.amountUsdc, options.acceptRounded)
    ? { kind: 'rounded', session, shortfall }
    : { kind: 'underpaid', session, shortfall };
}

function withinTolerance(value: bigint, quote: bigint, options: MatchOptions): boolean {
  if (value === quote) return true;
  if (value < quote) {
    if (options.underpayMinRatioScaled === 0n) return true;
    return value * RATIO_SCALE >= quote * options.underpayMinRatioScaled;
  }
  if (options.overpayMaxRatioScaled <= RATIO_SCALE) return false;
  return value * RATIO_SCALE <= quote * options.overpayMaxRatioScaled;
}

const min = (a: bigint, b: bigint): bigint => (a < b ? a : b);
const max = (a: bigint, b: bigint): bigint => (a > b ? a : b);
const distance = (a: bigint, b: bigint): bigint => (a > b ? a - b : b - a);

function ceilDiv(a: bigint, b: bigint): bigint {
  return (a + b - 1n) / b;
}
