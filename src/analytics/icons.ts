import type { RideKind } from './model';

/**
 * Line icons for the Analytics page: one 24 px grid, round strokes in `currentColor`, so a colour or size set
 * in CSS (`.ic`) is all an icon needs. They mark things that carry meaning (the kind of ride, a number's
 * unit, an action), not every row's decoration.
 */
function icon(body: string, className = 'ic'): string {
  return `<svg class="${className}" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
}

export const ICONS = {
  /** A bicycle: a free ride. */
  free: icon('<circle cx="6" cy="16" r="3.6"/><circle cx="18" cy="16" r="3.6"/><path d="M6 16h6l-2-8h6l2 8M10 8l-4 8m6 0 4-8M8.5 6h3M16 8l1.5-2.5h2"/>'),
  /** Rising blocks, like a workout's steps: a training session. */
  train: icon('<path d="M5 20v-5M10 20V9M15 20v-8M20 20V5"/>'),
  /** A mountain with a flag on it: a hill-climb race. */
  race: icon('<path d="M2.5 20 9.5 8l4 6.5 2.5-4 5.5 9.5Z"/><path d="M9.5 8V3.5l4 1.5-4 1.5"/>'),
  /** A trophy: a career stage. */
  career: icon('<path d="M8 4h8v5a4 4 0 0 1-8 0Z"/><path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M10 17h4M8.5 20h7"/>'),
  /** Two points on a winding road. */
  distance: icon('<circle cx="6" cy="18" r="2"/><circle cx="18" cy="6" r="2"/><path d="M8 18h6a3 3 0 0 0 0-6h-4a3 3 0 0 1 0-6h6"/>'),
  time: icon('<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3 2"/>'),
  climb: icon('<path d="M3 17l6-6 4 4 8-8M15 7h6v6"/>'),
  power: icon('<path d="M13 3 5 13.5h6L10 21l8-10.5h-6Z"/>'),
  load: icon('<path d="M4 17a8 8 0 1 1 16 0"/><path d="m12 17 4-5"/>'),
  /** A stopwatch: a timed climb. */
  stopwatch: icon('<circle cx="12" cy="13.5" r="7"/><path d="M12 10v4l2.5 1.5M9.5 3h5M12 3v3.5"/>'),
  rides: icon('<path d="M4 6h16M4 12h16M4 18h10"/>'),
  heart: icon('<path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.4a4.3 4.3 0 0 1 7.5 2.4C19.5 15.4 12 20 12 20Z"/>'),
  chevron: icon('<path d="m6 9 6 6 6-6"/>', 'ic chev-ic'),
  download: icon('<path d="M12 4v11m0 0-4-4m4 4 4-4M5 20h14"/>'),
  upload: icon('<path d="M12 15V4m0 0L8 8m4-4 4 4M5 20h14"/>'),
  trash: icon('<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6"/>'),
} as const;

export function kindIcon(kind: RideKind): string {
  return ICONS[kind];
}
