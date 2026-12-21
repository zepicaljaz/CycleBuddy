import logoSvg from '../../logo/cyclebuddy_logo_LIGHT.svg?raw';

const NUMBER = String.raw`(-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?)(?![\d.e])`;
// A path that opens with a relative move ("m x,y" then more pairs, which are relative lines).
const RELATIVE_START = new RegExp(String.raw`^m\s*${NUMBER}[\s,]*${NUMBER}\s*(?=[-\d.])`);

/**
 * The letters of an SVG logo as one path: every path's outline, each made to start with an
 * absolute move so they can follow one another (Inkscape starts most with a relative "m", and its
 * next pairs are relative lines). Holes in the letters stay their own sub-paths.
 */
export function logoOutline(svg: string): string {
  return [...svg.matchAll(/\sd="([^"]+)"/g)]
    .map((match) => match[1]!.replace(/\s+/g, ' ').trim())
    .map((d) => d.replace(RELATIVE_START, 'M $1,$2 l ').replace(/^m/, 'M'))
    .join(' ');
}

/** The CycleBuddy logo's letters (viewBox 210 x 30), for the homepage's way in (homePage.ts, intro). */
export const LOGO_OUTLINE = logoOutline(logoSvg);
