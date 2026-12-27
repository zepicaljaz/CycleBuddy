import type { RoadBody } from '../ai/road';
import type { RiderColors } from '../world/riders';
import type { RaceDef } from './calendar';
import type { ChampionArt } from './kitArtChampions';
import type { LeaderArt } from './kitArtLeaders';
import type { Champions, JerseyColor } from './types';

export interface Paintable {
  colors: RiderColors;
  sprintPts: number;
  komPts: number;
  road: RoadBody | null;
}

export interface PaintContext {
  /** Overnight race leader. Null on stage 1 and in one-day races. */
  gcId: string | null;
  /** General classification, best first. The jersey moves to the next starter if the leader is not racing. */
  gcOrder?: string[];
  /** Best young riders, best first. The jersey passes the rider who already wears a higher one. */
  youthIds: string[];
  sprintBase: Record<string, number>;
  komBase: Record<string, number>;
  jersey: JerseyColor;
  champions: Champions;
  /** This stage is a time trial. */
  timeTrial: boolean;
  /** Set when the race is itself a championship. */
  champ?: RaceDef['champ'];
}

/**
 * Whose champion's jersey counts today, as in the UCI rules (1.3.059, 1.3.063, 1.3.070): the road
 * title in road races and road stages only, the time trial title in time trials only. At a
 * championship everybody rides in national colours; only the reigning world champion keeps the
 * jersey, at the European one. A title ends where the next edition starts.
 */
export function championsToday({ champions, timeTrial, champ }: Pick<PaintContext, 'champions' | 'timeTrial' | 'champ'>): { world?: string; euro?: string } {
  if (champ === 'world-road' || champ === 'world-tt') return {};
  const world = timeTrial ? champions.worldTt : champions.worldRoad;
  return champ ? { world } : { world, euro: timeTrial ? champions.euroTt : champions.euroRoad };
}

function coat(base: RiderColors, jersey: string, accent: string, shorts: string, helmet: string, frame: string): RiderColors {
  const next = { ...base, jersey, jerseyAccent: accent, shorts, helmet, frame, wheels: frame };
  // A leader's, champion's or national jersey covers the team's drawn one.
  delete next.kit;
  delete next.polka;
  return next;
}

export type LeadId = LeaderArt['id'] | ChampionArt['id'];
/** The drawn leaders' and champions' jerseys (kitArtLeaders.ts, kitArtChampions.ts): colour, stripe and shorts for the moment before the image is in. Helmet and bike take the colour. */
export const LEAD_COLORS: Record<LeadId, [jersey: string, accent: string, shorts: string]> = {
  leadyellow: ['#f8d714', '#232427', '#232427'],
  leadpink: ['#ee8b9c', '#8f3554', '#23263a'],
  leadred: ['#dc1f2b', '#f3f2ee', '#232427'],
  leadgreen: ['#22a84f', '#f3f2ee', '#232427'],
  leadpolka: ['#f5f4f1', '#d3222b', '#232427'],
  champworld: ['#f5f4f1', '#d8232a', '#232427'],
  champeuro: ['#1d57b3', '#f2bd35', '#182140'],
};

export function wearLead(base: RiderColors, id: LeadId): RiderColors {
  const [jersey, accent, shorts] = LEAD_COLORS[id];
  return { ...coat(base, jersey, accent, shorts, jersey, jersey), kit: id, ...(id === 'leadpolka' && { polka: accent }) };
}

function leaderKit(base: RiderColors, kind: 'gc' | 'sprint' | 'kom' | 'youth' | 'world' | 'euro', jersey: JerseyColor): RiderColors {
  if (kind === 'gc') return wearLead(base, jersey === 'pink' ? 'leadpink' : jersey === 'red' ? 'leadred' : 'leadyellow');
  if (kind === 'sprint') return wearLead(base, 'leadgreen');
  if (kind === 'kom') return wearLead(base, 'leadpolka');
  if (kind === 'youth') return coat(base, '#f4f4f4', '#c8c8c8', '#f4f4f4', '#f4f4f4', '#f4f4f4');
  return wearLead(base, kind === 'world' ? 'champworld' : 'champeuro');
}

function same(a: RiderColors, b: RiderColors): boolean {
  return a.jersey === b.jersey && a.jerseyAccent === b.jerseyAccent && a.shorts === b.shorts && a.frame === b.frame && a.helmet === b.helmet && a.polka === b.polka && a.kit === b.kit;
}

function bestId(rows: { id: string; pts: number }[], taken: Set<string>): string | null {
  let id: string | null = null;
  let pts = 0;
  for (const row of rows) {
    if (row.pts > pts && !taken.has(row.id)) {
      pts = row.pts;
      id = row.id;
    }
  }
  return id;
}

/** Dress classification leaders, then champions: a leader's jersey goes first, world before European. Returns true when any kit changed. */
export function paintKits(riders: Paintable[], ctx: PaintContext): boolean {
  const sprintRows: { id: string; pts: number }[] = [];
  const komRows: { id: string; pts: number }[] = [];
  for (const rider of riders) {
    const id = rider.road?.riderId;
    if (!id) continue;
    sprintRows.push({ id, pts: (ctx.sprintBase[id] ?? 0) + rider.sprintPts });
    komRows.push({ id, pts: (ctx.komBase[id] ?? 0) + rider.komPts });
  }
  const taken = new Set<string>();
  const present = new Set(riders.map((rider) => rider.road?.riderId).filter((id): id is string => !!id));
  const gcWear = ctx.jersey === 'none' ? null : [ctx.gcId, ...(ctx.gcOrder ?? [])].find((id) => !!id && present.has(id)) ?? null;
  if (gcWear) taken.add(gcWear);
  const sprintId = bestId(sprintRows, taken);
  if (sprintId) taken.add(sprintId);
  const komId = bestId(komRows, taken);
  if (komId) taken.add(komId);
  const youthId = ctx.youthIds.find((id) => !taken.has(id)) ?? null;

  const title = championsToday(ctx);

  let dirty = false;
  for (const rider of riders) {
    const body = rider.road;
    if (!body) continue;
    const id = body.riderId;
    let next = body.kit;
    let badge = '';
    if (id === gcWear) {
      next = leaderKit(body.kit, 'gc', ctx.jersey);
      badge = ctx.jersey === 'pink' ? 'P' : ctx.jersey === 'red' ? 'R' : 'Y';
    } else if (id === sprintId) {
      next = leaderKit(body.kit, 'sprint', ctx.jersey);
      badge = 'S';
    } else if (id === komId) {
      next = leaderKit(body.kit, 'kom', ctx.jersey);
      badge = 'M';
    } else if (id === youthId) {
      next = leaderKit(body.kit, 'youth', ctx.jersey);
      badge = 'W';
    } else if (id === title.world) {
      next = leaderKit(body.kit, 'world', ctx.jersey);
      badge = 'C';
    } else if (id === title.euro) {
      next = leaderKit(body.kit, 'euro', ctx.jersey);
      badge = 'E';
    }
    body.badge = badge;
    if (!same(rider.colors, next)) {
      rider.colors = next;
      dirty = true;
    }
  }
  return dirty;
}

export const NATION_KIT: Record<string, { jersey: string; accent: string; shorts: string }> = {
  SLO: { jersey: '#ffffff', accent: '#005da4', shorts: '#ed1c24' },
  DEN: { jersey: '#c60c30', accent: '#ffffff', shorts: '#c60c30' },
  BEL: { jersey: '#000000', accent: '#fdda24', shorts: '#ef3340' },
  FRA: { jersey: '#002395', accent: '#ffffff', shorts: '#ed2939' },
  ESP: { jersey: '#c60b1e', accent: '#ffc400', shorts: '#c60b1e' },
  ITA: { jersey: '#009246', accent: '#ffffff', shorts: '#ce2b37' },
  GBR: { jersey: '#012169', accent: '#ffffff', shorts: '#cf142b' },
  NED: { jersey: '#ff7f00', accent: '#ffffff', shorts: '#21468b' },
  NOR: { jersey: '#ba0c2f', accent: '#ffffff', shorts: '#00205b' },
  AUS: { jersey: '#00843d', accent: '#ffcd00', shorts: '#012169' },
  COL: { jersey: '#fcd116', accent: '#003893', shorts: '#ce1126' },
  USA: { jersey: '#3c3b6e', accent: '#ffffff', shorts: '#b22234' },
  GER: { jersey: '#000000', accent: '#dd0000', shorts: '#ffce00' },
  SUI: { jersey: '#d52b1e', accent: '#ffffff', shorts: '#d52b1e' },
  POR: { jersey: '#006600', accent: '#ffcc00', shorts: '#ff0000' },
  MEX: { jersey: '#006847', accent: '#ffffff', shorts: '#ce1126' },
};

export function nationColors(base: RiderColors, nation: string): RiderColors {
  const kit = NATION_KIT[nation] ?? { jersey: '#1f4e9c', accent: '#ffffff', shorts: '#1f4e9c' };
  return coat(base, kit.jersey, kit.accent, kit.shorts, kit.jersey, kit.accent);
}
