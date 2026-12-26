/**
 * Paying from a phone. A phone browser has no injected wallet, and a QR code on
 * the screen you are holding cannot be scanned, so the way to pay is to reopen
 * this page inside the wallet app's own browser, where a wallet is present.
 */

export interface WalletApp {
  name: string;
  href: string;
}

/** Query parameter that carries the open session into the wallet's browser. */
export const SESSION_PARAM = 'stablecart_session';

const isIos = (ua: string, touchPoints: number): boolean =>
  // iPadOS reports itself as a Mac; touch is what gives it away.
  /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && touchPoints > 1);

export function isPhone(ua = navigator.userAgent, touchPoints = navigator.maxTouchPoints): boolean {
  return /Android/i.test(ua) || isIos(ua, touchPoints);
}

/** The page's URL with the session attached, so both browsers follow one payment. */
export function urlWithSession(pageUrl: string, sessionId: string): string {
  const url = new URL(pageUrl);
  url.searchParams.set(SESSION_PARAM, sessionId);
  return url.toString();
}

/** Links that open `pageUrl` inside each wallet, in the formats the wallets document. */
export function walletApps(
  pageUrl: string,
  ua = navigator.userAgent,
  touchPoints = navigator.maxTouchPoints,
): WalletApp[] {
  const encoded = encodeURIComponent(pageUrl);
  const okx = encodeURIComponent(`okx://wallet/dapp/url?dappUrl=${encoded}`);
  const apps: WalletApp[] = [
    { name: 'MetaMask', href: `https://link.metamask.io/dapp/${pageUrl.replace(/^https?:\/\//, '')}` },
    { name: 'Coinbase Wallet', href: `https://go.cb-w.com/dapp?cb_url=${encoded}` },
    { name: 'OKX Wallet', href: `https://web3.okx.com/download?deeplink=${okx}` },
  ];
  // Trust Wallet has no in-app browser on iOS. Its https link host now redirects
  // everything to the home page, so only the app's own scheme opens the wallet.
  if (!isIos(ua, touchPoints)) {
    apps.push({ name: 'Trust Wallet', href: `trust://open_url?coin_id=60&url=${encoded}` });
  }
  return apps;
}
