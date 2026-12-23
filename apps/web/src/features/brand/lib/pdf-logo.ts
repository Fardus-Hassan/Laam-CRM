/** Light-mode mark for white PDF / print pages. Never use the dark-mode logo here. */
export const LIGHT_MODE_LOGO_PATH = '/images/brand/white-mode-logo.png';

export function lightModeLogoUrl(light?: string | null): string {
  return light?.trim() || LIGHT_MODE_LOGO_PATH;
}

/** Brand files on the CDN have no CORS headers, so PDF canvas loading must stay same-origin. */
export function sameOriginPdfAssetUrl(url: string): string {
  if (typeof window === 'undefined') return url;
  try {
    const absolute = new URL(url, window.location.origin);
    if (absolute.hostname === 'files.laamcrm.io') {
      return `/files${absolute.pathname}${absolute.search}`;
    }
    return absolute.href;
  } catch {
    return url;
  }
}
