import { afterEach, expect, test, vi } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthReady, resolveClerkPublishableKey } from './auth';

const auth = vi.hoisted(() => ({ isLoaded: false, status: 'loading' }));
vi.mock('@clerk/react', () => ({
  ClerkProvider: ({ children }: { children: unknown }) => children,
  SignIn: () => null,
  SignUp: () => null,
  useUser: () => ({ isLoaded: auth.isLoaded, user: null }),
  useClerk: () => ({ status: auth.status }),
}));
vi.mock('@/components/feedback-help', () => ({ FeedbackHelpSheet: () => null }));
vi.mock('./i18n', () => ({ useLanguage: () => ({ language: 'en', t: (text: string) => text }) }));

function renderStartup() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const view = () => <QueryClientProvider client={client}><AuthReady><div>Account content</div></AuthReady></QueryClientProvider>;
  return { ...render(view()), view };
}

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  auth.isLoaded = false;
  auth.status = 'loading';
});

test('uses the configured Clerk instance for both live and development keys', () => {
  expect(resolveClerkPublishableKey('swatch-beauty-one.vercel.app', ' pk_live_existing ')).toBe('pk_live_existing');
  expect(resolveClerkPublishableKey('example.com', 'pk_test_existing')).toBe('pk_test_existing');
});

test('does not invent a Clerk hostname on Vercel and preserves managed Replit hosting', () => {
  expect(resolveClerkPublishableKey('swatch-beauty-one.vercel.app')).toBeUndefined();
  expect(resolveClerkPublishableKey('swatch-beauty-one.vercel.app', ' ')).toBeUndefined();
  expect(resolveClerkPublishableKey('swatch.replit.app')).toMatch(/^pk_live_/);
});

test('stops waiting after 15 seconds and keeps account content hidden', () => {
  vi.useFakeTimers();
  renderStartup();
  expect(screen.getByRole('status').textContent).toContain('Loading Swatch');
  act(() => vi.advanceTimersByTime(15_000));
  expect(screen.getByRole('alert').textContent).toContain('Swatch couldn’t load');
  expect(screen.queryByText('Account content')).toBeNull();
});

test('shows a Clerk failure immediately', () => {
  auth.status = 'error';
  renderStartup();
  expect(screen.getByRole('alert').textContent).toContain('Swatch couldn’t load');
  expect(screen.queryByText('Account content')).toBeNull();
});

test('recovers when Clerk finishes loading after the timeout', () => {
  vi.useFakeTimers();
  const { rerender, view } = renderStartup();
  act(() => vi.advanceTimersByTime(15_000));
  auth.isLoaded = true;
  auth.status = 'ready';
  rerender(view());
  expect(screen.getByText('Account content')).toBeTruthy();
  expect(screen.queryByRole('alert')).toBeNull();
  act(() => vi.advanceTimersByTime(15_000));
  expect(screen.getByText('Account content')).toBeTruthy();
});
