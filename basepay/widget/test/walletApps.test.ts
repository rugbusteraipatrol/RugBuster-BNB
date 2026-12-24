import { describe, expect, it } from 'vitest';
import { isPhone, SESSION_PARAM, urlWithSession, walletApps } from '../src/walletApps.js';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 Version/27.0 Mobile/15E148 Safari/604.1';
const ANDROID = 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 Chrome/140.0 Mobile Safari/537.36';
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/27.0 Safari/605.1.15';
const PAGE = 'https://shop.example/checkout/order-pay/3242/?pay_for_order=true&key=wc_order_mgNFXXHm';
const ID = '11111111-2222-4333-8444-555555555555';

describe('isPhone', () => {
  it('knows phones, and an iPad that claims to be a Mac', () => {
    expect(isPhone(IPHONE, 5)).toBe(true);
    expect(isPhone(ANDROID, 5)).toBe(true);
    expect(isPhone(MAC, 5)).toBe(true);
    expect(isPhone(MAC, 0)).toBe(false);
  });
});

describe('wallet links', () => {
  const page = urlWithSession(PAGE, ID);

  it('keeps the order key and carries the session', () => {
    const params = new URL(page).searchParams;
    expect(params.get('key')).toBe('wc_order_mgNFXXHm');
    expect(params.get('pay_for_order')).toBe('true');
    expect(params.get(SESSION_PARAM)).toBe(ID);
    expect(new URL(urlWithSession(page, ID)).searchParams.getAll(SESSION_PARAM)).toHaveLength(1);
  });

  it('hands every wallet the exact page address', () => {
    const href = Object.fromEntries(walletApps(page, ANDROID, 5).map((a) => [a.name, a.href]));
    expect(href['MetaMask']).toBe(`https://link.metamask.io/dapp/${page.slice('https://'.length)}`);
    expect(new URL(href['Coinbase Wallet'] ?? '').searchParams.get('cb_url')).toBe(page);
    expect(href['Trust Wallet']).toBe(`trust://open_url?coin_id=60&url=${encodeURIComponent(page)}`);
    const okx = new URL(href['OKX Wallet'] ?? '').searchParams.get('deeplink') ?? '';
    expect(new URL(okx).searchParams.get('dappUrl')).toBe(page);
  });

  it('leaves Trust Wallet out on iOS, where it has no browser', () => {
    expect(walletApps(page, IPHONE, 5).map((a) => a.name)).toEqual(['MetaMask', 'Coinbase Wallet', 'OKX Wallet']);
  });
});
