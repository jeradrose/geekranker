import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ErrorBoundary from '../components/ErrorBoundary';

const ThrowOnRender = ({ shouldThrow }: { shouldThrow: boolean }) => {
  if (shouldThrow) {
    throw new Error('Boom!');
  }
  return <div>App healthy</div>;
};

describe('ErrorBoundary (TECH-11)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('renders children normally when no error occurs', () => {
    render(
      <ErrorBoundary>
        <ThrowOnRender shouldThrow={false} />
      </ErrorBoundary>,
    );

    expect(screen.getByText('App healthy')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('catches render errors and triggers Reload without clearing cache', () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const onReload = vi.fn();
    localStorage.setItem('game-174430', '{"gameId":174430}');

    render(
      <ErrorBoundary onReload={onReload}>
        <ThrowOnRender shouldThrow={true} />
      </ErrorBoundary>,
    );

    expect(errorSpy).toHaveBeenCalled();
    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(screen.getByText('Something went wrong')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /^reload$/i }));
    expect(onReload).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem('game-174430')).toBe('{"gameId":174430}');
  });

  it('clears cached game/user data while preserving user preferences on Clear cache & reload', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const onReload = vi.fn();
    localStorage.setItem('game-174430', '{"gameId":174430}');
    localStorage.setItem('user-alice', '[]');
    localStorage.setItem('savedUsernames', 'alice');
    localStorage.setItem('singleColumnView', 'true');
    localStorage.setItem('gamesPerPage', '50');

    render(
      <ErrorBoundary onReload={onReload}>
        <ThrowOnRender shouldThrow={true} />
      </ErrorBoundary>,
    );

    fireEvent.click(screen.getByRole('button', { name: /clear cache & reload/i }));
    expect(onReload).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem('game-174430')).toBeNull();
    expect(localStorage.getItem('user-alice')).toBeNull();
    expect(localStorage.getItem('savedUsernames')).toBe('alice');
    expect(localStorage.getItem('singleColumnView')).toBe('true');
    expect(localStorage.getItem('gamesPerPage')).toBe('50');
  });
});
