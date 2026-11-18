// For rendered anchors and user-supplied preview images. Server-side fetching
// has a separate, stricter site allowlist and pinned-public-DNS validation.
export function publicPinUrl(value: string, max = 2048): string | undefined {
  try {
    const text = value.trim();
    if (!text || text.length > max) return;
    const u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(text) ? text : `https://${text}`);
    if (u.protocol !== 'https:' || u.username || u.password || u.port ||
        !/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(u.hostname) ||
        /(?:^|\.)(localhost|local|internal|test|invalid)$/.test(u.hostname)) return;
    return u.href.length <= max ? u.href : undefined;
  } catch { return; }
}

export function droppedPinUrl(value: string): string {
  const lines = value.split(/\r?\n/).map(s => s.trim()).filter(s => s && !s.startsWith('#'));
  const url = lines.find(s => publicPinUrl(s));
  return url ?? value.match(/https:\/\/[^\s<>"']+/)?.[0] ?? value.trim();
}
