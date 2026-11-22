import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import MemberReportsPage, { MySubmittedMemberReportsPage } from './member-reports';

const { state } = vi.hoisted(() => ({
  state: {
    access: {
      data: { canReview: true },
      isPending: false,
      isError: false,
      refetch: vi.fn(),
    },
    reports: {
      data: [{
        id: 'report-1',
        status: 'open',
        memberId: 'target-member',
        memberName: 'Target Member',
        memberHandle: 'target',
        memberAvatar: '',
        reason: 'harassment',
        details: 'Private reviewer-only details.',
        createdAt: '2026-01-01T00:00:00.000Z',
        resolutionNote: '',
      }],
      isPending: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    },
    resolution: {
      isPending: false,
      isError: false,
      isSuccess: false,
      error: null as Error | null,
      mutate: vi.fn(),
      reset: vi.fn(),
    },
    myReports: {
      data: [{
        id: 'own-report-1',
        status: 'resolved',
        reason: 'harassment',
        details: 'My private report details.',
        createdAt: '2026-01-01T00:00:00.000Z',
        resolvedAt: '2026-01-02T00:00:00.000Z',
        resolutionNote: 'Reviewed and addressed.',
      }],
      isPending: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    },
    withdrawal: {
      isPending: false,
      isError: false,
      error: null as Error | null,
      mutate: vi.fn(),
    },
    user: { id: 'reporter-1' },
  },
}));

vi.mock('@workspace/api-client-react', () => ({
  getGetProductReviewAccessQueryKey: () => ['review-access'],
  getListMemberProfileReportsQueryKey: () => ['member-reports'],
  useGetProductReviewAccess: () => state.access,
  useListMemberProfileReports: () => state.reports,
  getListMyMemberProfileReportsQueryKey: () => ['my-member-reports'],
  useListMyMemberProfileReports: () => state.myReports,
  useResolveMemberProfileReport: () => state.resolution,
  useWithdrawMyMemberProfileReport: () => state.withdrawal,
}));

vi.mock('@clerk/react', () => ({
  useUser: () => ({ user: state.user }),
}));

vi.mock('wouter', () => ({
  Link: ({ href, children, ...props }: { href: string; children: React.ReactNode }) =>
    <a href={href} {...props}>{children}</a>,
}));

vi.mock('@/lib/i18n', () => ({
  Localized: ({ children }: { children: React.ReactNode }) => children,
}));

vi.mock('@/components/kit', () => ({
  Avatar: () => <span aria-hidden="true" />,
  BackBar: ({ title }: { title: string }) => <div>{title}</div>,
  Btn: (props: React.ButtonHTMLAttributes<HTMLButtonElement>) => <button {...props} />,
  Chip: ({ children, active, onClick, testId }: {
    children: React.ReactNode;
    active: boolean;
    onClick: () => void;
    testId: string;
  }) => <button aria-pressed={active} onClick={onClick} data-testid={testId}>{children}</button>,
  Empty: ({ title, line, action }: { title: string; line?: string; action?: React.ReactNode }) =>
    <div><p>{title}</p>{line && <p>{line}</p>}{action}</div>,
  Eyebrow: ({ children }: { children: React.ReactNode }) => <p>{children}</p>,
  Tag: ({ children }: { children: React.ReactNode }) => <span>{children}</span>,
}));

function renderPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemberReportsPage />
    </QueryClientProvider>,
  );
}

describe('MemberReportsPage', () => {
  beforeEach(() => {
    state.access.data.canReview = true;
    state.access.isPending = false;
    state.access.isError = false;
    state.reports.data = [{
      id: 'report-1',
      status: 'open',
      memberId: 'target-member',
      memberName: 'Target Member',
      memberHandle: 'target',
      memberAvatar: '',
      reason: 'harassment',
      details: 'Private reviewer-only details.',
      createdAt: '2026-01-01T00:00:00.000Z',
      resolutionNote: '',
    }];
    state.reports.isPending = false;
    state.reports.isError = false;
    state.resolution.isPending = false;
    state.resolution.isError = false;
    state.resolution.isSuccess = false;
    state.resolution.error = null;
    state.myReports.data = [{
      id: 'own-report-1',
      status: 'resolved',
      reason: 'harassment',
      details: 'My private report details.',
      createdAt: '2026-01-01T00:00:00.000Z',
      resolvedAt: '2026-01-02T00:00:00.000Z',
      resolutionNote: 'Reviewed and addressed.',
    }];
    state.myReports.isPending = false;
    state.myReports.isError = false;
    state.myReports.error = null;
    state.resolution.mutate.mockReset();
    state.resolution.reset.mockReset();
    state.withdrawal.isPending = false;
    state.withdrawal.isError = false;
    state.withdrawal.error = null;
    state.withdrawal.mutate.mockReset();
  });

  afterEach(cleanup);

  it('does not render the report queue for a signed-in non-reviewer', () => {
    state.access.data.canReview = false;
    renderPage();

    expect(screen.getByTestId('status-member-report-access-denied')).toBeTruthy();
    expect(screen.getByText('Reviewers only')).toBeTruthy();
    expect(screen.queryByText('Private reviewer-only details.')).toBeNull();
    expect(screen.queryByTestId('button-resolve-member-report-report-1')).toBeNull();
  });

  it('requires a note before resolving and refreshes the visible decision state', async () => {
    state.resolution.mutate.mockImplementation((_input, options) => {
      state.resolution.isSuccess = true;
      options.onSuccess();
    });
    const user = userEvent.setup();
    const view = renderPage();

    await user.click(screen.getByRole('button', { name: 'Resolve report' }));
    await user.click(screen.getByRole('button', { name: 'Resolve report' }));
    expect(screen.getByTestId('status-member-report-resolution-validation-report-1')).toBeTruthy();

    await user.type(
      screen.getByTestId('input-member-report-resolution-note-report-1'),
      'Reviewed and addressed.',
    );
    await user.click(screen.getByRole('button', { name: /^Resolve report$/ }));
    expect(state.resolution.mutate).toHaveBeenCalledWith(
      { id: 'report-1', data: { status: 'resolved', note: 'Reviewed and addressed.' } },
      expect.objectContaining({ onSuccess: expect.any(Function) }),
    );

    view.rerender(
      <QueryClientProvider client={new QueryClient()}>
        <MemberReportsPage />
      </QueryClientProvider>,
    );
    expect(screen.getByTestId('status-member-report-resolved-report-1')).toBeTruthy();
  });

  it('sends a dismissal decision with the reviewer note', async () => {
    state.resolution.mutate.mockImplementation((_input, options) => {
      state.resolution.isSuccess = true;
      options.onSuccess();
    });
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole('button', { name: 'Dismiss report' }));
    await user.type(
      screen.getByTestId('input-member-report-resolution-note-report-1'),
      'Reviewed and dismissed.',
    );
    await user.click(screen.getByRole('button', { name: /^Dismiss report$/ }));

    expect(state.resolution.mutate).toHaveBeenCalledWith(
      { id: 'report-1', data: { status: 'dismissed', note: 'Reviewed and dismissed.' } },
      expect.objectContaining({ onSuccess: expect.any(Function) }),
    );
  });

  it('keeps the resolve decision and note after a failed save so the reviewer can retry', async () => {
    state.resolution.mutate.mockImplementation((_input, options) => {
      if (state.resolution.mutate.mock.calls.length === 1) {
        state.resolution.isError = true;
        state.resolution.error = new Error('Network issue');
      } else {
        state.resolution.isError = false;
        state.resolution.isSuccess = true;
        options.onSuccess();
      }
    });
    const user = userEvent.setup();
    const view = renderPage();
    const submittedDecision = {
      id: 'report-1',
      data: { status: 'resolved', note: 'Reviewed and addressed.' },
    };

    await user.click(screen.getByRole('button', { name: 'Resolve report' }));
    await user.type(
      screen.getByTestId('input-member-report-resolution-note-report-1'),
      submittedDecision.data.note,
    );
    await user.click(screen.getByRole('button', { name: /^Resolve report$/ }));

    view.rerender(
      <QueryClientProvider client={new QueryClient()}>
        <MemberReportsPage />
      </QueryClientProvider>,
    );
    expect(screen.getByTestId('status-member-report-resolution-error-report-1')).toBeTruthy();
    expect((screen.getByTestId('input-member-report-resolution-note-report-1') as HTMLTextAreaElement).value).toBe(
      submittedDecision.data.note,
    );
    expect(screen.getByTestId('button-submit-member-report-resolution-report-1').textContent).toBe('Resolve report');

    await user.click(screen.getByRole('button', { name: /^Resolve report$/ }));

    expect(state.resolution.mutate).toHaveBeenCalledTimes(2);
    expect(state.resolution.mutate).toHaveBeenNthCalledWith(
      1,
      submittedDecision,
      expect.objectContaining({ onSuccess: expect.any(Function) }),
    );
    expect(state.resolution.mutate).toHaveBeenNthCalledWith(
      2,
      submittedDecision,
      expect.objectContaining({ onSuccess: expect.any(Function) }),
    );
  });

  it('keeps a failed dismissal note available until retry or cancel', async () => {
    state.resolution.mutate.mockImplementation(() => {
      state.resolution.isError = true;
      state.resolution.error = new Error('Network issue');
    });
    const user = userEvent.setup();
    const view = renderPage();
    const submittedDecision = {
      id: 'report-1',
      data: { status: 'dismissed', note: 'Reviewed and dismissed.' },
    };

    await user.click(screen.getByRole('button', { name: 'Dismiss report' }));
    await user.type(
      screen.getByTestId('input-member-report-resolution-note-report-1'),
      submittedDecision.data.note,
    );
    await user.click(screen.getByRole('button', { name: /^Dismiss report$/ }));

    view.rerender(
      <QueryClientProvider client={new QueryClient()}>
        <MemberReportsPage />
      </QueryClientProvider>,
    );
    expect(screen.getByTestId('status-member-report-resolution-error-report-1')).toBeTruthy();
    expect((screen.getByTestId('input-member-report-resolution-note-report-1') as HTMLTextAreaElement).value).toBe(
      submittedDecision.data.note,
    );
    expect(screen.getByTestId('button-submit-member-report-resolution-report-1').textContent).toBe('Dismiss report');

    await user.click(screen.getByRole('button', { name: /^Dismiss report$/ }));
    expect(state.resolution.mutate).toHaveBeenCalledTimes(2);
    expect(state.resolution.mutate).toHaveBeenNthCalledWith(
      1,
      submittedDecision,
      expect.objectContaining({ onSuccess: expect.any(Function) }),
    );
    expect(state.resolution.mutate).toHaveBeenNthCalledWith(
      2,
      submittedDecision,
      expect.objectContaining({ onSuccess: expect.any(Function) }),
    );

    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByTestId('form-resolve-member-report-report-1')).toBeNull();
  });

  it('shows only the signed-in reporter’s report outcome and reviewer note', () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MySubmittedMemberReportsPage />
      </QueryClientProvider>,
    );

    expect(screen.getByTestId('card-my-member-report-own-report-1')).toBeTruthy();
    expect(screen.getByText('resolved')).toBeTruthy();
    expect(screen.getByTestId('text-my-member-report-note-own-report-1').textContent).toContain('Reviewed and addressed.');
    expect(screen.getByText('My private report details.')).toBeTruthy();
    expect(screen.queryByText('reported-member-id')).toBeNull();
  });

  it('confirms withdrawal of an open report and refreshes the status page', async () => {
    state.myReports.data = [{
      id: 'open-own-report',
      status: 'open',
      reason: 'spam',
      details: 'Submitted by mistake.',
      createdAt: '2026-01-01T00:00:00.000Z',
      resolvedAt: '',
      resolutionNote: '',
    }];
    state.withdrawal.mutate.mockImplementation((input, options) => {
      state.myReports.data = state.myReports.data.filter(report => report.id !== input.id);
      options.onSuccess({ id: input.id, withdrawn: true });
    });
    const user = userEvent.setup();
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MySubmittedMemberReportsPage />
      </QueryClientProvider>,
    );

    expect(screen.getByTestId('button-withdraw-my-member-report-open-own-report')).toBeTruthy();
    expect(screen.queryByTestId('button-withdraw-my-member-report-own-report-1')).toBeNull();
    await user.click(screen.getByTestId('button-withdraw-my-member-report-open-own-report'));
    expect(screen.getByTestId('confirm-withdraw-my-member-report-open-own-report')).toBeTruthy();
    await user.click(screen.getByTestId('button-confirm-withdraw-my-member-report-open-own-report'));

    expect(state.withdrawal.mutate).toHaveBeenCalledWith(
      { id: 'open-own-report' },
      expect.objectContaining({ onSuccess: expect.any(Function) }),
    );
    expect(screen.getByTestId('status-my-member-report-withdrawn').textContent).toContain('Report withdrawn.');
    expect(screen.getByText('No reports yet.')).toBeTruthy();
    expect(screen.queryByTestId('confirm-withdraw-my-member-report-open-own-report')).toBeNull();
  });

  it('shows a useful empty state when the member has not submitted reports', () => {
    state.myReports.data = [];
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MySubmittedMemberReportsPage />
      </QueryClientProvider>,
    );
    expect(screen.getByText('No reports yet.')).toBeTruthy();
  });
});
