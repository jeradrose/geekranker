import { vi } from 'vitest';

export const setUrlSearch = (search: string): void => {
  const normalized = search ? (search.startsWith('?') ? search : `?${search}`) : '';
  window.history.replaceState({}, '', `/${normalized}`);
};

export const mockClipboard = () => {
  const writeText = vi.fn<(data: string) => Promise<void>>().mockResolvedValue(undefined);
  Object.defineProperty(navigator, 'clipboard', {
    value: { writeText },
    writable: true,
    configurable: true,
  });
  return { writeText };
};

export const mockObjectUrl = () => {
  const createObjectURL = vi.fn<(obj: Blob | MediaSource) => string>(() => 'blob:mock-url');
  const revokeObjectURL = vi.fn<(url: string) => void>();
  Object.defineProperty(URL, 'createObjectURL', {
    value: createObjectURL,
    writable: true,
    configurable: true,
  });
  Object.defineProperty(URL, 'revokeObjectURL', {
    value: revokeObjectURL,
    writable: true,
    configurable: true,
  });
  return { createObjectURL, revokeObjectURL };
};

export const resetBrowserState = (): void => {
  localStorage.clear();
  window.history.replaceState({}, '', '/');
  vi.restoreAllMocks();
};
