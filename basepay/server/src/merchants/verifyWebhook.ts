import { randomUUID } from 'node:crypto';
import { lookup } from 'node:dns/promises';
import { BlockList, isIP } from 'node:net';
import { badRequest } from '../errors.js';
import { logger } from '../logger.js';
import { signatureHeaderValue, signedHeaders } from '../webhooks/signature.js';

export type FetchLike = (input: string, init: RequestInit) => Promise<Response>;

const CHALLENGE_TIMEOUT_MS = 10_000;

/**
 * Hosts a self-registering merchant may not point a webhook at. The challenge
 * below makes this service POST to a URL the caller chose, so the usual SSRF
 * targets are refused up front. Production also insists on https.
 */
export function assertPublicWebhookUrl(raw: string, production: boolean): URL {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw badRequest('INVALID_WEBHOOK_URL', 'webhookUrl must be an absolute URL');
  }
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && !production)) {
    throw badRequest('INVALID_WEBHOOK_URL', 'webhookUrl must use https');
  }
  if (url.username || url.password) {
    throw badRequest('INVALID_WEBHOOK_URL', 'webhookUrl must not contain credentials');
  }
  const host = url.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (production && isPrivateHost(host)) {
    throw badRequest('INVALID_WEBHOOK_URL', 'webhookUrl must be publicly reachable');
  }
  return url;
}

function isPrivateHost(host: string): boolean {
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal')) {
    return true;
  }
  return isIP(host) !== 0 && isPrivateAddress(host);
}

/**
 * Address ranges a webhook may never reach: loopback, private, link-local
 * (cloud metadata at 169.254.169.254), carrier-grade NAT, benchmarking,
 * multicast and reserved space. IPv4-mapped and NAT64 IPv6 are refused whole,
 * since they are another spelling of an IPv4 address and no real webhook
 * receiver is published that way.
 */
// Two lists: BlockList matches an IPv4 address against IPv4-mapped IPv6 rules
// too, so ::ffff:0:0/96 in a shared list would refuse every IPv4 address.
const NON_PUBLIC_V4 = (() => {
  const list = new BlockList();
  for (const [net, prefix] of [
    ['0.0.0.0', 8],
    ['10.0.0.0', 8],
    ['100.64.0.0', 10],
    ['127.0.0.0', 8],
    ['169.254.0.0', 16],
    ['172.16.0.0', 12],
    ['192.0.0.0', 24],
    ['192.168.0.0', 16],
    ['198.18.0.0', 15],
    ['224.0.0.0', 4],
    ['240.0.0.0', 4],
  ] as const) {
    list.addSubnet(net, prefix, 'ipv4');
  }
  return list;
})();

const NON_PUBLIC_V6 = (() => {
  const list = new BlockList();
  for (const [net, prefix] of [
    ['::', 128],
    ['::1', 128],
    ['::ffff:0:0', 96],
    ['64:ff9b::', 96],
    ['fc00::', 7],
    ['fe80::', 10],
    ['ff00::', 8],
  ] as const) {
    list.addSubnet(net, prefix, 'ipv6');
  }
  return list;
})();

export function isPrivateAddress(address: string): boolean {
  const version = isIP(address);
  if (version === 4) return NON_PUBLIC_V4.check(address, 'ipv4');
  if (version === 6) return NON_PUBLIC_V6.check(address, 'ipv6');
  return true;
}

export type LookupAll = (hostname: string) => Promise<Array<{ address: string }>>;

const defaultLookup: LookupAll = (hostname) => lookup(hostname, { all: true, verbatim: true });

/**
 * Refuses a URL whose host resolves to a non-public address. The name check in
 * `assertPublicWebhookUrl` only sees the spelling, so a name such as
 * 127.0.0.1.nip.io, or any domain the caller controls, could still point this
 * service at itself or at the cloud metadata endpoint; on 2026-11-06 someone
 * tried exactly that. A name that changes its answer between this check and
 * the request is not covered; that needs pinning the connection to the checked
 * address.
 */
export async function assertResolvesToPublic(rawUrl: string, lookupAll: LookupAll = defaultLookup): Promise<void> {
  const host = new URL(rawUrl).hostname.replace(/^\[|\]$/g, '');
  let addresses: Array<{ address: string }>;
  try {
    addresses = isIP(host) ? [{ address: host }] : await lookupAll(host);
  } catch {
    throw badRequest('WEBHOOK_UNREACHABLE', 'Could not resolve the webhookUrl host.');
  }
  if (addresses.length === 0 || addresses.some((a) => isPrivateAddress(a.address))) {
    throw badRequest('INVALID_WEBHOOK_URL', 'webhookUrl must be publicly reachable');
  }
}

/**
 * Proves the registrant controls the webhook endpoint and that it verifies
 * signatures: we POST a signed `merchant.verify` event carrying a random
 * challenge, and the endpoint must answer 2xx with the same challenge in its
 * body. Only the holder of `webhookSecret` can validate what we sent, so an
 * echo is proof of both reachability and possession.
 */
export async function verifyWebhookEndpoint(
  url: string,
  webhookSecret: string,
  fetchImpl: FetchLike = (input, init) => fetch(input, init),
): Promise<void> {
  const challenge = randomUUID();
  const deliveryId = randomUUID();
  const body = JSON.stringify({
    id: deliveryId,
    type: 'merchant.verify',
    createdAt: new Date().toISOString(),
    data: { challenge },
  });
  const timestamp = Math.floor(Date.now() / 1000);

  let response: Response;
  try {
    response = await fetchImpl(url, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'user-agent': 'BasePay-Webhooks/1.0',
        ...signedHeaders(signatureHeaderValue(webhookSecret, timestamp, body), timestamp, 'merchant.verify', deliveryId),
      },
      body,
      redirect: 'manual',
      signal: AbortSignal.timeout(CHALLENGE_TIMEOUT_MS),
    });
  } catch (err) {
    logger.info({ err: (err as Error).message }, 'webhook verification request failed');
    throw badRequest('WEBHOOK_UNREACHABLE', 'Could not reach webhookUrl. Check that the site is public and try again.');
  }

  if (response.status < 200 || response.status >= 300) {
    throw badRequest('WEBHOOK_REJECTED', `webhookUrl answered HTTP ${response.status} to the verification event`);
  }

  const text = (await response.text()).slice(0, 4096);
  let echoed: unknown = null;
  try {
    echoed = (JSON.parse(text) as { challenge?: unknown }).challenge;
  } catch {
    echoed = text.trim();
  }
  if (echoed !== challenge) {
    throw badRequest(
      'WEBHOOK_CHALLENGE_MISMATCH',
      'webhookUrl did not echo the verification challenge. Its signature check or response is wrong.',
    );
  }
}
