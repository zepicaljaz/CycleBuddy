import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { REAL_CLIMBS } from '../src/routes/real/data';
import { realRouteIds } from '../src/routes/real/loops';
import { FREE_CLIMBS, PLAN_FEATURES, PRICE_NOTES } from '../src/site/offer';
import { pricingMain } from '../src/site/pricingPage';
import { siteClimbs, siteRoutes } from '../src/site/roadsView';

// The homepage's real climbs and routes (src/site): data in step with the game.
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

describe('homepage roads', () => {
  it('siteRoads.json is in step with the real roads', () => {
    // Throws (exit 1) when the file differs from what scripts/site-roads.mjs would write.
    execFileSync(process.execPath, [path.join(root, 'scripts/site-roads.mjs'), '--check'], { stdio: 'pipe' });
  });

  it('shows every real climb, each with its own line and its road from foot to summit', () => {
    const shown = siteClimbs().map((c) => c.id);
    expect([...shown].sort()).toEqual(REAL_CLIMBS.map((c) => c.id).sort());
    for (const c of siteClimbs()) {
      expect(c.line.length, c.id).toBeGreaterThan(40);
      expect(c.outline.length, c.id).toBeGreaterThan(100);
      // Not the track's way up and back down: the rider dot on the map follows the profile, foot to summit.
      const o = c.outline;
      expect(Math.hypot(o[0] - o[o.length - 2], o[1] - o[o.length - 1]), c.id).toBeGreaterThan(200);
    }
  });

  it('shows every real route with its road and profile', () => {
    const shown = siteRoutes();
    expect(shown.map((r) => r.id).sort()).toEqual(realRouteIds().sort());
    for (const r of shown) {
      expect(r.outline.length, r.id).toBeGreaterThan(100);
      expect(r.profile.length, r.id).toBeGreaterThan(100);
    }
  });

  it('the free climbs are real climbs', () => {
    for (const id of FREE_CLIMBS) expect(REAL_CLIMBS.some((c) => c.id === id), id).toBe(true);
  });

  it('names no race or rider in its own copy', () => {
    const lines = siteClimbs().map((c) => c.line).join(' ');
    for (const word of ['Tour de France', 'Giro', 'Vuelta', 'Pantani', 'Coppi', 'Merckx', 'Zwift', 'Rouvy']) expect(lines).not.toContain(word);
  });
});

describe('pricing page', () => {
  it('compares every feature and says how paying works', () => {
    const html = pricingMain();
    const rows = PLAN_FEATURES.flatMap((group) => group.rows);
    expect((html.match(/<th scope="row">/g) ?? []).length).toBe(rows.length);
    for (const row of rows) expect(html).toContain(row.what.replace(/&/g, '&amp;'));
    for (const note of PRICE_NOTES) expect(html).toContain(note.title);
    // A feature in Free is in Premium too.
    for (const row of rows) if (row.free) expect(row.premium, row.what).toBeTruthy();
  });
});
