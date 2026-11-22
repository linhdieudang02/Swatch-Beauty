import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ReportMemberButton } from './report-member';

const { state } = vi.hoisted(() => ({
  state: {
    auth: { isSignedIn: true as boolean, user: { id: 'reporter-private-id' } as { id: string } | null },
    report: {
      isPending: false,
      isError: false,
      error: null as Error | null,
      mutate: vi.fn(),
      reset: vi.fn(),
    },
  },
}));

vi.mock('@clerk/react', () => ({
  useUser: () => state.auth,
}));

vi.mock('@workspace/api-client-react', () => ({
  useReportMemberProfile: () => state.report,
}));

vi.mock('wouter', () => ({
  Link: ({ href, children, ...props }: { href: string; children: React.ReactNode }) =>
    <a href={href} {...props}>{children}</a>,
}));

vi.mock('@/lib/i18n', () => ({
  Localized: ({ children }: { children: React.ReactNode }) => children,
  useLanguage: () => ({ t: (value: string) => value }),
}));

vi.mock('@/components/kit', () => ({
  Btn: (props: React.ButtonHTMLAttributes<HTMLButtonElement>) => <button {...props} />,
  Eyebrow: ({ children }: { children: React.ReactNode }) => <p>{children}</p>,
}));

describe('ReportMemberButton', () => {
  beforeEach(() => {
    state.auth.isSignedIn = true;
    state.auth.user = { id: 'reporter-private-id' };
    state.report.isPending = false;
    state.report.isError = false;
    state.report.error = null;
    state.report.mutate.mockReset();
    state.report.reset.mockReset();
  });

  afterEach(cleanup);

  it('prompts signed-out visitors to sign in before showing the report form', async () => {
    state.auth.isSignedIn = false;
    state.auth.user = null;
    const user = userEvent.setup();
    render(<ReportMemberButton memberId="member-target" memberName="Target Member" />);

    await user.click(screen.getByRole('button', { name: 'Report Target Member' }));

    expect(screen.getByTestId('status-member-report-signin-member-target')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Sign in to report' }).getAttribute('href')).toBe('/sign-in');
    expect(screen.queryByTestId('form-member-report-member-target')).toBeNull();
  });

  it('submits a profile report and shows a private success state', async () => {
    state.report.mutate.mockImplementation((_input, options) => options.onSuccess());
    const user = userEvent.setup();
    render(<ReportMemberButton memberId="member-target" memberName="Target Member" />);

    await user.click(screen.getByRole('button', { name: 'Report Target Member' }));
    await user.selectOptions(screen.getByLabelText('Why are you reporting this profile?'), 'harassment');
    await user.type(screen.getByLabelText(/Additional details/), 'Repeated harmful messages.');
    await user.click(screen.getByRole('button', { name: 'Send report' }));

    expect(state.report.mutate).toHaveBeenCalledWith(
      {
        memberId: 'member-target',
        data: { reason: 'harassment', details: 'Repeated harmful messages.' },
      },
      expect.objectContaining({ onSuccess: expect.any(Function) }),
    );
    expect(screen.getByTestId('status-member-report-success-member-target')).toBeTruthy();
    expect(screen.getByTestId('link-member-report-status-member-target').getAttribute('href')).toBe('/my-member-reports');
    expect(screen.getByText(/Your identity is private/)).toBeTruthy();
    expect(document.body.textContent).not.toContain('reporter-private-id');
  });

  it('keeps the entered details and allows retry after a failed submission', async () => {
    state.report.mutate
      .mockImplementationOnce(() => { state.report.isError = true; })
      .mockImplementationOnce((_input, options) => {
        state.report.isError = false;
        options.onSuccess();
      });
    const user = userEvent.setup();
    const view = render(<ReportMemberButton memberId="follower-target" memberName="Follower" compact />);

    await user.click(screen.getByRole('button', { name: 'Report Follower' }));
    await user.selectOptions(screen.getByLabelText('Why are you reporting this profile?'), 'spam');
    const details = screen.getByLabelText(/Additional details/) as HTMLTextAreaElement;
    await user.type(details, 'This report should remain available for retry.');
    await user.click(screen.getByRole('button', { name: 'Send report' }));

    view.rerender(<ReportMemberButton memberId="follower-target" memberName="Follower" compact />);
    expect(screen.getByTestId('status-member-report-error-follower-target')).toBeTruthy();
    expect((screen.getByLabelText(/Additional details/) as HTMLTextAreaElement).value)
      .toBe('This report should remain available for retry.');

    await user.click(screen.getByRole('button', { name: 'Send report' }));
    expect(state.report.mutate).toHaveBeenCalledTimes(2);
    expect(screen.getByTestId('status-member-report-success-follower-target')).toBeTruthy();
  });
});
