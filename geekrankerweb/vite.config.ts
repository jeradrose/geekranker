import { defineConfig } from 'vitest/config';
import { loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), ['VITE_', 'REACT_APP_']);
  const rawProxyUrl = env.REACT_APP_BGG_PROXY_URL?.trim();
  let devProxyConfig: Record<string, object> | undefined;

  if (rawProxyUrl) {
    try {
      const parsed = new URL(rawProxyUrl);
      const basePath = parsed.pathname.replace(/\/$/, '');
      const baseParams = new URLSearchParams(parsed.search);

      devProxyConfig = {
        '/__bgg-proxy': {
          target: parsed.origin,
          changeOrigin: true,
          rewrite: (requestPath: string) => {
            const [, rawQuery = ''] = requestPath.split('?');
            const merged = new URLSearchParams(baseParams);
            const incoming = new URLSearchParams(rawQuery);
            incoming.forEach((value, key) => merged.append(key, value));
            const qs = merged.toString();
            return `${basePath}/${qs ? `?${qs}` : ''}`;
          },
          configure: (proxy: { on: (event: string, listener: (proxyReq: { setHeader: (k: string, v: string) => void }) => void) => void }) => {
            proxy.on('proxyReq', (proxyReq) => {
              proxyReq.setHeader('Origin', 'http://localhost:3000');
            });
          },
        },
      };
    } catch {
      // Ignore invalid proxy URL in dev config
    }
  }

  return {
    plugins: [
      react(),
    ],
    envPrefix: ['VITE_', 'REACT_APP_'],
    server: {
      port: 3000,
      ...(devProxyConfig ? { proxy: devProxyConfig } : {}),
    },
    build: {
      outDir: 'build',
    },
    test: {
      globals: true,
      environment: 'jsdom',
      setupFiles: './src/setupTests.ts',
    },
  };
});
