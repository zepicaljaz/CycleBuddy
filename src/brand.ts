import logoUrl from '../logo/cyclebuddy_logo_LIGHT.svg';

/** The logo's file, for CSS that draws it (the homepage's way in, site.css .intro-*). */
export const BRAND_LOGO_URL = logoUrl;

export function brandLogo(): string {
  return `<img class="brand-logo" src="${logoUrl}" alt="CycleBuddy" width="238" height="34" />`;
}
