import type { Product } from './data';
export const listedSkinTypes = (p: Product) => p.listingDetails?.skinTypes ?? p.skincare?.skinTypes ?? [];
export const listedHairTypes = (p: Product) => p.listingDetails?.hairTypes ?? p.haircare?.hairTypes ?? [];
export const listedConcerns = (p: Product) => p.listingDetails?.concerns ?? [...(p.skincare?.concerns ?? []), ...(p.haircare?.concerns ?? [])];
export const listedNotes = (p: Product) => p.listingDetails?.fragranceNotes ?? p.fragranceNotes ?? [];
