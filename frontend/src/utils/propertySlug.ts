import { PropertySummary } from '../types';

export type PropertyRef = Pick<
  PropertySummary,
  'id' | 'slug' | 'name' | 'localityName' | 'cityName'
>;

/**
 * Converts any property name or text into a clean URL-safe lowercase hyphenated slug.
 */
export const toPropertySlug = (raw?: string | null): string => {
  if (!raw) return '';
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
};

/**
 * Resolves the canonical public URL slug for a PG (never exposing the raw DB UUID when name/slug exists).
 */
export const getPropertySlug = (
  property: Partial<PropertyRef> | null | undefined
): string => {
  if (!property) return '';
  if (property.slug && property.slug.trim()) {
    return toPropertySlug(property.slug);
  }
  const fromName = toPropertySlug(property.name);
  if (fromName) return fromName;
  return property.id || '';
};

/**
 * Matches a property summary/detail against either a URL slug or a legacy UUID/ID.
 */
export const matchesPropertyRef = (
  property: Partial<PropertyRef> | null | undefined,
  ref: string | null | undefined
): boolean => {
  if (!property || !ref) return false;
  const trimmed = ref.trim();
  if (!trimmed) return false;
  if (property.id && property.id === trimmed) return true;
  if (property.slug && property.slug.toLowerCase() === trimmed.toLowerCase()) return true;

  const targetSlug = toPropertySlug(trimmed);
  if (!targetSlug) return false;

  if (toPropertySlug(property.name) === targetSlug) return true;

  const area = property.localityName || property.cityName || '';
  if (area && toPropertySlug(`${property.name || ''} ${area}`) === targetSlug) {
    return true;
  }
  return false;
};
