import { load } from 'cheerio';
import type { ProductLinkPreview } from '@workspace/api-zod';
import type { RetailerDocument } from './product-link-fetch';
import { extractListingTags } from './product-listing-parser';

type JsonObject = Record<string, unknown>;
const object = (value: unknown): JsonObject => value && typeof value === 'object' && !Array.isArray(value) ? value as JsonObject : {};
const string = (value: unknown): string => typeof value === 'string' ? value.trim() : '';

export function parsePrice(value: unknown): number | undefined {
  if (typeof value === 'number') return Number.isFinite(value) && value >= 0 ? value : undefined;
  if (string(value).includes('-')) return undefined;
  let raw = string(value).replace(/[^\d.,]/g, '');
  if (!raw || /(?:\d\s*[-–]\s*\d)/.test(string(value))) return undefined;
  if (raw.includes(',') && raw.includes('.')) {
    raw = raw.lastIndexOf(',') > raw.lastIndexOf('.') ? raw.replace(/\./g, '').replace(',', '.') : raw.replace(/,/g, '');
  } else if (raw.includes(',')) {
    raw = /,\d{1,2}$/.test(raw) ? raw.replace(',', '.') : raw.replace(/,/g, '');
  }
  const result = Number(raw);
  return Number.isFinite(result) && result >= 0 && result < 1_000_000 ? result : undefined;
}

function safeImage(value: unknown, base: string): string | undefined {
  const image = Array.isArray(value) ? value[0] : value;
  const raw = string(image) || string(object(image).url) || string(object(image).contentUrl);
  if (!raw) return undefined;
  try {
    const url = new URL(raw, base);
    if (url.protocol !== 'https:' || url.username || url.password || !/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(url.hostname) || /(?:^|\.)(?:localhost|local|internal|test|invalid)$/.test(url.hostname)) return undefined;
    return url.href;
  } catch { return undefined; }
}

export function extractProductMetadata(document: RetailerDocument): ProductLinkPreview {
  const { html, url, retailer } = document;
  const result: ProductLinkPreview = { url, retailer, status: 'partial', warnings: [] };
  if (document.blocked) return { ...result, status: 'blocked', warnings: ['This retailer did not allow automatic reading of this page. Your link is kept; enter the details below manually.'] };
  const $ = load(html);
  const clean = (value: unknown, max = 300) => $('<div>').html(string(value)).text().replace(/\s+/g, ' ').trim().slice(0, max);
  const meta = (...keys: string[]) => {
    for (const key of keys) {
      const value = $(`meta[property="${key}"], meta[name="${key}"]`).first().attr('content');
      if (value?.trim()) return value.trim();
    }
    return '';
  };
  const title = clean($('title').text());
  if (/robot check|access denied|captcha|just a moment|verify you are|security check|request rejected/i.test(title) ||
      $('#captchacharacters, form[action*="validateCaptcha"], #challenge-running').length ||
      /sorry, we just need to make sure you.re not a robot/i.test($('body').text())) {
    return { ...result, status: 'blocked', warnings: ['The retailer requires a browser or security check. We do not bypass it. Fill in the product details manually.'] };
  }

  const found: JsonObject[] = [];
  let visited = 0;
  function visit(value: unknown, depth = 0) {
    if (depth > 18 || ++visited > 10_000) return;
    if (Array.isArray(value)) { value.forEach(item => visit(item, depth + 1)); return; }
    const obj = object(value);
    const types = Array.isArray(obj['@type']) ? obj['@type'] : [obj['@type']];
    if (types.some(type => typeof type === 'string' && /(?:^|\/)Product$/i.test(type))) found.push(obj);
    Object.values(obj).forEach(child => { if (child && typeof child === 'object') visit(child, depth + 1); });
  }
  $('script[type="application/ld+json"]').each((_index, node) => {
    try { visit(JSON.parse($(node).text())); } catch { /* Other metadata can still be read. */ }
  });
  const product = found[0] ?? {};
  const rawOffers = Array.isArray(product.offers) ? product.offers : [product.offers];
  const offers = rawOffers.map(object);
  const offer = offers.find(item => parsePrice(item.price ?? item.lowPrice) !== undefined) ?? offers[0] ?? {};
  const brand = Array.isArray(product.brand) ? product.brand[0] : product.brand;
  const productPath = /\/(?:product|products|dp|gp\/product|p|ip)\/|\/pid\.|prdtNo=/i.test(url);
  const amazonName = $('#productTitle').first().text().trim();
  const rawName = string(product.name) || amazonName || meta('og:title', 'twitter:title') || (productPath ? title : '');
  const name = clean(rawName).replace(/\s*[|]\s*(Sephora|YesStyle|Ulta Beauty|Target|iHerb).*$/i, '').trim();
  const genericTitle = /^(?:amazon(?:\.[a-z.]+)?|sephora|yesstyle|olive young(?: global)?|target|ulta(?: beauty)?)$/i.test(name);
  if (name && !genericTitle && (found.length || amazonName || productPath || /product/i.test(meta('og:type')))) result.name = name;
  const brandName = clean(string(brand) || object(brand).name || meta('product:brand') || $('#bylineInfo').text().replace(/^(?:Visit the |Brand:\s*)/i, '').replace(/\s+Store$/i, ''));
  if (brandName) result.brand = brandName;
  const description = clean(product.description || meta('og:description', 'description', 'twitter:description'), 3000);
  if (description) result.description = description;
  const image = safeImage(product.image || meta('og:image', 'twitter:image') || $('#landingImage, #imgBlkFront').first().attr('src'), url);
  if (image) result.image = image;
  const price = parsePrice(offer.price ?? offer.lowPrice ?? (meta('product:price:amount', 'og:price:amount') || $('.a-price .a-offscreen').first().text() || $('[itemprop="price"]').first().attr('content')));
  const currency = string(offer.priceCurrency) || meta('product:price:currency', 'og:price:currency') || $('[itemprop="priceCurrency"]').first().attr('content') || '';
  if (price !== undefined) result.price = price;
  if (/^[A-Z]{3}$/.test(currency.toUpperCase())) result.currency = currency.toUpperCase();
  if (!result.name) result.warnings.push('No reliable product name was available. Enter it below.');
  if (!result.image) result.warnings.push('No product image was available. You can add an image URL or use the placeholder.');
  if (price === undefined) result.warnings.push('No reliable price was available. Leave it blank or enter the price you see.');
  if (price !== undefined && !result.currency) result.warnings.push('Confirm the currency before saving a price.');
  result.listingDetails = extractListingTags(html, url).details;
  if (found.length > 1) result.warnings.push('This page lists several products or variants. Check that the details match the one you want.');
  if (result.name && result.image && price !== undefined && result.currency) result.status = 'complete';
  result.warnings.push('Imported details are an editable snapshot, not live pricing or stock. Check the retailer before buying.');
  return result;
}
