import { setTimeout } from 'node:timers/promises';
import { isIP } from 'node:net';
import { fetchRetailerDocument, ProductLinkError } from './product-link-fetch';

// Used only with pinned-public-DNS fetching. Never pass this URL to an unguarded fetch.
export function validateProductSource(raw: string) {
  let url: URL;
  try { url = new URL(raw); } catch { throw new ProductLinkError('Use a full HTTPS product page.'); }
  if (url.protocol !== 'https:' || url.username || url.password || (url.port && url.port !== '443') || raw.length > 2048 ||
      isIP(url.hostname) || !/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(url.hostname) || /(?:^|\.)(?:localhost|local|internal|test|invalid)$/i.test(url.hostname)) {
    throw new ProductLinkError('Only public HTTPS product pages are supported.');
  }
  url.hash = '';
  for (const k of [...url.searchParams.keys()]) if (/^(utm_|ref$|tag$|fbclid$|gclid$)/i.test(k)) url.searchParams.delete(k);
  return { url, retailer: url.hostname.replace(/^www\./, '') };
}

export function robotsPermits(text: string, path: string) {
  const groups: { agents: string[]; rules: { allow: boolean; value: string }[] }[] = [];
  let group = { agents: [] as string[], rules: [] as { allow: boolean; value: string }[] };
  for (const raw of text.split('\n')) {
    const line = raw.split('#')[0].trim(), split = line.indexOf(':');
    if (split < 0) continue;
    const name = line.slice(0, split).trim().toLowerCase(), value = line.slice(split + 1).trim();
    if (name === 'user-agent') {
      if (group.rules.length) { groups.push(group); group = { agents: [], rules: [] }; }
      group.agents.push(value.toLowerCase());
    } else if ((name === 'allow' || name === 'disallow') && group.agents.length && value) group.rules.push({ allow: name === 'allow', value });
  }
  groups.push(group);
  const specific = groups.filter(g => g.agents.some(a => a !== '*' && 'swatchproductimporter'.includes(a)));
  const applicable = specific.length ? specific : groups.filter(g => g.agents.includes('*'));
  let best = { length: -1, allow: true };
  for (const rule of applicable.flatMap(g => g.rules)) {
    const expression = '^' + rule.value.split('*').map(s => s.replace(/[.+?^{}()|[\]\\]/g, '\\$&')).join('.*').replace(/\\?\$$/, '$');
    if (new RegExp(expression).test(path) && (rule.value.length > best.length || (rule.value.length === best.length && rule.allow))) best = { length: rule.value.length, allow: rule.allow };
  }
  return best.allow;
}

const robots = new Map<string, Promise<string>>();
const nextRequest = new Map<string, number>();
async function beforeRequest(url: URL) {
  if (!robots.has(url.origin)) {
    if (robots.size > 300) robots.clear();
    robots.set(url.origin, fetchRetailerDocument(`${url.origin}/robots.txt`, validateProductSource, { timeoutMs: 4000, allowPlainText: true })
      .then(doc => {
        if (doc.httpStatus === 404 || doc.httpStatus === 410) return '';
        if (doc.blocked) throw new ProductLinkError('The source did not permit a robots.txt check.');
        return doc.html;
      }));
  }
  const rules = await robots.get(url.origin)!;
  if (!robotsPermits(rules, url.pathname + url.search)) throw new ProductLinkError('This source disallows automated reading of this page.');
  const now = Date.now(), start = Math.max(now, nextRequest.get(url.host) ?? 0);
  nextRequest.set(url.host, start + 1100);
  if (start > now) await setTimeout(start - now);
}
export function fetchProductSource(url: string) {
  return fetchRetailerDocument(url, validateProductSource, { timeoutMs: 12_000, beforeRequest });
}
