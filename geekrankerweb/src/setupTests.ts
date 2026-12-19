import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, vi } from 'vitest';
import { DEFAULT_VIEWPORT_WIDTH, resetBrowserState, setViewportWidth } from './__tests__/testUtils';

beforeEach(() => {
  vi.stubEnv('REACT_APP_BGG_TOKEN', '');
  vi.stubEnv('REACT_APP_BGG_PROXY_URL', '');
  setViewportWidth(DEFAULT_VIEWPORT_WIDTH);
});

afterEach(() => {
  resetBrowserState();
});
