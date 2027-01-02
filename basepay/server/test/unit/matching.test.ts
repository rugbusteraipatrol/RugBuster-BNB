import { describe, expect, it } from 'vitest';
import {
  coversQuote,
  matchTransfer,
  quoteWindow,
  ratioToScaled,
  roundingTolerance,
  type MatchableSession,
  type MatchOptions,
} from '../../src/sessions/matching.js';

const OPTIONS: MatchOptions = {
  acceptRounded: true,
  underpayMinRatioScaled: ratioToScaled(0.5),
  overpayMaxRatioScaled: ratioToScaled(1.1),
};

const session = (id: string, amountUsdc: bigint, toleranceEligible = true): MatchableSession => ({
  id,
  amountUsdc,
  toleranceEligible,
});

const QUOTE = 45_000_000n;

describe('matchTransfer', () => {
  it('matches the exact quoted amount', () => {
    const result = matchTransfer(QUOTE, [session('a', QUOTE)], OPTIONS);
    expect(result.kind).toBe('exact');
    expect(result.kind === 'exact' && result.session.id).toBe('a');
  });

  it('picks the right session out of neighbours one micro-unit apart', () => {
    const candidates = [
      session('a', QUOTE),
      session('b', QUOTE + 1n),
      session('c', QUOTE + 2n),
    ];
    for (const [offset, id] of [[0n, 'a'], [1n, 'b'], [2n, 'c']] as const) {
      const result = matchTransfer(QUOTE + offset, candidates, OPTIONS);
      expect(result.kind).toBe('exact');
      expect(result.kind === 'exact' && result.session.id).toBe(id);
    }
  });

  it('prefers an exact match over a tolerated one, even when both exist', () => {
    const candidates = [session('close', QUOTE + 1n), session('exact', QUOTE)];
    const result = matchTransfer(QUOTE, candidates, OPTIONS);
    expect(result.kind).toBe('exact');
    expect(result.kind === 'exact' && result.session.id).toBe('exact');
  });

  it('reports an underpayment with its shortfall', () => {
    const result = matchTransfer(40_000_000n, [session('a', QUOTE)], OPTIONS);
    expect(result.kind).toBe('underpaid');
    expect(result.kind === 'underpaid' && result.shortfall).toBe(5_000_000n);
  });

  it('reports an overpayment with its excess', () => {
    const result = matchTransfer(46_000_000n, [session('a', QUOTE)], OPTIONS);
    expect(result.kind).toBe('overpaid');
    expect(result.kind === 'overpaid' && result.excess).toBe(1_000_000n);
  });

  it('refuses to guess when two open sessions could both be meant', () => {
    const result = matchTransfer(46_000_000n, [session('a', QUOTE), session('b', QUOTE + 100n)], OPTIONS);
    expect(result.kind).toBe('unmatched');
    expect(result.kind === 'unmatched' && result.reason).toBe('ambiguous');
    expect(result.kind === 'unmatched' && result.candidateIds.sort()).toEqual(['a', 'b']);
  });

  it('leaves money unattributed rather than wrong when nothing is close', () => {
    const result = matchTransfer(1_000_000n, [session('a', QUOTE)], OPTIONS);
    expect(result.kind).toBe('unmatched');
    expect(result.kind === 'unmatched' && result.reason).toBe('no-candidates');
  });

  it('rejects an overpayment beyond the tolerance', () => {
    // 10% over is the configured ceiling.
    expect(matchTransfer(49_500_000n, [session('a', QUOTE)], OPTIONS).kind).toBe('overpaid');
    expect(matchTransfer(49_500_001n, [session('a', QUOTE)], OPTIONS).kind).toBe('unmatched');
  });

  it('rejects an underpayment beyond the tolerance', () => {
    expect(matchTransfer(22_500_000n, [session('a', QUOTE)], OPTIONS).kind).toBe('underpaid');
    expect(matchTransfer(22_499_999n, [session('a', QUOTE)], OPTIONS).kind).toBe('unmatched');
  });

  it('does not apply tolerance to a session whose exact transfer was already seen', () => {
    const confirming = session('a', QUOTE, false);
    // A near-miss transfer must not attach to it...
    expect(matchTransfer(46_000_000n, [confirming], OPTIONS).kind).toBe('unmatched');
    // ...but a second exact transfer still belongs to it.
    expect(matchTransfer(QUOTE, [confirming], OPTIONS).kind).toBe('exact');
  });

  it('has no candidates to match against when the address has no open sessions', () => {
    const result = matchTransfer(QUOTE, [], OPTIONS);
    expect(result.kind).toBe('unmatched');
    expect(result.kind === 'unmatched' && result.reason).toBe('no-candidates');
  });

  it('disables both tolerance paths when the ratios say so', () => {
    const strict: MatchOptions = { acceptRounded: true, underpayMinRatioScaled: ratioToScaled(1), overpayMaxRatioScaled: ratioToScaled(1) };
    expect(matchTransfer(QUOTE, [session('a', QUOTE)], strict).kind).toBe('exact');
    expect(matchTransfer(QUOTE - 1n, [session('a', QUOTE)], strict).kind).toBe('unmatched');
    expect(matchTransfer(QUOTE + 1n, [session('a', QUOTE)], strict).kind).toBe('unmatched');
  });
});

describe('rounded payments', () => {
  // The real case: a $27 order quoted 27.010561, the buyer sent 27.
  const REAL_QUOTE = 27_010_561n;

  it('accepts 27 USDC for a 27.010561 quote', () => {
    const result = matchTransfer(27_000_000n, [session('a', REAL_QUOTE)], OPTIONS);
    expect(result).toMatchObject({ kind: 'rounded', shortfall: 10_561n });
  });

  it('draws the line at 0.1% of the quote', () => {
    const limit = roundingTolerance(REAL_QUOTE);
    expect(limit).toBe(27_010n);
    expect(matchTransfer(REAL_QUOTE - limit, [session('a', REAL_QUOTE)], OPTIONS).kind).toBe('rounded');
    expect(matchTransfer(REAL_QUOTE - limit - 1n, [session('a', REAL_QUOTE)], OPTIONS).kind).toBe('underpaid');
  });

  it('keeps the allowance small for tiny and for huge orders', () => {
    expect(roundingTolerance(10_000n)).toBe(100n); // $0.01: 1% of it
    expect(roundingTolerance(5_000_000n)).toBe(10_000n); // $5: a cent
    expect(roundingTolerance(100_000_000_000n)).toBe(1_000_000n); // $100,000: 1 USDC
  });

  it('picks the close quote while a very different checkout is open', () => {
    const result = matchTransfer(27_000_000n, [session('other', 40_000_000n), session('a', REAL_QUOTE)], OPTIONS);
    expect(result.kind === 'rounded' && result.session.id).toBe('a');
  });

  it('does not guess between two close quotes, on either side', () => {
    const above = [session('a', REAL_QUOTE), session('b', REAL_QUOTE + 1n)];
    expect(matchTransfer(27_000_000n, above, OPTIONS)).toMatchObject({ kind: 'unmatched', reason: 'ambiguous' });
    const around = [session('a', REAL_QUOTE), session('b', 27_005_000n)];
    expect(matchTransfer(27_008_000n, around, OPTIONS)).toMatchObject({ kind: 'unmatched', reason: 'ambiguous' });
  });

  it('can be switched off', () => {
    const off = { ...OPTIONS, acceptRounded: false };
    expect(matchTransfer(27_000_000n, [session('a', REAL_QUOTE)], off).kind).toBe('underpaid');
    expect(coversQuote(27_000_000n, REAL_QUOTE, false)).toBe(false);
    expect(coversQuote(27_000_000n, REAL_QUOTE, true)).toBe(true);
  });
});

describe('quoteWindow', () => {
  it('spans every quote the value could belong to', () => {
    const { minQuote, maxQuote } = quoteWindow(QUOTE, OPTIONS);
    // A quote of 90 USDC would make this a 50% underpayment: still in range.
    expect(maxQuote).toBe(90_000_000n);
    // A quote below ~40.909 would make this more than a 10% overpayment.
    expect(minQuote).toBe(40_909_091n);
  });

  it('contains every quote the matcher would actually tolerate', () => {
    const value = 45_000_000n;
    const { minQuote, maxQuote } = quoteWindow(value, OPTIONS);
    for (const quote of [minQuote, minQuote + 1n, value, maxQuote - 1n, maxQuote]) {
      const result = matchTransfer(value, [session('a', quote)], OPTIONS);
      expect(result.kind, `quote ${quote}`).not.toBe('unmatched');
    }
    for (const quote of [minQuote - 1n, maxQuote + 1n]) {
      const result = matchTransfer(value, [session('a', quote)], OPTIONS);
      expect(result.kind, `quote ${quote}`).toBe('unmatched');
    }
  });
});

describe('ratioToScaled', () => {
  it('scales without floating point drift', () => {
    expect(ratioToScaled(1)).toBe(1_000_000n);
    expect(ratioToScaled(0.5)).toBe(500_000n);
    expect(ratioToScaled(1.1)).toBe(1_100_000n);
    expect(ratioToScaled(0)).toBe(0n);
  });

  it('rejects a nonsense ratio', () => {
    expect(() => ratioToScaled(-1)).toThrow();
    expect(() => ratioToScaled(Number.NaN)).toThrow();
  });
});
