export const PROFILE_TRAIT_FIELDS = [
  { key: 'skinUndertone', label: 'Skin undertone', kind: 'select', options: ['Cool', 'Neutral', 'Warm', 'Olive', 'Not sure'] },
  { key: 'skinTone', label: 'Skin tone', kind: 'select', options: ['Fair', 'Light', 'Light medium', 'Medium', 'Tan', 'Deep', 'Very deep', 'Not sure'] },
  { key: 'skinType', label: 'Skin type', kind: 'select', options: ['Normal', 'Dry', 'Oily', 'Combination', 'Sensitive', 'Not sure'] },
  { key: 'hairType', label: 'Hair type', kind: 'select', options: ['Straight (Type 1)', 'Wavy (Type 2)', 'Curly (Type 3)', 'Coily (Type 4)', 'Not sure'] },
  { key: 'kibbeBodyType', label: 'Kibbe body type', kind: 'select', options: ['Dramatic', 'Soft Dramatic', 'Flamboyant Natural', 'Soft Natural', 'Dramatic Classic', 'Soft Classic', 'Flamboyant Gamine', 'Soft Gamine', 'Theatrical Romantic', 'Romantic', 'Not sure'] },
  { key: 'fragranceNotes', label: 'Fragrance notes', kind: 'text', placeholder: 'e.g. vanilla, citrus, musk' },
] as const;

export type ProfileTraitKey = typeof PROFILE_TRAIT_FIELDS[number]['key'];
export type ProfileTraits = Partial<Record<ProfileTraitKey, string>>;

export function profileTraitTags(traits?: ProfileTraits, translate: (text: string) => string = (text) => text) {
  return PROFILE_TRAIT_FIELDS.map(({ key, label }) => ({
    key,
    text: `${translate(label)}: ${translate(traits?.[key] || 'Not specified')}`,
  }));
}
