import { lookup } from 'node:dns/promises';
import { request } from 'node:https';
import { isIP } from 'node:net';
import ipaddr from 'ipaddr.js';

const RETAILERS: [string[], string][] = [
  [['amazon.com', 'amazon.co.uk', 'amazon.ca', 'amazon.de', 'amazon.fr', 'amazon.com.au', 'amazon.co.jp', 'amzn.to'], 'Amazon'],
  [['sephora.com'], 'Sephora'],
  [['yesstyle.com'], 'YesStyle'],
  [['oliveyoung.com'], 'Olive Young'],
  [['ulta.com'], 'Ulta'],
  [['target.com'], 'Target'],
  [['iherb.com'], 'iHerb'],
  [['stylevana.com'], 'Stylevana'],
  [['cultbeauty.com', 'cultbeauty.co.uk'], 'Cult Beauty'],
  [['lookfantastic.com'], 'Lookfantastic'],
  [['spacenk.com'], 'Space NK'],
];

export class ProductLinkError extends Error {}

export function validateRetailerUrl(raw: string): { url: URL; retailer: string } {
  let url: URL;
  try { url = new URL(raw); } catch { throw new ProductLinkError('Paste a full product link beginning with https://.'); }
  if (url.protocol !== 'https:' || url.username || url.password || (url.port && url.port !== '443') || raw.length > 2048) {
    throw new ProductLinkError('Use an HTTPS retailer link without login credentials or a custom port.');
  }
  const hostname = url.hostname.toLowerCase();
  const match = RETAILERS.find(([domains]) => domains.some(domain => hostname === domain || hostname === `www.${domain}` || (domain === 'oliveyoung.com' && hostname === 'global.oliveyoung.com')));
  if (!match) throw new ProductLinkError('This retailer is not supported yet. Try Amazon, Sephora, YesStyle, Olive Young, Ulta, Target, iHerb, Stylevana, Cult Beauty, Lookfantastic, or Space NK.');
  url.hash = '';
  ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'tag', 'ref', 'ref_', 'linkCode', 'fbclid', 'gclid'].forEach(key => url.searchParams.delete(key));
  return { url, retailer: match[1] };
}

export function isPublicAddress(address: string): boolean {
  try { return Boolean(isIP(address)) && ipaddr.process(address).range() === 'unicast'; }
  catch { return false; }
}

export interface RetailerDocument { html: string; url: string; retailer: string; blocked: boolean; httpStatus?: number }

// Every redirect is revalidated, and DNS is pinned to a checked public address.
// No cookies, credentials, JavaScript execution, CAPTCHA bypasses or paid proxies.
export async function fetchRetailerDocument(raw: string, validate = validateRetailerUrl, options: {
  timeoutMs?: number; allowPlainText?: boolean; beforeRequest?: (url: URL) => Promise<void>;
} = {}): Promise<RetailerDocument> {
  const deadline = Date.now() + (options.timeoutMs ?? 25_000);
  let current = raw;
  for (let hop = 0; hop <= 3; hop++) {
    const { url, retailer } = validate(current);
    if (options.beforeRequest) await options.beforeRequest(url);
    const addresses = await lookup(url.hostname, { all: true });
    if (!addresses.length || addresses.some(item => !isPublicAddress(item.address))) {
      throw new ProductLinkError('This retailer link does not resolve to a public internet address.');
    }
    const pinned = addresses[0];
    const remaining = Math.min(10_000, deadline - Date.now());
    if (remaining <= 0) throw new Error('Retailer request timed out.');
    const result = await new Promise<{ status: number; location?: string; html: string }>((resolve, reject) => {
      const req = request(url, {
        method: 'GET',
        agent: false,
        family: pinned.family,
        lookup: (_hostname, _options, callback) => callback(null, pinned.address, pinned.family),
        headers: {
          'User-Agent': 'SwatchProductImporter/1.0 (public product metadata preview)',
          Accept: 'text/html,application/xhtml+xml',
          'Accept-Encoding': 'identity',
          'Accept-Language': 'en-US,en;q=0.9',
        },
      }, res => {
        const status = res.statusCode ?? 502;
        if ((status >= 300 && status < 400) || status >= 400) {
          res.resume();
          resolve({ status, location: res.headers.location, html: '' });
          return;
        }
        if (!/text\/html|application\/xhtml\+xml/i.test(res.headers['content-type'] ?? '') && !(options.allowPlainText && /text\/plain/i.test(res.headers['content-type'] ?? ''))) {
          res.destroy();
          reject(new ProductLinkError('This link is not a product web page.'));
          return;
        }
        let bytes = 0;
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => {
          bytes += chunk.length;
          if (bytes > 2_500_000) {
            res.destroy();
            reject(new Error('Retailer page exceeded the import size limit.'));
          } else chunks.push(chunk);
        });
        res.on('end', () => resolve({ status, html: Buffer.concat(chunks).toString('utf8') }));
        res.on('error', reject);
      });
      const timer = setTimeout(() => req.destroy(new Error('Retailer request timed out.')), remaining);
      req.on('close', () => clearTimeout(timer));
      req.on('error', reject);
      req.end();
    });
    if (result.status >= 300 && result.status < 400 && result.location) {
      current = new URL(result.location, url).href;
      continue;
    }
    return { html: result.html, url: url.href, retailer, blocked: result.status < 200 || result.status >= 300, httpStatus: result.status };
  }
  throw new ProductLinkError('This link redirects too many times. Paste the full product-page link instead.');
}
