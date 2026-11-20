import type { Product, User } from './data';
import type { ProfileTraits } from './profile-traits';
import { listedHairTypes, listedNotes, listedSkinTypes } from './listing-tags';

export interface ProductRecommendation {
  product: Product;
  score: number;
  reasons: string[];
}

export interface PersonRecommendation {
  user: User;
  score: number;
  reasons: string[];
}

const normalize = (value: string) => value
  .normalize('NFD')
  .replace(/\p{Diacritic}/gu, '')
  .toLocaleLowerCase()
  .replace(/[^a-z0-9]+/g, ' ')
  .trim();

const known = (value?: string) => !!value && normalize(value) !== 'not sure';
const notes = (value?: string) => (value ?? '')
  .split(/[,;\n]+/)
  .map((item) => normalize(item))
  .filter(Boolean);

function profileHairType(value?: string) {
  return value ? normalize(value.split('(')[0] ?? '') : '';
}

export function recommendProducts(products: Product[], traits?: ProfileTraits): ProductRecommendation[] {
  return products.map((product) => {
    let score = 0;
    const reasons: string[] = [];
    const skinProfile = traits?.skinType;
    if (skinProfile && known(skinProfile) && listedSkinTypes(product).length) {
      const skinTypes = listedSkinTypes(product).map(normalize);
      if (skinTypes.includes(normalize(skinProfile))) {
        score += 5;
        reasons.push(`Listed for ${skinProfile.toLowerCase()} skin`);
      } else if (skinTypes.includes('all skin types')) {
        score += 3;
        reasons.push('Listed for all skin types');
      }
    }
    const hairProfile = traits?.hairType;
    if (hairProfile && known(hairProfile) && listedHairTypes(product).length) {
      const hairTypes = listedHairTypes(product).map(normalize);
      if (hairTypes.includes(profileHairType(hairProfile))) {
        score += 5;
        reasons.push(`Listed for ${profileHairType(hairProfile)} hair`);
      } else if (hairTypes.includes('all hair types')) {
        score += 3;
        reasons.push('Listed for all hair types');
      }
    }
    const profileNotes = new Set(notes(traits?.fragranceNotes));
    const matchedNotes = listedNotes(product).filter((note) => profileNotes.has(normalize(note)));
    if (matchedNotes.length) {
      score += Math.min(matchedNotes.length, 3) * 4;
      reasons.push(`Matches notes: ${matchedNotes.join(', ')}`);
    }
    return { product, score, reasons };
  }).sort((a, b) =>
    b.score - a.score
    || b.product.baseRating - a.product.baseRating
    || b.product.baseCount - a.product.baseCount
    || a.product.name.localeCompare(b.product.name),
  );
}

const similarFields: { key: Exclude<keyof ProfileTraits, 'fragranceNotes'>; label: string; weight: number }[] = [
  { key: 'skinType', label: 'Similar skin type', weight: 3 },
  { key: 'skinTone', label: 'Similar skin tone', weight: 2 },
  { key: 'skinUndertone', label: 'Similar undertone', weight: 2 },
  { key: 'hairType', label: 'Similar hair type', weight: 3 },
  { key: 'kibbeBodyType', label: 'Similar Kibbe type', weight: 2 },
];

export function recommendPeople(users: User[], traits?: ProfileTraits): PersonRecommendation[] {
  return users.map((user) => {
    const theirs = user.beautyTraits;
    let score = 0;
    const reasons: string[] = [];
    for (const field of similarFields) {
      const viewerValue = traits?.[field.key];
      const userValue = theirs?.[field.key];
      if (!known(viewerValue) || !known(userValue)) continue;
      const equal = field.key === 'hairType'
        ? profileHairType(viewerValue) === profileHairType(userValue)
        : normalize(viewerValue!) === normalize(userValue!);
      if (equal) {
        score += field.weight;
        reasons.push(field.label);
      }
    }
    const viewerNotes = new Set(notes(traits?.fragranceNotes));
    const sharedNotes = notes(theirs?.fragranceNotes).filter((note) => viewerNotes.has(note));
    if (sharedNotes.length) {
      score += Math.min(sharedNotes.length, 3) * 2;
      reasons.push(`Shared notes: ${sharedNotes.join(', ')}`);
    }
    return { user, score, reasons };
  }).sort((a, b) =>
    b.score - a.score
    || b.user.followers - a.user.followers
    || a.user.name.localeCompare(b.user.name),
  );
}
