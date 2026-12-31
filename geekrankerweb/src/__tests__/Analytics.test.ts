import { afterEach, describe, expect, it } from 'vitest';
import { CLOUDFLARE_BEACON_SRC, initAnalytics, isLocalHostname } from '../analytics';

describe('FEAT-10: Cloudflare Web Analytics beacon', () => {
  afterEach(() => {
    document.querySelectorAll('script[data-cf-beacon]').forEach((el) => el.remove());
  });

  it('detects localhost, loopback, .local, and private LAN hostnames', () => {
    expect(isLocalHostname('')).toBe(true);
    expect(isLocalHostname('localhost')).toBe(true);
    expect(isLocalHostname('127.0.0.1')).toBe(true);
    expect(isLocalHostname('::1')).toBe(true);
    expect(isLocalHostname('[::1]')).toBe(true);
    expect(isLocalHostname('mybox.local')).toBe(true);
    expect(isLocalHostname('10.0.0.1')).toBe(true);
    expect(isLocalHostname('192.168.68.101')).toBe(true);
    expect(isLocalHostname('172.16.0.1')).toBe(true);
    expect(isLocalHostname('172.31.255.255')).toBe(true);

    expect(isLocalHostname('172.15.0.1')).toBe(false);
    expect(isLocalHostname('172.32.0.1')).toBe(false);
    expect(isLocalHostname('www.geekranker.com')).toBe(false);
  });

  it('no-ops when token is missing or whitespace', () => {
    expect(initAnalytics({ token: '', isProd: true, hostname: 'www.geekranker.com' })).toBe(false);
    expect(initAnalytics({ token: '   ', isProd: true, hostname: 'www.geekranker.com' })).toBe(false);
    expect(document.querySelectorAll('script[data-cf-beacon]')).toHaveLength(0);
  });

  it('no-ops outside production builds', () => {
    expect(initAnalytics({ token: 'cf-test-token', isProd: false, hostname: 'www.geekranker.com' })).toBe(false);
    expect(document.querySelectorAll('script[data-cf-beacon]')).toHaveLength(0);
  });

  it('no-ops on localhost and LAN hostnames even in production mode', () => {
    const localHosts = ['localhost', '127.0.0.1', '192.168.68.101', '10.0.0.1', '172.16.0.1', 'mybox.local'];
    for (const hostname of localHosts) {
      expect(initAnalytics({ token: 'cf-test-token', isProd: true, hostname })).toBe(false);
    }
    expect(document.querySelectorAll('script[data-cf-beacon]')).toHaveLength(0);
  });

  it('injects the beacon script once in production on public hostnames', () => {
    expect(initAnalytics({ token: '  cf-test-token  ', isProd: true, hostname: 'www.geekranker.com' })).toBe(true);
    expect(initAnalytics({ token: 'cf-test-token', isProd: true, hostname: 'www.geekranker.com' })).toBe(false);

    const scripts = document.querySelectorAll<HTMLScriptElement>('script[data-cf-beacon]');
    expect(scripts).toHaveLength(1);
    expect(scripts[0].defer).toBe(true);
    expect(scripts[0].src).toBe(CLOUDFLARE_BEACON_SRC);
    expect(JSON.parse(scripts[0].getAttribute('data-cf-beacon') || '{}')).toEqual({ token: 'cf-test-token', spa: false });
  });
});
