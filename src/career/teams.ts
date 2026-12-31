import type { BikeBrand } from '../world/bikes';
import type { GlassesId } from '../world/glasses';
import type { HelmetId } from '../world/helmets';
import type { RiderColors } from '../world/riders';
import type { Focus } from './types';

export interface TeamDef {
  id: string;
  name: string;
  focus: Focus;
  nation: string;
  kit: { jersey: string; accent: string; shorts: string; helmet: string; frame: string; bike: BikeBrand };
  sponsors: string;
}

const k = (
  id: string, name: string, focus: Focus, nation: string,
  jersey: string, accent: string, shorts: string, helmet: string, frame: string, bike: BikeBrand, sponsors: string,
): TeamDef => ({ id, name, focus, nation, kit: { jersey, accent, shorts, helmet, frame, bike }, sponsors });

/** The 22 World Tour teams. Career has no other teams. */
export const TEAMS: TeamDef[] = [
  // Helmets take the main colour of the top of the drawn jersey (shoulders and chest), not the accent.
  k('atlas', 'Atlas Emirates', 'stage', 'SLO', '#f4f4f4', '#e10600', '#16171a', '#f4f4f4', '#111111', 'falcora', 'Atlas Air · Novara Steel'),
  k('hive', 'Yellow Hive', 'stage', 'DEN', '#ffe100', '#111111', '#111111', '#f5dc1c', '#111111', 'montvar', 'Hive Bank · Lease Line'),
  k('bullion', 'Red Bullion', 'stage', 'BEL', '#1a2744', '#e10600', '#1a2c35', '#1f444b', '#1a2744', 'nordvik', 'Bullion · Red Rail'),
  k('marine', 'Marine Deca', 'stage', 'FRA', '#22c4b4', '#ffffff', '#1f2447', '#2ac3b4', '#ffffff', 'corsano', 'Marine Deck · Deca Shop'),
  k('northfuel', 'North Fuel', 'stage', 'NOR', '#e3201b', '#ffc31c', '#141416', '#e42a22', '#e3201b', 'zentra', 'North Fuel · Fjord Oil'),
  k('crimson', 'Crimson Trek', 'sprint', 'USA', '#1b67b5', '#ffd100', '#17294f', '#2466b0', '#1b1f27', 'falcora', 'Crimson · Trek Rail'),
  k('pinkedu', 'Pink Education', 'classics', 'COL', '#f4a3c7', '#1b1f27', '#1b1f27', '#ef619f', '#1b1f27', 'montvar', 'Pink Fund · Campus'),
  k('astera', 'Azure Astera', 'stage', 'ESP', '#3ec3ff', '#0a3d66', '#0a3d66', '#29b0cb', '#0a3d66', 'corsano', 'Astera · Steppe Air'),
  k('movara', 'Movara', 'stage', 'ESP', '#0a4ea3', '#7ec8e3', '#1c2350', '#2243a6', '#0a4ea3', 'nordvik', 'Movara · Blue Phone'),
  k('ivory', 'Ivory Hunt', 'classics', 'BEL', '#3c5790', '#ffffff', '#31487a', '#48639b', '#f2f2f2', 'zentra', 'Ivory · Hunt Coffee'),
  k('jayline', 'Jayline', 'stage', 'AUS', '#35b2dc', '#2a2bb0', '#22285c', '#e6f2f6', '#f7f7f7', 'falcora', 'Jayline · Green Ore'),
  k('grenat', 'Grenat', 'stage', 'GBR', '#ee5a28', '#1b2650', '#1b2650', '#e84f2a', '#111111', 'montvar', 'Grenat · Black Salt'),
  k('loire', 'Bleu Loire', 'stage', 'FRA', '#2348ae', '#ffffff', '#223a75', '#2c52b6', '#ffffff', 'corsano', 'Loire Mutual · Blue Grain'),
  k('cobalt', 'Cobalt Step', 'classics', 'BEL', '#123a8f', '#ffffff', '#2158c0', '#2354b6', '#ffffff', 'nordvik', 'Cobalt · Quick Floor'),
  k('pearl', 'Pearl Victors', 'stage', 'SLO', '#d0121a', '#f2c14e', '#2a0a0e', '#ee6c2c', '#1a1a1a', 'zentra', 'Pearl · Victor Gold'),
  k('goldhour', 'Gold Hour', 'stage', 'SUI', '#18181b', '#ee2a30', '#131315', '#222225', '#18181b', 'falcora', 'Gold Hour · Watch Co'),
  k('creditrouge', 'Credit Rouge', 'sprint', 'FRA', '#6f1230', '#f8b91d', '#141216', '#ec392a', '#6f1230', 'montvar', 'Credit Rouge · Bank'),
  k('lottosun', 'Lotto Sun', 'sprint', 'BEL', '#c6ec1c', '#262c5a', '#23284f', '#c9ed26', '#262c5a', 'corsano', 'Lotto Sun · Ticket'),
  k('nordicjet', 'Nordic Jet', 'stage', 'NOR', '#1a54e0', '#ff3f84', '#101430', '#26a0d9', '#33209a', 'nordvik', 'Nordic Jet · Fjord'),
  k('iberiasun', 'Iberia Sun', 'sprint', 'ESP', '#5fb4c6', '#f79a33', '#141c3c', '#64b6c7', '#f2f4f6', 'zentra', 'Iberia Sun · Orange'),
  k('alpinepost', 'Alpine Post', 'classics', 'SUI', '#1f2350', '#d29a45', '#0b0c13', '#272d5e', '#1f2350', 'falcora', 'Alpine Post · Stamp'),
  k('dutchwind', 'Dutch Wind', 'classics', 'NED', '#141c4c', '#ff7a2c', '#101634', '#1c2454', '#141c4c', 'montvar', 'Dutch Wind · Dyke'),
];

/**
 * What a whole team wears on its head, as teams with a sponsor for it do: helmet, glasses, and the colour
 * of their frame and lens. No two teams have the same helmet and glasses together, and teams whose
 * helmets are nearly the same colour have different helmets, so they can be told apart in the bunch.
 */
export const TEAM_GEAR: Record<string, { helmet: HelmetId; glasses: GlassesId; frame: string; lens: string }> = {
  atlas: { helmet: 'scafo', glasses: 'cornice', frame: '#f4f4f4', lens: '#e10600' },
  hive: { helmet: 'cresta', glasses: 'vento', frame: '#f5dc1c', lens: '#2a2d33' },
  bullion: { helmet: 'alveo', glasses: 'duetto', frame: '#e10600', lens: '#ffc23d' },
  marine: { helmet: 'brezza', glasses: 'lama', frame: '#ffffff', lens: '#22c4b4' },
  northfuel: { helmet: 'nido', glasses: 'vento', frame: '#ffc31c', lens: '#e3201b' },
  crimson: { helmet: 'scafo', glasses: 'arco', frame: '#17294f', lens: '#ffd100' },
  pinkedu: { helmet: 'alveo', glasses: 'cornice', frame: '#1b1f27', lens: '#ef619f' },
  astera: { helmet: 'nido', glasses: 'lama', frame: '#0a3d66', lens: '#8fd8ff' },
  movara: { helmet: 'cresta', glasses: 'arco', frame: '#f2f4f6', lens: '#2b6fd6' },
  ivory: { helmet: 'classico', glasses: 'duetto', frame: '#ffffff', lens: '#9aa0a6' },
  jayline: { helmet: 'brezza', glasses: 'vento', frame: '#2a2bb0', lens: '#35b2dc' },
  grenat: { helmet: 'scafo', glasses: 'lama', frame: '#1b2650', lens: '#ee5a28' },
  loire: { helmet: 'nido', glasses: 'cornice', frame: '#ffffff', lens: '#2348ae' },
  cobalt: { helmet: 'alveo', glasses: 'vento', frame: '#ffffff', lens: '#c8202f' },
  pearl: { helmet: 'brezza', glasses: 'arco', frame: '#1a1a1a', lens: '#f2c14e' },
  goldhour: { helmet: 'cresta', glasses: 'duetto', frame: '#18181b', lens: '#d29a45' },
  creditrouge: { helmet: 'classico', glasses: 'cornice', frame: '#f8b91d', lens: '#6f1230' },
  lottosun: { helmet: 'nido', glasses: 'arco', frame: '#262c5a', lens: '#c6ec1c' },
  nordicjet: { helmet: 'scafo', glasses: 'duetto', frame: '#ff3f84', lens: '#1a54e0' },
  iberiasun: { helmet: 'alveo', glasses: 'arco', frame: '#f79a33', lens: '#5fb4c6' },
  alpinepost: { helmet: 'classico', glasses: 'vento', frame: '#d29a45', lens: '#4a4fa0' },
  dutchwind: { helmet: 'brezza', glasses: 'cornice', frame: '#ff7a2c', lens: '#ff7a2c' },
};

export function teamById(id: string): TeamDef | undefined {
  return TEAMS.find((t) => t.id === id);
}

/** Three-letter team code for results. Atlas Emirates becomes AEM. */
export function teamCode(nameOrId: string): string {
  const team = teamById(nameOrId);
  const name = team?.name ?? nameOrId;
  const words = name.split(/[\s-]+/).map((word) => word.replace(/[^A-Za-z]/g, '')).filter((word) => word.length > 0);
  if (words.length >= 2) return (words[0].slice(0, 1) + words[1].slice(0, 2)).toUpperCase();
  return (words[0] ?? 'TM').slice(0, 3).toUpperCase();
}

export interface TeamLevel {
  /** Points in one season that open these teams. */
  need: number;
  title: string;
  text: string;
  teams: string[];
}

/** Which teams take you, and for how many points in one season. Set by the owner, 2026-12-29 (they were 800, 1800 and 3000: one season is not enough for 3000). */
export const TEAM_LEVELS: TeamLevel[] = [
  { need: 0, title: 'Open now', text: 'Smaller teams. You are the leader from the first race.', teams: ['astera', 'pinkedu', 'loire', 'jayline', 'lottosun', 'creditrouge', 'dutchwind', 'nordicjet'] },
  { need: 500, title: 'From 500 points', text: 'Stronger teammates. Score 500 points in one season to open these.', teams: ['cobalt', 'iberiasun', 'alpinepost', 'goldhour', 'pearl', 'northfuel'] },
  { need: 1000, title: 'From 1000 points', text: 'Five teams that fight for the big races. Score 1000 points in one season.', teams: ['crimson', 'grenat', 'marine', 'ivory', 'movara'] },
  { need: 2000, title: 'From 2000 points', text: 'The three best teams in the world. Score 2000 points in one season.', teams: ['atlas', 'hive', 'bullion'] },
];

/** Points in one season that open this team. */
export function teamNeed(teamId: string): number {
  return TEAM_LEVELS.find((level) => level.teams.includes(teamId))?.need ?? 0;
}

/** Teams whose jersey is drawn (kitArt.ts, kitArtMore.ts): all of them. On the road the drawing covers the jersey, stripe and shorts colours above. */
export const DRAWN_KITS: ReadonlySet<string> = new Set([
  'atlas', 'hive', 'bullion', 'marine', 'crimson', 'pinkedu', 'astera', 'movara', 'ivory', 'jayline', 'grenat', 'loire', 'cobalt', 'pearl', 'lottosun',
  'northfuel', 'goldhour', 'creditrouge', 'nordicjet', 'iberiasun', 'alpinepost', 'dutchwind',
]);

export function teamKit(team: TeamDef, skin = '#e0b48f'): RiderColors {
  const gear = TEAM_GEAR[team.id];
  return {
    ...(DRAWN_KITS.has(team.id) && { kit: team.id }),
    jersey: team.kit.jersey,
    jerseyAccent: team.kit.accent,
    shorts: team.kit.shorts,
    helmet: team.kit.helmet,
    frame: team.kit.frame,
    wheels: '#2a2d33',
    shoes: '#f4f4f4',
    skin,
    bike: team.kit.bike,
    helmetModel: gear?.helmet,
    glasses: gear?.glasses,
    glassesFrame: gear?.frame,
    glassesLens: gear?.lens,
  };
}

export const FOCUS_LABEL: Record<Focus, string> = {
  sprint: 'Sprinters',
  classics: 'Classics',
  stage: 'Stage races',
};
