// The road picker of Free ride, Hill climb race and Training: what the search finds, the order of
// the list, and that the right side draws a climb and a whole route with real figures.
import { beforeAll, describe, expect, it } from 'vitest';
import { ensureTrack, realClimbRoute } from '../routes/real/build';
import { REAL_CLIMB_MAP } from '../routes/real/data';
import { ensureLoop, realLoopRoute } from '../routes/real/loops';
import { getRoute, REVERSE_SIDE_NAME, type Route } from '../routes/route';
import { gradeColor } from '../ui/dom';
import { roadDetailHtml, type RoadDetail } from './roadDetail';
import { climbShape, lapShape, RIDE_GRADE_KEY, roadProfileSvg } from './roadProfile';
import { matchesQuery, roadPickerHtml, rowsHtml, sortRows, type PickRow, type PickState } from './roadPicker';

const BROKEN = /\bundefined\b|\bNaN\b|\[object Object\]|\bInfinity\b/;

const ROWS: PickRow[] = [
  { id: 'giau', name: 'Passo Giau', lengthM: 9700, gainM: 922, difficulty: 'mountain', grade: 0.095, country: 'Italy', region: 'Veneto' },
  { id: 'vrsic', name: 'Vršič', lengthM: 11500, gainM: 801, difficulty: 'medium', grade: 0.07, country: 'Slovenia', region: 'Upper Carniola' },
  { id: 'huez', name: 'Alpe d’Huez', also: 'Alpe du Geant', lengthM: 13900, gainM: 1111, difficulty: 'mountain', grade: 0.08, country: 'France', region: 'Isère' },
  { id: 'stelvio', name: 'Passo <dello> Stelvio', lengthM: 25300, gainM: 1808, difficulty: 'epic', grade: 0.073, country: 'Italy', region: 'Lombardy' },
];
const state = (extra: Partial<PickState> = {}): PickState => ({ sort: 'distance', desc: true, query: '', ...extra });
const ids = (rows: readonly PickRow[]) => rows.map((row) => row.id);
const find = (query: string) => ids(ROWS.filter((row) => matchesQuery(row, query)));

describe('road picker list', () => {
  it('finds a road by name, place, type or old name, with or without accents', () => {
    expect(find('vrsic')).toEqual(['vrsic']);
    expect(find('Vršič')).toEqual(['vrsic']);
    expect(find("d'huez")).toEqual(['huez']);
    expect(find('geant')).toEqual(['huez']);
    expect(find('isere')).toEqual(['huez']);
    expect(find('passo italy')).toEqual(['giau', 'stelvio']);
    expect(find('epic')).toEqual(['stelvio']);
    expect(find('  ')).toHaveLength(ROWS.length);
    expect(find('mars')).toEqual([]);
  });

  it('sorts by distance, elevation, grade, type and country, both ways', () => {
    expect(ids(sortRows(ROWS, 'distance', true))).toEqual(['stelvio', 'huez', 'vrsic', 'giau']);
    expect(ids(sortRows(ROWS, 'distance', false))).toEqual(['giau', 'vrsic', 'huez', 'stelvio']);
    expect(ids(sortRows(ROWS, 'elevation', false))).toEqual(['vrsic', 'giau', 'huez', 'stelvio']);
    expect(ids(sortRows(ROWS, 'grade', true))).toEqual(['giau', 'huez', 'stelvio', 'vrsic']);
    // Roads of one type or country are by name.
    expect(ids(sortRows(ROWS, 'type', false))).toEqual(['vrsic', 'huez', 'giau', 'stelvio']);
    expect(ids(sortRows(ROWS, 'country', false))).toEqual(['huez', 'stelvio', 'giau', 'vrsic']);
  });

  it('puts one heading over each country, with its count', () => {
    const html = rowsHtml(ROWS, state({ sort: 'country', desc: false }), 'giau', 'climb');
    expect([...html.matchAll(/class="pick-group"[^>]*>([^<]+) <span>(\d+)/g)].map((m) => [m[1], m[2]])).toEqual([['France', '1'], ['Italy', '2'], ['Slovenia', '1']]);
    expect(rowsHtml(ROWS, state(), 'giau', 'climb')).not.toContain('pick-group');
  });

  it('keeps one row in the tab order, also when the search hides the chosen road', () => {
    for (const query of ['', 'france']) {
      const html = rowsHtml(ROWS, state({ query }), 'giau', 'climb');
      expect(html.match(/tabindex="0"/g), query).toHaveLength(1);
    }
    expect(rowsHtml(ROWS, state({ query: 'mars' }), 'giau', 'climb')).toContain('No climb matches that.');
  });

  it('escapes names and the search, and drops a sort the list does not have', () => {
    const s = state({ sort: 'country', query: '"><b>' });
    const html = roadPickerHtml({ rows: ROWS, sorts: ['distance', 'elevation', 'type'], state: s, selected: 'giau', noun: ['climb', 'climbs'] });
    expect(s.sort).toBe('elevation');
    expect(html).not.toContain('"><b>"');
    expect(html).toContain('0 of 4 climbs');
    expect(rowsHtml(ROWS, state(), 'giau', 'climb')).toContain('Passo &lt;dello&gt; Stelvio');
  });
});

describe('road picker, the chosen road', () => {
  const loopId = 'sella-ronda';
  let giau: Route;
  let loop: Route;
  beforeAll(async () => {
    await Promise.all([ensureTrack('giau-selva'), ensureLoop(loopId)]);
    giau = getRoute(realClimbRoute(REAL_CLIMB_MAP.get('giau-selva')!));
    loop = getRoute(realLoopRoute(loopId));
  }, 60_000);

  it('measures a climb from its line to its top', () => {
    const climb = giau.climbs[0];
    const shape = climbShape(giau, climb);
    const gain = shape.kms.reduce((sum, g, k) => sum + g * (k === shape.kms.length - 1 ? shape.lastKm : 1000), 0);
    expect(gain).toBeCloseTo(shape.heights[shape.heights.length - 1] - shape.heights[0], -1);
    expect(Math.min(...shape.outline)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...shape.outline)).toBeLessThanOrEqual(1000);
  });

  it('draws a lap both ways round: the same road, mirrored, with every climb on it', () => {
    for (const reverse of [false, true]) {
      const shape = lapShape(loop, reverse);
      expect(shape.climbs.length).toBeGreaterThan(0);
      for (const c of shape.climbs) {
        expect(c.to, c.name).toBeGreaterThan(c.from);
        expect(c.to, c.name).toBeLessThanOrEqual(1);
        expect(c.name).not.toContain(REVERSE_SIDE_NAME);
        // Every climb ends higher than it starts, this way round.
        const at = (f: number) => shape.heights[Math.round(f * (shape.heights.length - 1))];
        expect(at(c.to), c.name).toBeGreaterThan(at(c.from));
      }
    }
  });

  it('draws the profile in slices of 100 m or less, in the ride\'s own colours', () => {
    const shape = climbShape(giau, giau.climbs[0]);
    expect(shape.lengthM / (shape.heights.length - 1)).toBeLessThan(30);
    expect(lapShape(loop, false).lengthM / (lapShape(loop, false).heights.length - 1)).toBeLessThan(100);
    const known = new Set(RIDE_GRADE_KEY.map((k) => gradeColor(k.at)));
    expect(known.size).toBe(6);
    const fills = [...roadProfileSvg(shape, 700, 260).matchAll(/fill="(#\w+)"/g)].map((m) => m[1]);
    expect(fills.length).toBeGreaterThan(12);
    for (const fill of fills) expect(known.has(fill), fill).toBe(true);
  });

  it('keeps every part in its place, before and after the road file is there', () => {
    const base = { id: 'x', kind: 'climb' as const, name: 'X', where: 'X', line: 'X', lengthM: 1, gainM: 1, estimate: { label: 'Est. climb', time: '' } };
    const labels = (html: string) => [...html.matchAll(/<dt>([^<]+)/g)].map((m) => m[1]);
    const before = labels(roadDetailHtml({ ...base, route: null }, 600, 200));
    expect(before).toEqual(['Length', 'Climbing', 'Average', 'Steepest', 'Hairpins', 'Summit', 'Est. climb']);
    expect(labels(roadDetailHtml({ ...base, route: giau, climb: giau.climbs[0], hairpins: 29 }, 600, 200))).toEqual(before);
  });

  it('shows your best time on a climb, and on the climbs of a route', () => {
    const base = { id: 'x', name: 'X', where: 'X', line: 'X', lengthM: 1, gainM: 1, best: () => ({ timeSec: 754, wkg: 3.5 }) };
    expect(roadDetailHtml({ ...base, kind: 'climb', route: giau, climb: giau.climbs[0] }, 600, 200)).toMatch(/Your best <b>12:34<\/b> 3\.50 W\/kg/);
    expect(roadDetailHtml({ ...base, kind: 'lap', route: loop }, 600, 200)).toContain('<td><b>12:34</b></td>');
  });

  it('offers the other way round on a lap only, never on a real climb', () => {
    const base = { id: 'x', name: 'X', where: 'X', line: 'X', lengthM: 1, gainM: 1, controls: '<input data-reverse>' };
    expect(roadDetailHtml({ ...base, kind: 'lap', route: loop }, 600, 200)).toContain('data-reverse');
    expect(roadDetailHtml({ ...base, kind: 'climb', route: giau, climb: giau.climbs[0] }, 600, 200)).not.toContain('data-reverse');
  });

  it('splits a long list of climbs in two, so it needs no scrolling', async () => {
    await ensureLoop('wall-lanes');
    const base = { id: 'x', kind: 'lap' as const, name: 'X', where: 'X', line: 'X', lengthM: 1, gainM: 1 };
    const lanes = roadDetailHtml({ ...base, route: getRoute(realLoopRoute('wall-lanes')) }, 600, 150);
    expect(lanes.match(/<table/g)).toHaveLength(2);
    expect(lanes.match(/<tr><th scope="row">/g)).toHaveLength(10);
    // Names on the profile never print over each other.
    const names = [...lanes.matchAll(/<text x="([\d.]+)" y="([\d.]+)" class="dp-name" text-anchor="(\w+)">([^<]+)/g)].map((m) => {
      const wide = m[4].length * 7;
      return { x0: Number(m[1]) - (m[3] === 'middle' ? wide / 2 : m[3] === 'end' ? wide : 0), wide, y: Number(m[2]) };
    });
    expect(names.length).toBeGreaterThan(3);
    names.forEach((a, i) => names.slice(i + 1).forEach((b) => expect(a.x0 < b.x0 + b.wide && b.x0 < a.x0 + a.wide && Math.abs(a.y - b.y) < 13).toBe(false)));
  });

  it('renders without a broken value, before and after the road file is there', () => {
    const climb = giau.climbs[0];
    const base = { where: 'Veneto, Italy · Mountain', line: 'A line.', lengthM: 9700, gainM: 922 };
    const details: RoadDetail[] = [
      { ...base, id: 'a', kind: 'climb', name: 'Passo Giau', route: null },
      { ...base, id: 'a', kind: 'climb', name: 'Passo Giau', route: giau, climb, hairpins: 29, sources: ['example.com'], estimate: { label: 'Est. time', time: '45:00' } },
      { ...base, id: 'b', kind: 'lap', name: 'A route', route: loop },
      { ...base, id: 'b', kind: 'lap', name: 'A route', route: loop, reverse: true },
    ];
    for (const d of details) {
      const html = roadDetailHtml(d, 900, 320);
      expect(html.length).toBeGreaterThan(200);
      expect(html.match(BROKEN), d.name).toBeNull();
    }
    expect(roadDetailHtml(details[0], 900, 320)).toContain('Loading the road');
  });
});
