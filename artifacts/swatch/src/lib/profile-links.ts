export const PROFILE_LINK_PLATFORMS = [
  { key: 'instagram', label: 'Instagram', placeholder: 'https://www.instagram.com/yourname/', domains: ['instagram.com'] },
  { key: 'pinterest', label: 'Pinterest', placeholder: 'https://www.pinterest.com/yourname/', domains: ['pinterest.com', 'pinterest.co.uk', 'pinterest.ca', 'pin.it'] },
  { key: 'sephora', label: 'Sephora', placeholder: 'https://community.sephora.com/…', domains: ['sephora.com', 'sephora.co.uk', 'sephora.fr', 'sephora.com.au', 'sephora.sg', 'sephora.my', 'sephora.hk'] },
  { key: 'yesstyle', label: 'YesStyle', placeholder: 'https://www.yesstyle.com/…', domains: ['yesstyle.com'] },
  { key: 'oliveyoung', label: 'Olive Young', placeholder: 'https://global.oliveyoung.com/…', domains: ['oliveyoung.com', 'oliveyoung.co.kr'] },
] as const;

export type ProfileLinkPlatform = typeof PROFILE_LINK_PLATFORMS[number]['key'];
export type ProfileLinks = Partial<Record<ProfileLinkPlatform, string>>;

export function parseProfileLink(key: ProfileLinkPlatform, value: unknown): { url?: string; error?: string } {
  if (value == null || value === '') return {};
  const platform = PROFILE_LINK_PLATFORMS.find(p => p.key === key)!;
  const error = `Enter a valid ${platform.label} link, or leave this blank.`;
  if (typeof value !== 'string') return { error };
  const input = value.trim();
  if (!input) return {};
  if (input.length > 2048) return { error: 'Keep this link under 2,048 characters.' };
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(input) ? input : `https://${input}`);
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || (url.port && url.port !== '443')) return { error };
    if (!(platform.domains as readonly string[]).some(d => url.hostname === d || url.hostname.endsWith(`.${d}`))) return { error };
    url.protocol = 'https:';
    if (url.href.length > 2048) return { error: 'Keep this link under 2,048 characters.' };
    return { url: url.href };
  } catch { return { error }; }
}

export function validateProfileLinks(input: ProfileLinks = {}) {
  const links: ProfileLinks = {};
  const errors: Partial<Record<ProfileLinkPlatform, string>> = {};
  for (const { key } of PROFILE_LINK_PLATFORMS) {
    const parsed = parseProfileLink(key, input[key]);
    if (parsed.url) links[key] = parsed.url;
    if (parsed.error) errors[key] = parsed.error;
  }
  return { links, errors };
}
