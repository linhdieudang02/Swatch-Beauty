import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import type { DirectoryMember } from '@workspace/api-client-react';
import { DirectoryMemberCard } from './directory-member-card';

vi.mock('wouter', () => ({
  Link: ({ href, children, ...props }: { href: string; children: React.ReactNode }) =>
    <a href={href} {...props}>{children}</a>,
}));

vi.mock('@/components/kit', () => ({
  Avatar: () => <span aria-hidden="true" />,
}));

const member = (mutualFollowCount: number | null): DirectoryMember => ({
  id: 'member-1',
  name: 'Avery Member',
  handle: 'avery',
  avatar: '',
  mutualFollowCount,
});

describe('DirectoryMemberCard mutual follows', () => {
  afterEach(cleanup);

  it('shows the viewer’s mutual-follow count', () => {
    render(<DirectoryMemberCard member={member(3)} isFollowing={false} isPending={false} isLoadingFollowState={false} onToggleFollow={() => {}} />);
    expect(screen.getByTestId('text-directory-member-mutual-follows-member-1').textContent).toBe('3 people you both follow');
  });

  it('clearly shows an empty count', () => {
    render(<DirectoryMemberCard member={member(0)} isFollowing={false} isPending={false} isLoadingFollowState={false} onToggleFollow={() => {}} />);
    expect(screen.getByTestId('text-directory-member-mutual-follows-member-1').textContent).toBe('No people you both follow yet');
  });

  it('shows when mutual-follow data is unavailable without hiding the member', () => {
    render(<DirectoryMemberCard member={member(null)} isFollowing={false} isPending={false} isLoadingFollowState={false} onToggleFollow={() => {}} />);
    expect(screen.getByTestId('text-directory-member-name-member-1').textContent).toBe('Avery Member');
    expect(screen.getByTestId('text-directory-member-mutual-follows-member-1').textContent).toBe('Shared follows unavailable');
  });
});
