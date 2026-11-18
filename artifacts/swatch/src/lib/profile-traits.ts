export const PROFILE_TRAIT_FIELDS = [
  { key: 'skinUndertone', label: 'Skin undertone', options: ['Cool', 'Neutral', 'Warm', 'Olive', 'Not sure'] },
  { key: 'skinTone', label: 'Skin tone', options: ['Fair', 'Light', 'Light medium', 'Medium', 'Tan', 'Deep', 'Very deep', 'Not sure'] },
  { key: 'skinType', label: 'Skin type', options: ['Normal', 'Dry', 'Oily', 'Combination', 'Sensitive', 'Not sure'] },
  { key: 'hairType', label: 'Hair type', options: ['Straight (Type 1)', 'Wavy (Type 2)', 'Curly (Type 3)', 'Coily (Type 4)', 'Not sure'] },
  { key: 'kibbeBodyType', label: 'Kibbe body type', options: ['Dramatic', 'Soft Dramatic', 'Flamboyant Natural', 'Soft Natural', 'Dramatic Classic', 'Soft Classic', 'Flamboyant Gamine', 'Soft Gamine', 'Theatrical Romantic', 'Romantic', 'Not sure'] },
] as const;

export type ProfileTraitKey = typeof PROFILE_TRAIT_FIELDS[number]['key'];
export type ProfileTraits = Partial<Record<ProfileTraitKey, string>>;

export function profileTraitTags(traits?: ProfileTraits) {
  return PROFILE_TRAIT_FIELDS.map(({ key, label }) => ({
    key,
    text: `${label}: ${traits?.[key] || 'Not specified'}`,
  }));
}
