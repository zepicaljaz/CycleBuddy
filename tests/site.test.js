import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { REAL_CLIMBS } from '../src/routes/real/data';
import { realRouteIds } from '../src/routes/real/loops';
import { FREE_CLIMBS } from '../src/site/offer';
import { siteClimbs, siteRoutes } from '../src/site/roadsView';

// The homepage's real climbs and routes (src/site): data in step with the game, a picture for each.
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const shots = JSON.parse(readFileSync(path.join(root, 'scripts/site-shots.json'), 'utf8'));

describe('homepage roads', () => {
  it('siteRoads.json is in step with the real roads', () => {
    // Throws (exit 1) when the file differs from what scripts/site-roads.mjs would write.
    execFileSync(process.execPath, [path.join(root, 'scripts/site-roads.mjs'), '--check'], { stdio: 'pipe' });
  });

  it('shows every real climb, each with its own line and picture', () => {
    const shown = siteClimbs().map((c) => c.id);
    expect([...shown].sort()).toEqual(REAL_CLIMBS.map((c) => c.id).sort());
    for (const c of siteClimbs()) {
      expect(c.line.length, c.id).toBeGreaterThan(40);
      expect(c.outline.length, c.id).toBeGreaterThan(100);
      expect(existsSync(path.join(root, 'public/site/climbs', `${c.id}.jpg`)), `public/site/climbs/${c.id}.jpg`).toBe(true);
    }
    expect(shots.climbs.map((s) => s.id).sort()).toEqual([...shown].sort());
  });

  it('shows every real route, each with its picture', () => {
    const shown = siteRoutes().map((r) => r.id);
    expect([...shown].sort()).toEqual(realRouteIds().sort());
    for (const id of shown) expect(existsSync(path.join(root, 'public/site/routes', `${id}.jpg`)), `public/site/routes/${id}.jpg`).toBe(true);
    expect(shots.routes.map((s) => s.id).sort()).toEqual([...shown].sort());
  });

  it('the free climbs are real climbs', () => {
    for (const id of FREE_CLIMBS) expect(REAL_CLIMBS.some((c) => c.id === id), id).toBe(true);
  });

  it('names no race or rider in its own copy', () => {
    const lines = siteClimbs().map((c) => c.line).join(' ');
    for (const word of ['Tour de France', 'Giro', 'Vuelta', 'Pantani', 'Coppi', 'Merckx', 'Zwift', 'Rouvy']) expect(lines).not.toContain(word);
  });
});
