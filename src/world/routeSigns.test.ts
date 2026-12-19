import { describe, expect, it } from 'vitest';
import { ROUTES } from '../routes/definitions';
import { ensureAllTracks, realClimbRoute } from '../routes/real/build';
import { REAL_CLIMBS } from '../routes/real/data';
import { ensureAllLoops, ensureLoop, realLoopIds, realLoopRoute, realRouteIds } from '../routes/real/loops';
import type { RouteDef } from '../routes/types';
import { distanceRow, distanceText } from './routeSigns';
import { TOWN_NAMES } from './scenery';

await ensureAllTracks();
await ensureAllLoops();
for (const id of realRouteIds()) await ensureLoop(id);

/**
 * Bold sans widths per em (Helvetica Bold, rounded up): wide enough that a board laid out with
 * them fits in every browser font the board may get.
 */
const EM: Record<string, number> = { ' ': 0.28, "'": 0.24, '-': 0.34, '.': 0.28, i: 0.28, j: 0.28, l: 0.28, f: 0.34, t: 0.34, r: 0.4, I: 0.28, J: 0.56, m: 0.9, w: 0.78, M: 0.84, W: 0.95 };
const width = (text: string, size: number): number => {
  let em = 0;
  for (const ch of text.normalize('NFD').replace(/[̀-ͯ]/g, '')) {
    em += EM[ch] ?? (/[0-9]/.test(ch) ? 0.56 : /[a-z]/.test(ch) ? 0.62 : /[A-Z]/.test(ch) ? 0.74 : 0.8);
  }
  return em * size * 1.05;
};

/** Every town a board can name: generated villages and the towns of every road with two or more (a board names the towns ahead). */
function allNames(): string[] {
  const defs: RouteDef[] = [...ROUTES, ...realLoopIds().map(realLoopRoute), ...realRouteIds().map(realLoopRoute), ...REAL_CLIMBS.map(realClimbRoute)];
  const names = new Set(TOWN_NAMES);
  for (const def of defs) {
    const towns = [...(def.towns ?? []), ...(def.extraTowns ?? [])].filter((t) => t.name);
    if (towns.length > 1) for (const t of towns) names.add(t.name);
  }
  return [...names];
}

describe('distance boards', () => {
  const names = allNames();
  // A board is three atlas cells wide and one high (aspect 3).
  const W = 1800;
  const H = 600;

  it('knows the towns', () => {
    expect(names.length).toBeGreaterThan(100);
    expect(names).toContain('Pinefold');
  });

  for (const rows of [1, 2]) {
    for (const us of [false, true]) {
      it(`never paints a town into its distance (${rows} row${rows > 1 ? 's' : ''}${us ? ', miles' : ''})`, () => {
        const rowH = (H * 0.8) / rows;
        let smallest = Infinity;
        let worst = '';
        for (const name of names) {
          const row = distanceRow(width, name, distanceText('45', us), W, rowH);
          expect(row.kmLeft - row.nameRight, name).toBeGreaterThan(rowH * 0.3);
          expect(row.nameRight, name).toBeLessThan(W);
          if (row.nameSize < smallest) { smallest = row.nameSize; worst = name; }
        }
        // Still big enough to read from the saddle: letters at least 12 cm tall on the 96 cm high
        // board, whatever its rows.
        expect(smallest, worst).toBeGreaterThan(H * 0.12);
      });
    }
  }

  it('keeps a short name at full size where it fits', () => {
    const rowH = (H * 0.8) / 2;
    const row = distanceRow(width, 'Lago', '9 km', W, rowH);
    expect(row.nameSize).toBeCloseTo(rowH * 0.8);
    expect(row.kmSize).toBeCloseTo(rowH * 0.8);
  });

  it('paints Pinefold and its 10 km apart (Steepbank Valley, 13.8 km)', () => {
    const rowH = H * 0.8;
    const row = distanceRow(width, 'Pinefold', '10 km', W, rowH);
    expect(row.kmLeft - row.nameRight).toBeGreaterThan(rowH * 0.4);
  });
});
