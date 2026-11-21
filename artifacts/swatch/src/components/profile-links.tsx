import { ArrowUpRight } from 'lucide-react';
import { PROFILE_LINK_PLATFORMS, validateProfileLinks, type ProfileLinks as Links } from '@/lib/profile-links';
import { useLanguage } from '@/lib/i18n';

export function ProfileLinks({ links, ink = '#332B2B' }: { links?: Links; ink?: string }) {
  const { t } = useLanguage();
  const valid = validateProfileLinks(links).links;
  if (!Object.keys(valid).length) return null;
  return <nav aria-label={t('Profile links')} className="mt-3 flex flex-wrap gap-2" data-testid="profile-links">
    {PROFILE_LINK_PLATFORMS.map(({ key, label }) => valid[key] && <a key={key}
      href={valid[key]} target="_blank" rel="noopener noreferrer" aria-label={`${label} profile (opens in a new tab)`}
      data-testid={`link-profile-${key}`} style={{ borderColor: `${ink}30` }}
      className="inline-flex min-h-11 items-center gap-1.5 rounded-full border px-3 py-2 text-[12px] font-semibold transition hover:opacity-70 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2">
      {label}<ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
    </a>)}
  </nav>;
}
