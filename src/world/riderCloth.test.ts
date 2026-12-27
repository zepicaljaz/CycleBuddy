import { describe, expect, it } from 'vitest';
import { WORLD_KITS } from '../career/kitArt';
import { LEADER_KITS } from '../career/kitArtLeaders';
import { MORE_KITS } from '../career/kitArtMore';
import { LEAD_COLORS, nationColors, paintKits, type Paintable } from '../career/jerseys';
import { DRAWN_KITS, TEAMS, teamById, teamKit } from '../career/teams';
import type { Detail } from './geometry';
import { ATLAS, type Region } from './kitAtlas';
import { KIT_IDS, LEAD_KIT_IDS } from './kitTextures';
import { buildKitJersey, buildKitShorts } from './riderCloth';
import { buildHips } from './riderHips';

const FIGURES = Object.keys(import.meta.glob('../assets/kits/figures/*.webp')).map((f) => f.split('/').pop()!.replace('.webp', ''));
const PANELS: [string, Region][] = (['front', 'back', 'legL', 'legR', 'sleeveL', 'sleeveR'] as const).map((p) => [p, ATLAS[p]]);
const panelOf = (u: number, v: number) =>
  PANELS.find(([, r]) => u * ATLAS.w >= r.x && u * ATLAS.w <= r.x + r.w && v * ATLAS.h >= r.y && v * ATLAS.h <= r.y + r.h)?.[0];

describe('drawn team kits', () => {
  it('has a drawing, a baked cloth and a picture for the same teams', () => {
    const drawn = [...DRAWN_KITS].sort();
    expect([...WORLD_KITS, ...MORE_KITS].map((k) => k.team).sort()).toEqual(drawn);
    expect([...KIT_IDS]).toEqual(drawn);
    expect(FIGURES.sort()).toEqual(drawn);
    for (const team of TEAMS) expect(teamKit(team).kit).toBe(DRAWN_KITS.has(team.id) ? team.id : undefined);
  });

  it("has a drawing, a baked cloth and colours for the same leaders' jerseys", () => {
    const drawn = LEADER_KITS.map((k) => k.id).sort();
    expect([...LEAD_KIT_IDS]).toEqual(drawn);
    expect(Object.keys(LEAD_COLORS).sort()).toEqual(drawn);
    for (const id of drawn) expect(KIT_IDS).not.toContain(id);
  });

  it("dresses the leaders of a race in their drawn jerseys, one rider each", () => {
    const kit = teamKit(teamById('hive')!);
    const field = ['a', 'b', 'c', 'd'].map((riderId) => ({ colors: { ...kit }, sprintPts: 0, komPts: 0, road: { riderId, kit } }) as unknown as Paintable);
    const ctx = { gcId: 'a', youthIds: [], sprintBase: { a: 50, b: 40 }, komBase: { a: 30, b: 20, c: 10 }, champions: {} as never };
    for (const [jersey, lead] of [['yellow', 'leadyellow'], ['pink', 'leadpink'], ['red', 'leadred']] as const) {
      paintKits(field, { ...ctx, jersey });
      expect(field.map((r) => r.colors.kit)).toEqual([lead, 'leadgreen', 'leadpolka', 'hive']);
      // The dots over a plain jersey stand in until the drawn one is loaded.
      expect(field.map((r) => !!r.colors.polka)).toEqual([false, false, true, false]);
    }
  });

  it('gives way to national and leader jerseys, and comes back after', () => {
    const kit = teamKit(teamById('hive')!);
    expect(nationColors(kit, 'SLO').kit).toBeUndefined();
    const rider = { colors: { ...kit }, sprintPts: 0, komPts: 0, road: { riderId: 'a', kit } } as unknown as Paintable;
    const ctx = { gcId: 'a', youthIds: [], sprintBase: {}, komBase: {}, jersey: 'yellow' as const, champions: {} as never };
    expect(paintKits([rider], ctx)).toBe(true);
    expect(rider.colors.kit).toBe('leadyellow');
    expect(paintKits([rider], { ...ctx, gcId: null })).toBe(true);
    expect(rider.colors.kit).toBe('hive');
  });

  for (const detail of [0, 1, 2] as Detail[]) {
    it(`keeps every triangle of the rider's cloth on one panel, detail ${detail}`, () => {
      const seen = new Set<string>();
      for (const part of [...buildKitJersey(detail), ...buildKitShorts(detail)]) {
        const uv = part.geom.getAttribute('uv');
        expect(uv.count).toBe(part.geom.getAttribute('position').count);
        for (let i = 0; i < uv.count; i += 3) {
          const p = [0, 1, 2].map((k) => panelOf(uv.getX(i + k), uv.getY(i + k)));
          expect(p[0]).toBeDefined();
          expect(new Set(p).size).toBe(1);
          seen.add(p[0]!);
        }
      }
      expect(seen.size).toBe(6);
    });

    it(`bends the drawn shorts like the plain ones, detail ${detail}`, () => {
      const plain = buildHips(detail).shorts[0].geom;
      const drawn = buildKitShorts(detail)[0].geom;
      const list = (g: typeof plain) => {
        const p = g.getAttribute('position');
        const w = g.getAttribute('hipW');
        return Array.from({ length: p.count }, (_, i) => [p.getX(i), p.getY(i), p.getZ(i), w.getX(i)].map((n) => n.toFixed(4)).join()).sort();
      };
      expect(list(drawn)).toEqual(list(plain));
    });
  }
});
