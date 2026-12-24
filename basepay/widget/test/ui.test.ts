// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { messagesFor } from '../src/i18n.js';
import type { SessionView } from '../src/types.js';
import { PaymentWidget } from '../src/ui.js';

const t = messagesFor('en');
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) Safari/604.1';
const ID = '11111111-2222-4333-8444-555555555555';
const NEW_ID = '99999999-2222-4333-8444-555555555555';

const view = (over: Partial<SessionView> = {}): SessionView => ({
  sessionId: ID, merchantId: 'shop', orderRef: 'WC-1-abc', status: 'pending',
  amountUsd: '64.99', amountUsdc: '65.012819', amountUsdcMicro: '65012819', receivedUsdc: '0.000000',
  payToAddress: '0x70997970C51812dc3A010C7d01b50e0d17dc79C8', chainId: 8453,
  token: { address: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913', symbol: 'USDC', decimals: 6 },
  paymentUri: 'ethereum:0x833589', priceUsd: '0.9996', priceStale: false,
  confirmations: 0, confirmationsRequired: 3, createdAt: new Date().toISOString(),
  expiresAt: new Date(Date.now() + 900_000).toISOString(), settledAt: null, transactions: [], onramp: null, ...over,
});

let server: SessionView;
let created: number;
let widgets: PaymentWidget[] = [];

const setUa = (ua: string) => Object.defineProperty(window.navigator, 'userAgent', { value: ua, configurable: true });
const setWallet = (send: () => Promise<unknown>) => {
  const request = vi.fn(async ({ method }: { method: string }) => {
    if (method === 'eth_requestAccounts') return ['0x4B5c71082d027D16d2A146465d66f9EEC11634F6'];
    if (method === 'eth_chainId') return '0x2105';
    return send();
  });
  window.ethereum = { request };
  return () => request.mock.calls.filter(([a]) => a.method === 'eth_sendTransaction').length;
};
const tick = (ms = 0) => vi.advanceTimersByTimeAsync(ms);

async function open(orderRef: string | null = 'WC-1-abc') {
  const target = document.body.appendChild(document.createElement('div'));
  const widget = new PaymentWidget({
    apiBaseUrl: 'https://api.test', merchantId: 'shop', amountUsd: '64.99', orderRef, target,
    pollIntervalMs: 4000, explorerBaseUrl: 'https://basescan.org', locale: 'en',
  });
  widgets.push(widget);
  await widget.mount();
  const root = target.firstElementChild?.shadowRoot as ShadowRoot;
  return {
    target,
    root,
    action: (name: string) => root.querySelector<HTMLButtonElement>(`[data-action="${name}"]`),
    status: () => root.querySelector('[data-el="statusTitle"]')?.textContent,
    detail: () => root.querySelector('[data-el="statusDetail"]')?.textContent,
  };
}

beforeEach(() => {
  vi.useFakeTimers();
  server = view();
  created = 0;
  vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) => {
    if (init?.method === 'POST') {
      created += 1;
      server = view({ sessionId: created === 1 ? ID : NEW_ID });
    }
    return new Response(JSON.stringify(server), { status: 200, headers: { 'content-type': 'application/json' } });
  }));
});

afterEach(() => {
  widgets.forEach((w) => w.destroy());
  widgets = [];
  vi.useRealTimers();
  vi.unstubAllGlobals();
  delete window.ethereum;
  window.sessionStorage.clear();
  window.history.replaceState(null, '', '/');
  document.body.replaceChildren();
  setUa('Mozilla/5.0 (Windows NT 10.0) Chrome/159.0');
});

describe('on a phone without an injected wallet', () => {
  it('offers wallet apps that reopen this very payment', async () => {
    setUa(IPHONE);
    const w = await open();
    const button = w.action('choose-wallet');
    expect(button?.disabled).toBe(false);
    button?.click();
    await tick(9000); // the list survives polling
    const links = [...w.root.querySelectorAll<HTMLAnchorElement>('.wallets a')];
    expect(links.map((a) => a.textContent)).toEqual(['MetaMask', 'Coinbase Wallet', 'OKX Wallet']);
    for (const a of links) expect(decodeURIComponent(decodeURIComponent(a.href))).toContain(`stablecart_session=${ID}`);
  });

  it('puts the wallet button above the QR code', async () => {
    setUa(IPHONE);
    const w = await open();
    const actions = w.root.querySelector('[data-el="actions"]') as HTMLElement;
    const qr = w.root.querySelector('[data-el="qrWrap"]') as HTMLElement;
    expect(actions.compareDocumentPosition(qr) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('gives a shop script that patches the old pay button nothing to patch', async () => {
    setUa(IPHONE);
    expect((await open()).action('pay')).toBeNull();
  });
});

it('shows no dead button on a computer without a wallet', async () => {
  const w = await open();
  expect(w.root.querySelector('.actions button')).toBeNull();
  expect(w.root.querySelector('.hint')?.textContent).toBe(t.noBrowserWallet);
});

describe('paying from a wallet', () => {
  it('keeps an error on screen until the buyer tries again', async () => {
    setWallet(async () => { throw { code: -32000, message: 'insufficient funds' }; });
    const w = await open();
    w.action('pay')?.click();
    await tick(13_000);
    expect(w.status()).toBe(t.notSentTitle);
    expect(w.detail()).toBe(t.wallet['insufficient-funds']);
    expect(w.action('pay')?.disabled).toBe(false);
  });

  it('asks the wallet once, however often the buyer taps while it waits', async () => {
    const sends = setWallet(() => new Promise(() => {}));
    const w = await open();
    w.action('pay')?.click();
    await tick(9000);
    expect(w.action('pay')?.disabled).toBe(true);
    w.action('pay')?.click();
    await tick();
    expect(sends()).toBe(1);
    await tick(120_000); // a prompt the wallet silently dropped
    expect(w.action('pay')?.disabled).toBe(false);
  });

  it('stays locked once the payment is sent, and hides the button when it is seen', async () => {
    const sends = setWallet(async () => '0xabc');
    const w = await open();
    w.action('pay')?.click();
    await tick(130_000);
    expect(w.status()).toBe(t.sentTitle);
    expect(w.action('pay')?.disabled).toBe(true);
    server = view({ status: 'confirming', confirmations: 1 });
    await tick(4000);
    expect(w.status()).toBe(t.confirmingTitle);
    expect(w.action('pay')).toBeNull();
    expect(sends()).toBe(1);
  });

  it('does not unlock when a second prompt is declined after the first was approved', async () => {
    const answers: Array<{ ok: (v: string) => void; no: (e: unknown) => void }> = [];
    setWallet(() => new Promise((ok, no) => answers.push({ ok, no })));
    const w = await open();
    w.action('pay')?.click();
    await tick(121_000);
    w.action('pay')?.click();
    await tick();
    answers[0]?.ok('0xabc');
    await tick();
    answers[1]?.no({ code: 4001 });
    await tick(5000);
    expect(w.status()).toBe(t.sentTitle);
    expect(w.action('pay')?.disabled).toBe(true);
  });

  it('does not replace the button under the finger while nothing changed', async () => {
    setWallet(async () => '0xabc');
    const w = await open();
    const before = w.action('pay');
    await tick(9000);
    expect(w.action('pay')).toBe(before);
  });
});

describe('one order, one payment', () => {
  it('continues the open payment after a reload', async () => {
    await open();
    await open();
    expect(created).toBe(1);
  });

  it('continues it inside the wallet, and reports one already paid there', async () => {
    window.history.replaceState(null, '', `/?stablecart_session=${ID}`);
    await open();
    expect(created).toBe(0);
    server = view({ status: 'paid' });
    const w = await open();
    let settled = '';
    w.target.addEventListener('stablecart:settled', (e) => { settled = (e as CustomEvent).detail.status; });
    await tick(4000);
    expect(w.status()).toBe(t.paidTitle);
    expect(settled).toBe('paid');
  });

  it.each([
    ['another order', { orderRef: 'WC-2-xyz' }],
    ['another amount', { amountUsd: '1.00' }],
    ['another shop', { merchantId: 'evil' }],
    ['an expired quote', { status: 'expired' as const }],
    ['a quote about to expire', { expiresAt: new Date(Date.now() + 30_000).toISOString() }],
  ])('starts fresh instead of continuing %s', async (_name, over) => {
    window.history.replaceState(null, '', `/?stablecart_session=${ID}`);
    server = view(over);
    await open();
    expect(created).toBe(1);
  });

  it('starts fresh when the buyer asks to, and when there is no order to tell apart', async () => {
    const w = await open();
    server = view({ status: 'expired' });
    await tick(4000);
    w.action('restart')?.click();
    await tick();
    expect(created).toBe(2);
    server = view({ orderRef: null });
    await open(null);
    await open(null);
    expect(created).toBe(4);
  });
});
