import { describe, expect, it } from 'vitest';
import { AppError } from '../../src/errors.js';
import {
  assertPublicWebhookUrl,
  assertResolvesToPublic,
  isPrivateAddress,
  type LookupAll,
} from '../../src/merchants/verifyWebhook.js';

const resolvesTo =
  (...addresses: string[]): LookupAll =>
  async () =>
    addresses.map((address) => ({ address }));

async function codeOf(promise: Promise<unknown>): Promise<string | null> {
  try {
    await promise;
    return null;
  } catch (err) {
    return err instanceof AppError ? err.code : 'not-an-app-error';
  }
}

describe('isPrivateAddress', () => {
  it.each([
    '127.0.0.1',
    '10.1.2.3',
    '172.20.0.1',
    '192.168.1.1',
    '169.254.169.254',
    '100.100.100.200',
    '0.0.0.0',
    '198.18.0.1',
    '224.0.0.1',
    '::1',
    '::',
    '::ffff:127.0.0.1',
    '::ffff:7f00:1',
    '64:ff9b::7f00:1',
    'fd00::1',
    'fe80::1',
  ])('refuses %s', (address) => {
    expect(isPrivateAddress(address)).toBe(true);
  });

  it.each(['93.184.216.34', '1.1.1.1', '2606:4700:4700::1111'])('allows %s', (address) => {
    expect(isPrivateAddress(address)).toBe(false);
  });

  it('treats something that is not an address as private', () => {
    expect(isPrivateAddress('not-an-ip')).toBe(true);
  });
});

describe('assertPublicWebhookUrl', () => {
  it('refuses an IPv4-mapped IPv6 loopback spelled in brackets', () => {
    expect(() => assertPublicWebhookUrl('https://[::ffff:127.0.0.1]/hook', true)).toThrow(AppError);
  });
});

describe('assertResolvesToPublic', () => {
  it('refuses a public-looking name that resolves to loopback', async () => {
    expect(await codeOf(assertResolvesToPublic('https://127.0.0.1.nip.io/hook', resolvesTo('127.0.0.1')))).toBe(
      'INVALID_WEBHOOK_URL',
    );
  });

  it('refuses a name with any private address among its answers', async () => {
    expect(
      await codeOf(assertResolvesToPublic('https://shop.example/hook', resolvesTo('93.184.216.34', '169.254.169.254'))),
    ).toBe('INVALID_WEBHOOK_URL');
  });

  it('allows a name that resolves only to public addresses', async () => {
    expect(await codeOf(assertResolvesToPublic('https://shop.example/hook', resolvesTo('93.184.216.34')))).toBeNull();
  });

  it('checks a literal address without a lookup', async () => {
    const failIfCalled: LookupAll = async () => {
      throw new Error('lookup should not run');
    };
    expect(await codeOf(assertResolvesToPublic('https://169.254.169.254/latest/meta-data/', failIfCalled))).toBe(
      'INVALID_WEBHOOK_URL',
    );
  });

  it('reports a name that does not resolve as unreachable', async () => {
    const fails: LookupAll = async () => {
      throw new Error('ENOTFOUND');
    };
    expect(await codeOf(assertResolvesToPublic('https://nowhere.invalid/hook', fails))).toBe('WEBHOOK_UNREACHABLE');
  });
});
