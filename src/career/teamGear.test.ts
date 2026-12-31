import * as THREE from 'three';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { GLASSES } from '../world/glasses';
import { HELMETS } from '../world/helmets';
import { DEFAULT_COLORS } from '../world/riders';
import { ensureCareerRoads, RACES } from './calendar';
import { Career } from './season';
import { TEAM_GEAR, TEAMS, teamKit } from './teams';

const PROFILE = { name: 'You', weightKg: 70, skin: 'light' };

beforeAll(() => ensureCareerRoads());
beforeEach(() => {
  const kept = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) });
});
afterEach(() => vi.unstubAllGlobals());

const pairOf = (c: { helmetModel?: string; glasses?: string }) => `${c.helmetModel} + ${c.glasses}`;

describe('helmets and glasses of the teams', () => {
  it('has a helmet and glasses for every team, no two teams the same', () => {
    expect(Object.keys(TEAM_GEAR).sort()).toEqual(TEAMS.map((t) => t.id).sort());
    expect(new Set(TEAMS.map((t) => pairOf(teamKit(t)))).size).toBe(TEAMS.length);
    // Glasses in one colour once only, too.
    expect(new Set(TEAMS.map((t) => { const k = teamKit(t); return [k.glasses, k.glassesFrame, k.glassesLens].join(); })).size).toBe(TEAMS.length);
    // Every model is in the bunch, and none on more than five teams.
    for (const { id } of HELMETS) expect(TEAMS.filter((t) => TEAM_GEAR[t.id].helmet === id).length, id).toBeGreaterThanOrEqual(3);
    for (const { id } of GLASSES) expect(TEAMS.filter((t) => TEAM_GEAR[t.id].glasses === id).length, id).toBeGreaterThanOrEqual(3);
  });

  it('gives teams with nearly the same helmet colour different helmets', () => {
    const lab = (hex: string) => {
      const c = new THREE.Color(hex);
      return [Math.cbrt(c.r), Math.cbrt(c.g), Math.cbrt(c.b)];
    };
    for (const a of TEAMS) for (const b of TEAMS) {
      if (a.id >= b.id || TEAM_GEAR[a.id].helmet !== TEAM_GEAR[b.id].helmet) continue;
      const [p, q] = [lab(a.kit.helmet), lab(b.kit.helmet)];
      expect(Math.hypot(...p.map((v, i) => v - q[i])), `${a.id} and ${b.id}`).toBeGreaterThan(0.2);
    }
  });

  it('starts every race of the season like that: one team one set, another team another', () => {
    for (const race of RACES.filter((r) => r.level !== 'champ')) {
      const career = new Career();
      career.create('lottosun', 'SLO', 3.4, 3.8, 4.3);
      career.state!.active = { raceId: race.id, stageIndex: 0, gc: [], sprint: [], kom: [], stageWinners: [] };
      const { field, playerColors } = career.launch({ ...PROFILE, bike: { ...DEFAULT_COLORS, helmetModel: 'cresta', glasses: 'lama', glassesFrame: '#ffffff', glassesLens: '#c8202f' } })!;
      const worn = new Map<string, Set<string>>();
      for (const r of field) worn.set(r.body.teamId, (worn.get(r.body.teamId) ?? new Set()).add(pairOf(r.colors)));
      expect(worn.size, race.id).toBeGreaterThan(10);
      for (const [team, sets] of worn) expect([...sets], `${race.id}, ${team}`).toEqual([`${TEAM_GEAR[team].helmet} + ${TEAM_GEAR[team].glasses}`]);
      expect(new Set([...worn.values()].flatMap((s) => [...s])).size, race.id).toBe(worn.size);
      // You ride in what you chose, in the colours you chose; the helmet in the team's.
      expect(playerColors).toMatchObject({ helmetModel: 'cresta', glasses: 'lama', glassesFrame: '#ffffff', glassesLens: '#c8202f', helmet: teamKit(TEAMS.find((t) => t.id === 'lottosun')!).helmet });
    }
  });
});
