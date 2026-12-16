/**
 * Validates whether a photo URL can be loaded by public web/mobile browsers.
 * Rejects unshareable phone-local URIs (`file://`, `content://`, `ph://`) so
 * broken-image icons never appear on public PG search cards.
 */
export const sanitizeWebPhotoUrl = (url?: string | null): string => {
  if (!url || typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (!trimmed) return '';
  const lower = trimmed.toLowerCase();
  if (
    lower.startsWith('file:') ||
    lower.startsWith('content:') ||
    lower.startsWith('ph://') ||
    lower.startsWith('assets-library:')
  ) {
    return '';
  }
  return trimmed;
};
