import { load } from 'cheerio';
import type { ProductListingTags, ProductListingEvidence } from '@workspace/api-zod';

type Field = ProductListingEvidence['field'];
const names: Record<string, Field> = {
  skintype: 'skinTypes', skintypes: 'skinTypes',
  suitedfor: 'skinTypes',
  hairtype: 'hairTypes', hairtypes: 'hairTypes', hairtexture: 'hairTypes', hairtextures: 'hairTypes',
  concerns: 'concerns', skinconcerns: 'concerns', hairconcerns: 'concerns', goodfor: 'concerns', targets: 'concerns',
  keyingredients: 'keyIngredients', highlightedingredients: 'keyIngredients', heroingredients: 'keyIngredients',
  fragrancenotes: 'fragranceNotes', keynotes: 'fragranceNotes', scentnotes: 'fragranceNotes', notes: 'fragranceNotes',
  fragrancefamily: 'fragranceFamily', scentfamily: 'fragranceFamily', fragranceprofile: 'fragranceFamily', fragrancecategory: 'fragranceFamily',
  topnotes: 'topNotes', top: 'topNotes', headnotes: 'topNotes',
  heartnotes: 'heartNotes', middlenotes: 'heartNotes', mid: 'heartNotes', heart: 'heartNotes', middle: 'heartNotes',
  basenotes: 'baseNotes', bottomnotes: 'baseNotes', drydown: 'baseNotes', base: 'baseNotes', bottom: 'baseNotes', dry: 'baseNotes',
};
const key = (s: string) => s.toLowerCase().replace(/[^a-z]/g, '');
const clean = (s: string) => s.replace(/\s+/g, ' ').trim();
const unique = (values: string[]) => [...new Map(values.map(v => [v.toLowerCase(), v])).values()];
const list = (s: string) => unique(s.replace(/^(?:include[sd]?|are)\s*:?\s*/i, '')
  .split(/\s*[,;|•\n]\s*|\s+[+&]\s+|\s+and\s+/i).map(clean)
  .map(v => v.replace(/^[\s:–—-]+|[\s.]+$/g, ''))
  .filter(v => v.length > 1 && v.length <= 80 && !/https?:|shop now|add to|learn more|review|ingredients list/i.test(v))).slice(0, 20);

export function extractListingTags(html: string, sourceUrl: string, checkedAt = new Date().toISOString()) {
  const $ = load(html);
  const candidates: { field: Field; text: string; quote: string }[] = [];
  let processedProduct = false;
  function add(label: string, value: string) {
    const field = names[key(label)];
    if (!field) return;
    if (field === 'fragranceNotes' && /(?:top|middle|heart|base|bottom|dry down)(?: notes)?\s*:/i.test(value)) return;
    if (['topNotes', 'heartNotes', 'baseNotes'].includes(field)) {
      value = value.split(/(?:Top|Middle|Heart|Base|Bottom|Dry Down)(?: notes)?\s*:/i)[0].replace(/[/|\s]+$/, '');
    }
    if (clean(value).length > 1 && value.length <= 600) candidates.push({ field, text: value, quote: clean(`${label}: ${value}`).slice(0, 600) });
  }
  // Read only explicit Product properties, never ratings/reviews or ingredient inference.
  function visit(value: unknown, depth = 0) {
    if (!value || typeof value !== 'object' || depth > 12) return;
    if (Array.isArray(value)) { value.slice(0, 100).forEach(v => visit(v, depth + 1)); return; }
    const obj = value as Record<string, unknown>;
    const types = Array.isArray(obj['@type']) ? obj['@type'] : [obj['@type']];
    if (types.includes('Product') && !processedProduct) {
      processedProduct = true;
      const properties = Array.isArray(obj.additionalProperty) ? obj.additionalProperty : obj.additionalProperty ? [obj.additionalProperty] : [];
      for (const item of properties) {
        const prop = item as Record<string, unknown>;
        if (typeof prop.name === 'string') add(prop.name, Array.isArray(prop.value) ? prop.value.join(', ') : String(prop.value ?? ''));
      }
    }
    Object.values(obj).forEach(v => { if (typeof v === 'object') visit(v, depth + 1); });
  }
  $('script[type="application/ld+json"]').each((_, el) => { try { visit(JSON.parse($(el).text())); } catch { /* optional malformed JSON-LD */ } });
  $('script,style,nav,footer,header,noscript,[class*="recommend"],[id*="recommend"],[class*="related"],[class*="review"],[id*="review"],[class*="recently"],[class*="cart"]').remove();
  const root = $('main').first().length ? $('main').first() : $('body');
  root.find('h2,h3,h4,h5,dt,th,strong,b,span,summary,[class*="label"],[class*="heading"],[class*="title"]').each((_, node) => {
    const el = $(node), label = clean(el.text()).replace(/[:\s]+$/, '');
    if (!names[key(label)]) return;
    const parts: string[] = [];
    let sibling = node.nextSibling;
    while (sibling) {
      const text = clean($(sibling).text());
      if (names[key(text.replace(/:$/, ''))] || (sibling.type === 'tag' && sibling.name === 'br' && parts.length)) break;
      if (text) parts.push(text);
      if (sibling.type === 'tag' && /^(p|div|ul|ol|dd|td)$/.test(sibling.name)) break;
      sibling = sibling.nextSibling;
    }
    let value = parts.join(', ');
    if (!clean(value)) {
      const clone = el.parent().clone();
      clone.children().first().remove();
      value = clone.text();
    }
    if (!clean(value)) value = el.parent().next().text();
    if (clean(value)) add(label, value);
  });
  root.find('p,li,dd,td,div').each((_, node) => {
    const el = $(node);
    // Leaf-ish blocks avoid mixing the entire product page with recommendations.
    if (el.children('p,li,div,section,ul,ol').length > 0) return;
    const text = clean(el.text());
    if (text.length > 600) return;
    const labelled = text.match(/^([a-z -]{3,30})\s*:\s*(.+)$/i);
    if (labelled) add(labelled[1], labelled[2]);
    for (const match of text.matchAll(/(Top(?: notes)?|Heart(?: notes)?|Middle(?: notes)?|Base(?: notes)?|Bottom(?: notes)?|Dry Down)\s*:\s*(.*?)(?=(?:Top|Middle|Heart|Base|Bottom|Dry Down)(?: notes)?\s*:|$)/gi)) {
      add(match[1], match[2].replace(/[/|\s]+$/, ''));
    }
    const skin = text.match(/(?:suitable|ideal|designed|recommended)\s+for\s+([^.!?]{3,100}?\bskin(?:\s+types?)?)\b/i);
    if (skin && !/\bnot\b/i.test(text.slice(0, skin.index! + skin[0].length))) add('Skin types', skin[1]);
    if (/\bfor all skin types\b/i.test(text) && !/\bnot\b/i.test(text)) add('Skin types', 'All skin types');
    if (/\bfor all hair types\b/i.test(text) && !/\bnot\b/i.test(text)) add('Hair types', 'All hair types');
  });
  const details: ProductListingTags = {}, evidence: ProductListingEvidence[] = [];
  for (const candidate of candidates) {
    let values: string[];
    let text = candidate.text.split(/\b(?:not suitable|not recommended|avoid using|except for)\b/i)[0]
      .replace(/\s*(?:see|view) all ingredients.*$/i, '').trim();
    if (candidate.field === 'keyIngredients') {
      const infused = text.match(/^infused with (.+?)(?:\s+(?:for|to|that)\b|$)/i);
      if (infused) text = infused[1];
    }
    if (candidate.field === 'skinTypes') {
      values = /\ball skin types\b/i.test(text) ? ['All skin types'] : ['Normal', 'Dry', 'Combination', 'Oily', 'Sensitive'].filter(v => new RegExp(`\\b${v}\\b`, 'i').test(text));
    } else if (candidate.field === 'hairTypes') {
      values = /\ball hair types\b/i.test(text) ? ['All hair types'] : ['Straight', 'Wavy', 'Curly', 'Coily', 'Fine', 'Medium', 'Coarse', 'Thick', 'Color-treated'].filter(v => new RegExp(`\\b${v}\\b`, 'i').test(text));
    } else if (/notes you smell|(?:are|is) usually|also known as|first notes you|become more assertive|persistent notes|^the (?:base|heart|top)/i.test(text)) continue;
    else if (candidate.field === 'fragranceFamily') values = text.split(/[,;|]/).map(clean).filter(v => v.length > 1 && v.length <= 80).slice(0, 10);
    else values = list(text.replace(/\([^)]{0,200}\)/g, ''));
    if (candidate.field.includes('Notes') || candidate.field === 'fragranceFamily') {
      values = values.filter(v => !/:|notes you|are usually/i.test(v) && !/^(?:top|heart|middle|bottom|base|back to top)$/i.test(v))
        .map(v => v.split(/\s+/).map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(' '));
    }
    if (candidate.field === 'keyIngredients') values = values.map(v => v.split(/\s+[-–—]\s+|:\s/)[0].trim());
    if (!values.length) continue;
    const old = details[candidate.field] ?? [];
    details[candidate.field] = unique([...old, ...values]).slice(0, candidate.field === 'keyIngredients' ? 30 : candidate.field === 'fragranceFamily' ? 10 : 20);
    if (!evidence.some(e => e.field === candidate.field && e.quote === candidate.quote)) {
      evidence.push({ field: candidate.field, values, sourceUrl, checkedAt, quote: candidate.quote });
    }
  }
  const pyramid = [...(details.topNotes ?? []), ...(details.heartNotes ?? []), ...(details.baseNotes ?? [])];
  if (pyramid.length) details.fragranceNotes = unique([...(details.fragranceNotes ?? []), ...pyramid]).slice(0, 30);
  return { details, evidence };
}
