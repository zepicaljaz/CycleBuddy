import { describe, expect, it } from 'vitest';
import { excerptRoute, getRoute, nearWork, ROUTE_DS, WORK_BRIDGE, WORK_GALLERY, WORK_TUNNEL } from '../route';
import type { RoadWork } from '../types';
import { ensureAllTracks, hasRealRoad, realClimbRoute } from './build';
import { REAL_CLIMB_MAP, REAL_CLIMBS } from './data';
import { isRealRoute } from './loops';

// Real-road tracks load on demand in the game (routes/real/build.ts); these tests build them synchronously.
await ensureAllTracks();

const files = import.meta.glob<{ source: string; works: (RoadWork & { length: number })[] }>('./works/*.json', { eager: true, import: 'default' });
const byId = new Map(Object.entries(files).map(([path, f]) => [path.replace(/^.*\/(.+)\.json$/, '$1'), f]));

describe('tunnels, galleries, bridges and toll booths on the real roads', () => {
  it('has a file only for real roads and real routes, each credited to OpenStreetMap', () => {
    expect(byId.size).toBeGreaterThan(0);
    for (const [id, f] of byId) {
      expect(hasRealRoad(id) || isRealRoute(id), id).toBe(true);
      expect(f.source).toMatch(/OpenStreetMap/);
      for (const w of f.works) {
        expect(['tunnel', 'gallery', 'bridge', 'toll'], id).toContain(w.kind);
        expect(w.to, id).toBeGreaterThanOrEqual(w.from);
        // From OpenStreetMap, or placed by hand with the reason (works.mjs EXTRA).
        if (!w.note) expect(w.osm?.length, `${id} OSM ids`).toBeGreaterThan(0);
        if (w.kind === 'toll') expect(Math.abs(w.side ?? 0), `${id} toll side`).toBe(1);
      }
    }
  });

  it('lists the mapped tunnels on the roads that have them', () => {
    const tunnels = (id: string) => byId.get(id)?.works.filter((w) => w.kind === 'tunnel').map((w) => w.length) ?? [];
    // OpenStreetMap, tunnel=yes on the ridden line (works.mjs prints them).
    expect(tunnels('mangart-log-pod-mangartom')).toEqual([137, 283, 35, 183, 133]);
    expect(tunnels('stelvio-prato')).toEqual([25, 348]);
    // Giau's three are avalanche galleries (published descriptions), though OSM tags them tunnel=yes.
    expect(tunnels('giau-selva')).toEqual([]);
    expect(byId.get('giau-selva')!.works.filter((w) => w.kind === 'gallery').map((w) => w.length)).toEqual([41, 40, 179]);
    expect(tunnels('gavia-ponte-di-legno')).toEqual([534]);
    // The 49 m OpenStreetMap calls a tunnel is a covered passage under a square, drawn by world/alpeDHuez.ts.
    expect(tunnels('alpe-dhuez-bourg-doisans')).toEqual([]);
    expect(tunnels('covadonga-cangas')).toEqual([27]);
    expect(tunnels('furka-oberwald')).toEqual([46]);
    // The three tunnels near the summit, the profile chart's "gallerie".
    expect(tunnels('zoncolan-ovaro')).toEqual([147, 68, 113]);
    // Hautacam has no tunnel, only its two stream bridges.
    expect(tunnels('hautacam-ayros-arbouix')).toEqual([]);
    expect(byId.get('hautacam-ayros-arbouix')!.works.filter((w) => w.kind === 'bridge').map((w) => w.length)).toEqual([16, 14]);
    // The second is not tagged in OSM (works.mjs EXTRA).
    expect(tunnels('monte-grappa-semonzo')).toEqual([23, 27]);
    // Fedaia: beside the Sottoguda gorge and behind the pass; its long gallery is `covered=yes` in OSM.
    expect(tunnels('fedaia-caprile')).toEqual([258, 21]);
    expect(byId.get('fedaia-caprile')!.works.filter((w) => w.kind === 'gallery').map((w) => w.length)).toEqual([273]);
    // OSM tags one on Sa Calobra, but the road there is open (NOT_TUNNELS).
    expect(tunnels('sa-calobra')).toEqual([]);
    // La Bonette: no tunnel, five bridges over the Ubaye, the Pont des Mâts gorge and the Abriès streams.
    expect(tunnels('bonette-jausiers')).toEqual([]);
    expect(byId.get('bonette-jausiers')!.works.map((w) => [w.kind, w.length])).toEqual([['bridge', 25], ['bridge', 30], ['bridge', 35], ['bridge', 27], ['bridge', 14]]);
    expect(byId.get('madeleine-la-chambre')!.works.filter((w) => w.kind === 'gallery')).toHaveLength(1);
    expect(byId.get('vrsic-kranjska-gora')!.works.filter((w) => w.kind === 'tunnel')).toHaveLength(0);
    // Real routes: only road tunnels, never a footway, cycle path or car park beside the road.
    expect(tunnels('lake-annecy')).toEqual([]);
    // The 12 m one at Bordils is the railway bridge over the GIV-6701 (works.mjs NOT_TUNNELS).
    expect(tunnels('els-angels')).toEqual([19]);
    // The two below the Pordoi carry ski pistes over the road: low underpasses, no rock face.
    expect(byId.get('sella-ronda')!.works.filter((w) => w.kind === 'tunnel').map((w) => w.underpass)).toEqual([true, true]);
  });

  it('gives a bridge a height and arch span only where they are published', () => {
    const tall = [...byId.values()].flatMap((f) => f.works.filter((w) => w.height || w.span));
    // Viadukt Predel: 85 m arch, 60 m over the gorge (works.mjs BRIDGE_FACTS, with sources).
    expect(tall.map((w) => [w.name, w.height, w.span])).toEqual([['Viadukt Predel', 60, 85]]);
    for (const w of tall) expect(w.span!).toBeLessThan(w.to - w.from);
  });

  for (const c of REAL_CLIMBS.filter((x) => byId.has(x.id))) {
    it(`${c.id}: marks each structure on the way up and the way down`, () => {
      const route = getRoute(realClimbRoute(c));
      const list = byId.get(c.id)!.works;
      expect(route.works).toHaveLength(list.length);
      const marked = list.some((w) => w.kind !== 'toll');
      expect(route.work !== null).toBe(marked);
      for (const w of route.works) {
        const mid = (w.from + w.to) / 2;
        expect(mid, `${w.kind} within the lap`).toBeLessThan(route.length);
        if (w.kind === 'toll') continue;
        const i = Math.round(mid / ROUTE_DS);
        const code = w.kind === 'tunnel' ? WORK_TUNNEL : w.kind === 'gallery' ? WORK_GALLERY : WORK_BRIDGE;
        if (w.to - w.from >= 2 * ROUTE_DS) expect(route.work![i], `${w.kind} at ${Math.round(w.from)} m`).toBe(code);
        if (w.kind === 'bridge') expect(route.coveredAt(mid)).toBe(0);
        else if (w.to - w.from >= 2 * ROUTE_DS) expect(route.coveredAt(mid)).toBe(code);
      }
      // Every sample laid on the way up carries the same mark as the road under it.
      const back = route.retraceOf!;
      for (let i = 0; i < route.count; i++) {
        if (back[i] < 0) continue;
        expect(route.work?.[i] ?? 0).toBe(route.work?.[Math.round(back[i]) % route.count] ?? 0);
      }
    });
  }

  it('keeps the marks on a piece cut out of the road', () => {
    const route = getRoute(realClimbRoute(REAL_CLIMB_MAP.get('mangart-log-pod-mangartom')!));
    const t = route.works.find((w) => w.kind === 'tunnel')!;
    const { route: piece } = excerptRoute(route, t.from - 500, t.to + 500);
    const moved = piece.works.find((w) => w.osm?.[0] === t.osm?.[0])!;
    expect(moved.from).toBeCloseTo(500, -1);
    expect(piece.coveredAt((moved.from + moved.to) / 2)).toBe(WORK_TUNNEL);
    expect(nearWork(piece, Math.round(moved.from / ROUTE_DS), 4)).toBe(true);
  });
});
