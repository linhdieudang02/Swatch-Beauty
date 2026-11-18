export interface ProductIdentity {
  name: string;
  brand: string;
  domain?: string;
  sourceUrl?: string;
  retailers?: { url: string; kind?: string }[];
}

export const normalizeProductText = (s: string) => s.replace(/[®™]/g, '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/&/g, 'and').replace(/[®™]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

/** Canonical product-family IDs; never treat a retailer search as a product. */
export function productLinkKey(value: string): string {
  try {
    const u = new URL(value);
    const h = u.hostname.toLowerCase().replace(/^www\./, '');
    const asin = /(?:^|\.)amazon\.[a-z.]+$/.test(h) && u.pathname.match(/\/(?:dp|gp\/product|gp\/aw\/d)\/([a-z0-9]{10})(?:\/|$)/i)?.[1];
    if (asin) return `${h}/dp/${asin.toUpperCase()}`;
    const sephora = h === 'sephora.com' && u.pathname.match(/\/(?:product\/)?(?:[^/]*-)?P(\d+)(?:\/|$)/i)?.[1];
    if (sephora) return `${h}/product/P${sephora}`;
    const yesstyle = h === 'yesstyle.com' && u.pathname.match(/\/pid\.(\d+)/)?.[1];
    if (yesstyle) return `${h}/pid.${yesstyle}`;
    if (h === 'global.oliveyoung.com' && u.searchParams.get('prdtNo')) return `${h}/product/${u.searchParams.get('prdtNo')}`;
    const ulta = h === 'ulta.com' && (u.pathname.match(/(?:pimprod\d+|xlsImpprod\d+)/i)?.[0] || u.searchParams.get('productId'));
    if (ulta) return `${h}/product/${ulta.toLowerCase()}`;
    for (const k of [...u.searchParams.keys()]) {
      if (/^(utm_|ref$|ref_|tag$|linkcode$|fbclid$|gclid$|icid2$|om_mmc$|country_switch$|lang$)/i.test(k)) u.searchParams.delete(k);
    }
    u.searchParams.sort();
    return `${h}${u.pathname.replace(/\/+$/, '')}${u.search}`;
  } catch { return value.trim(); }
}

export const productLinks = (p: ProductIdentity) => [p.sourceUrl, ...(p.retailers ?? []).filter(r => r.kind !== 'search').map(r => r.url)].filter((s): s is string => !!s);

/** Exact names only. Unknown brands and different Amazon variants never auto-merge. */
export function productIdentityKey(p: ProductIdentity): string | null {
  const brand = normalizeProductText(p.brand);
  const name = normalizeProductText(p.name);
  if (!brand || brand === 'unknown brand' || !name) return null;
  const asin = productLinks(p).map(productLinkKey).find(k => /amazon\.[a-z.]+\/dp\//.test(k));
  return `${p.domain ?? 'makeup'}|${brand}|${name}${asin ? `|${asin}` : ''}`;
}

export function sameProduct(a: ProductIdentity, b: ProductIdentity): boolean {
  const links = new Set(productLinks(a).map(productLinkKey));
  if (productLinks(b).some(l => links.has(productLinkKey(l)))) return true;
  const key = productIdentityKey(a);
  return !!key && key === productIdentityKey(b);
}

export function possibleProductMatch(a: ProductIdentity, b: ProductIdentity): boolean {
  if (!a.brand || normalizeProductText(a.brand) !== normalizeProductText(b.brand)) return false;
  if (a.domain && b.domain && a.domain !== b.domain) return false;
  const tokenize = (s: string) => new Set(normalizeProductText(s).split(' ').filter(t => t.length > 1));
  const aa = tokenize(a.name), bb = tokenize(b.name);
  const overlap = [...aa].filter(t => bb.has(t)).length;
  return overlap >= 2 && overlap / Math.max(aa.size, bb.size) >= 0.55;
}
