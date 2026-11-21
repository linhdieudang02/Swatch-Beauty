import type { Product } from '@/lib/data';
import { Eyebrow, Tag } from '@/components/kit';
import { useListProductListingDetails } from '@workspace/api-client-react';
import { useLanguage } from '@/lib/i18n';

const labels = {
  skinTypes: 'Skin types', hairTypes: 'Hair types', concerns: 'Listed concerns',
  keyIngredients: 'Key ingredients', fragranceFamily: 'Fragrance family',
  fragranceNotes: 'Fragrance notes', topNotes: 'Top notes', heartNotes: 'Heart notes', baseNotes: 'Base notes',
} as const;
export function ProductListingDetails({ product }: { product: Product }) {
  const { t } = useLanguage();
  const query = useListProductListingDetails({ query: { staleTime: 30_000, retry: 1 } });
  const record = product.listingRecord, tags = product.listingDetails;
  const groups = Object.entries(labels).filter(([key]) => tags?.[key as keyof typeof labels]?.length);
  return <section className="mt-6 rounded-[18px] border border-espresso/10 bg-card p-4" data-testid="section-listing-tags">
    <Eyebrow>Product listing tags</Eyebrow>
    <p className="mt-2 text-xs leading-relaxed text-cocoa">{t('Details explicitly listed by the brand or retailer—not a guarantee of suitability or safety. Missing tags mean unknown, not unsuitable.')}</p>
    {groups.length ? <div className="mt-4 space-y-4">{groups.map(([key, label]) => <div key={key} data-testid={`listing-${key}`}>
      <h3 className="mb-1.5 font-sans text-xs font-semibold">{t(label)}</h3>
      <div className="flex flex-wrap gap-1.5">{tags![key as keyof typeof labels]!.map(v => <Tag key={v} tone={key.includes('Notes') || key === 'fragranceFamily' ? 'blush' : 'sage'}>{v}</Tag>)}</div>
    </div>)}</div> : <p className="mt-3 text-sm text-cocoa" data-testid="listing-unknown">
       {query.isPending ? t('Checking source-backed details…') : query.isError ? t('Source-backed details could not be loaded. Please try again later.') : t('No source-backed tags available yet.')}
    </p>}
    {query.isError && !!groups.length && <p role="alert" className="mt-3 text-xs text-cocoa">{t('Source details could not be refreshed. Last saved tags are shown.')}</p>}
    {record && <p className="mt-4 text-[11px] leading-5 text-cocoa" data-testid="listing-status">
      {t('Last automatic check')}: {new Date(record.checkedAt).toLocaleDateString()} · {t(record.status.replaceAll('_', ' '))}.
      {record.status !== 'enriched' && ` ${t(record.warnings[0] ?? 'No new details were published.')}`}
    </p>}
    {!!record?.evidence.length && <details className="mt-3 border-t border-espresso/10 pt-3">
       <summary className="cursor-pointer text-xs font-semibold" data-testid="button-listing-sources">{t('Sources for these tags')}</summary>
      <ul className="mt-3 space-y-3">{record.evidence.map((source, i) => <li key={`${source.field}-${i}`} className="text-[11px] leading-5">
         <span className="font-semibold">{t(labels[source.field])}: </span>{source.values.map(t).join(', ')}
        <a href={source.sourceUrl} target="_blank" rel="noopener noreferrer" className="block break-all underline underline-offset-2">{new URL(source.sourceUrl).hostname} ↗</a>
         <span className="text-cocoa">{t('Checked')} {new Date(source.checkedAt).toLocaleDateString()}</span>
      </li>)}</ul>
    </details>}
    {!record?.evidence.length && !!groups.length && <p className="mt-3 text-[11px] text-cocoa">{t('These catalog tags have not yet been confirmed by the automatic source check.')}</p>}
  </section>;
}
