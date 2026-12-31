export const CLOUDFLARE_BEACON_SRC = "https://static.cloudflareinsights.com/beacon.min.js";

export interface InitAnalyticsOptions {
  token?: string;
  isProd?: boolean;
  hostname?: string;
  doc?: Document;
}

export const isLocalHostname = (hostname: string): boolean => {
  const host = hostname.trim().toLowerCase();
  if (!host) return true;
  if (
    host === "localhost" ||
    host === "127.0.0.1" ||
    host === "::1" ||
    host === "[::1]" ||
    host.endsWith(".local")
  ) {
    return true;
  }

  if (host.startsWith("10.") || host.startsWith("192.168.")) {
    return true;
  }

  const match172 = /^172\.(\d{1,3})\./.exec(host);
  if (match172) {
    const secondOctet = Number(match172[1]);
    if (secondOctet >= 16 && secondOctet <= 31) {
      return true;
    }
  }

  return false;
};

export const initAnalytics = (options: InitAnalyticsOptions = {}): boolean => {
  const rawToken = options.token ?? import.meta.env.REACT_APP_CF_ANALYTICS_TOKEN;
  const token = rawToken?.trim();
  const isProd = options.isProd ?? import.meta.env.PROD;
  const hostname = options.hostname ?? (typeof window !== "undefined" ? window.location.hostname : "");
  const doc = options.doc ?? (typeof document !== "undefined" ? document : undefined);

  if (!token || !isProd || !doc || isLocalHostname(hostname)) {
    return false;
  }

  if (doc.querySelector("script[data-cf-beacon]")) {
    return false;
  }

  const script = doc.createElement("script");
  script.defer = true;
  script.src = CLOUDFLARE_BEACON_SRC;
  script.setAttribute("data-cf-beacon", JSON.stringify({ token, spa: false }));

  const target = doc.head || doc.body || doc.documentElement;
  if (!target) {
    return false;
  }

  target.appendChild(script);
  return true;
};
