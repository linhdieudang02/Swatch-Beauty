import { cn } from '@/lib/utils';
import { getProductDomain, type Product, type BeautyDomain } from '@/lib/data';

export type DomainFilter = 'all' | BeautyDomain;
export const DOMAINS: { k: DomainFilter; label: string }[] = [
  { k: 'all', label: 'All beauty' },
  { k: 'makeup', label: 'Makeup' },
  { k: 'skincare', label: 'Skincare' },
  { k: 'haircare', label: 'Haircare' },
  { k: 'fragrance', label: 'Fragrance' },
];

export const SKINCARE_CATS = ['Cleansers', 'Toners', 'Essences', 'Serums', 'Moisturizers', 'Sunscreen', 'Masks', 'Eye Care', 'Treatments'];
export const MAKEUP_CATS = ['Lips', 'Cheeks', 'Eyes', 'Face', 'Brows', 'Setting'];
export const HAIRCARE_CATS = ['Shampoos', 'Conditioners', 'Hair Masks', 'Leave-In Care', 'Hair Oils', 'Scalp Care', 'Styling', 'Heat Protection', 'Dry Shampoo'];
export const FRAGRANCE_CATS = ['Perfume', 'Body Mist', 'Fragrance Oil'];

export const SKIN_REACTIONS = ['Holy Grail', 'Would Repurchase', 'Worth the Hype', 'Overrated', 'Gentle on My Skin', 'Absorbs Fast', 'Layers Well', 'Pills', 'Good Value', 'Nice Texture'];
export const HAIR_REACTIONS = ['Holy Grail', 'Would Repurchase', 'Worth the Hype', 'Overrated', 'Softens My Hair', 'Adds Shine', 'Helps My Frizz', 'Defines My Curls', 'Weighs Hair Down', 'Buildup', 'Good Value'];
export const FRAGRANCE_REACTIONS = ['Would Repurchase', 'Worth the Hype', 'Long-Lasting', 'Soft Projection', 'Strong Projection', 'Skin Scent', 'Easy to Layer', 'Good Value'];

export const isSkincare = (p: Product) => getProductDomain(p) === 'skincare';
export const isHaircare = (p: Product) => getProductDomain(p) === 'haircare';
export const isFragrance = (p: Product) => getProductDomain(p) === 'fragrance';
export const inDomain = (p: Product, d: DomainFilter) => d === 'all' || getProductDomain(p) === d;
export const catsFor = (d: DomainFilter) => (d === 'makeup' ? MAKEUP_CATS : d === 'skincare' ? SKINCARE_CATS : d === 'haircare' ? HAIRCARE_CATS : d === 'fragrance' ? FRAGRANCE_CATS : [...MAKEUP_CATS, ...SKINCARE_CATS, ...HAIRCARE_CATS, ...FRAGRANCE_CATS]);

export function DomainToggle({ value, onChange, className, testPrefix = 'domain' }: { value: DomainFilter; onChange: (d: DomainFilter) => void; className?: string; testPrefix?: string }) {
  return (
    <div className={cn('no-scrollbar inline-flex max-w-full shrink-0 overflow-x-auto rounded-full border border-espresso/15 bg-card p-0.5', className)} role="tablist" aria-label="Beauty type">
      {DOMAINS.map((d) => (
        <button key={d.k} role="tab" aria-selected={value === d.k} onClick={() => onChange(d.k)} data-testid={`toggle-${testPrefix}-${d.k}`}
          className={cn('whitespace-nowrap rounded-full px-2.5 py-1.5 text-[12px] font-semibold transition', value === d.k ? 'bg-espresso text-ivory' : 'text-espresso/70 hover:text-espresso')}>
          {d.label}
        </button>
      ))}
    </div>
  );
}
