import { load } from 'cheerio';
import type { PinLinkPreview } from '@workspace/api-zod';
import { ProductLinkError, validateRetailerUrl, type RetailerDocument } from './product-link-fetch';
import { extractProductMetadata } from './product-link-parser';

export function validatePinUrl(raw: string): { url: URL; retailer: string } {
  let url: URL;
  try { url = new URL(raw); } catch { throw new ProductLinkError('Paste a full HTTPS link.'); }
  if (url.protocol !== 'https:' || url.username || url.password || url.port || raw.length > 2048) {
    throw new ProductLinkError('Use an HTTPS link without credentials or custom ports.');
  }
  const pages: [string[], string][] = [
    [['instagram.com', 'www.instagram.com', 'm.instagram.com'], 'Instagram'],
    [['pinterest.com', 'www.pinterest.com', 'pinterest.co.uk', 'www.pinterest.co.uk', 'pinterest.ca', 'www.pinterest.ca', 'pin.it'], 'Pinterest'],
    [['community.sephora.com', 'sephora.co.uk', 'www.sephora.co.uk'], 'Sephora'],
    [['m.yesstyle.com'], 'YesStyle'],
    [['oliveyoung.co.kr', 'www.oliveyoung.co.kr', 'm.oliveyoung.co.kr'], 'Olive Young'],
  ];
  const match = pages.find(([domains]) => domains.includes(url.hostname));
  if (match) {
    url.hash = '';
    ['utm_source', 'utm_medium', 'utm_campaign', 'igsh', 'igshid', 'fbclid'].forEach(key => url.searchParams.delete(key));
    return { url, retailer: match[1] };
  }
  try { return validateRetailerUrl(raw); }
  catch { throw new ProductLinkError('Auto import supports Instagram, Pinterest, Amazon, Sephora, YesStyle, Olive Young, and the other supported beauty stores. You can still save another public link manually.'); }
}

function safeImage(raw: string, base: string): string | undefined {
  if (!raw || raw.length > 4096) return;
  try {
    const u = new URL(raw, base);
    if (u.protocol !== 'https:' || u.username || u.password || u.port ||
        !/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(u.hostname) ||
        /(?:^|\.)(localhost|local|internal|test|invalid)$/.test(u.hostname)) return;
    return u.href;
  } catch { return; }
}

export function extractPinMetadata(doc: RetailerDocument): PinLinkPreview {
  const result: PinLinkPreview = { url: doc.url, siteName: doc.retailer, status: 'partial', warnings: [] };
  const blocked = () => ({ ...result, status: 'blocked' as const, warnings: ['This page is unavailable, requires a login, or blocks automatic previews. No restrictions were bypassed. Keep the link and add your own details and image URL.'] });
  if (doc.blocked) return blocked();
  const $ = load(doc.html);
  const clean = (text: string, max: number) => $('<div>').html(text).text().replace(/\s+/g, ' ').trim().slice(0, max);
  const meta = (...keys: string[]) => {
    for (const key of keys) {
      const content = $(`meta[property="${key}"],meta[name="${key}"]`).first().attr('content');
      if (content?.trim()) return content;
    }
    return '';
  };
  const pageTitle = clean($('title').text(), 300);
  if (/access denied|robot check|captcha|just a moment|verify you are|security check|request rejected|login\s*[|•-]|log in to|sign in to|page not found|content (?:isn.t|not) available|pin not found/i.test(pageTitle) ||
      $('#challenge-running,#captchacharacters,form[action*="validateCaptcha"]').length ||
      /\/(?:accounts\/login|challenge)(?:\/|[?]|$)/i.test(doc.url)) return blocked();
  // Shopping sites sometimes expose their preview only in Product JSON-LD.
  // Reuse the existing parser without creating a shared product catalog entry.
  const product = ['Instagram', 'Pinterest'].includes(doc.retailer) ? undefined : extractProductMetadata(doc);
  if (product?.status === 'blocked') return blocked();
  const title = clean(meta('og:title', 'twitter:title') || product?.name || pageTitle, 300);
  if (title && !/^(instagram|pinterest|sephora|yesstyle|olive young(?: global)?)(?:\s*[|•-].*)?$/i.test(title)) result.title = title;
  const description = clean(meta('og:description', 'twitter:description', 'description') || product?.description || '', 2000);
  if (description) result.description = description;
  result.image = safeImage(meta('og:image:secure_url', 'og:image', 'twitter:image', 'twitter:image:src') || product?.image || '', doc.url);
  if (!result.title && !result.image) {
    result.warnings.push('No public preview was available. Save a link-only pin, or add your own title, description, and image.');
  } else {
    if (!result.image) result.warnings.push('No public preview image was available. You can add one yourself or save a text link.');
    if (!result.title) result.warnings.push('No public title was available. Add one below.');
  }
  if (result.title && result.image) result.status = 'complete';
  result.warnings.push('Preview images are linked from the source, not copied. They may expire or become unavailable; only reuse content you have permission to save.');
  return result;
}
