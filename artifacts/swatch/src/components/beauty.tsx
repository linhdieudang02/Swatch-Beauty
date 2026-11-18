import { cn } from '@/lib/utils';
import { getProductDomain, type Product } from '@/lib/data';

export type DomainFilter = 'all' | 'makeup' | 'skincare';
export const DOMAINS: { k: DomainFilter; label: string }[] = [
  { k: 'all', label: 'All beauty' },
  { k: 'makeup', label: 'Makeup' },
  { k: 'skincare', label: 'Skincare' },
];

export const SKINCARE_CATS = ['Cleansers', 'Toners', 'Essences', 'Serums', 'Moisturizers', 'Sunscreen', 'Masks', 'Eye Care', 'Treatments'];
export const MAKEUP_CATS = ['Lips', 'Cheeks', 'Eyes', 'Face', 'Brows', 'Setting'];

export const SKIN_REACTIONS = ['Holy Grail', 'Would Repurchase', 'Worth the Hype', 'Overrated', 'Gentle on My Skin', 'Absorbs Fast', 'Layers Well', 'Pills', 'Good Value', 'Nice Texture'];

export const isSkincare = (p: Product) => getProductDomain(p) === 'skincare';
export const inDomain = (p: Product, d: DomainFilter) => d === 'all' || getProductDomain(p) === d;
export const catsFor = (d: DomainFilter) => (d === 'makeup' ? MAKEUP_CATS : d === 'skincare' ? SKINCARE_CATS : [...MAKEUP_CATS, ...SKINCARE_CATS]);

export function DomainToggle({ value, onChange, className, testPrefix = 'domain' }: { value: DomainFilter; onChange: (d: DomainFilter) => void; className?: string; testPrefix?: string }) {
  return (
    <div className={cn('inline-flex shrink-0 rounded-full border border-espresso/15 bg-card p-0.5', className)} role="tablist" aria-label="Beauty type">
      {DOMAINS.map((d) => (
        <button key={d.k} role="tab" aria-selected={value === d.k} onClick={() => onChange(d.k)} data-testid={`toggle-${testPrefix}-${d.k}`}
          className={cn('rounded-full px-3 py-1.5 text-[12px] font-semibold transition', value === d.k ? 'bg-espresso text-ivory' : 'text-espresso/70 hover:text-espresso')}>
          {d.label}
        </button>
      ))}
    </div>
  );
}
