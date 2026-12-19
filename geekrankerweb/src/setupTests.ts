import '@testing-library/jest-dom/vitest';
import { afterEach } from 'vitest';
import { resetBrowserState } from './__tests__/testUtils';

afterEach(() => {
  resetBrowserState();
});
