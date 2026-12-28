/**
 * The pieces the Career lists share: jerseys, flags, champions' titles, stars, ratings and the two
 * team tables. Every list has fixed column widths, so nothing moves with what a row holds.
 */
import { flagSrc, nationName } from './flags';
import { championPicture, teamPicture } from './kitPictures';
import { riderName, ridersOf, teamBest, teamPower, teamSkill, teamStars, type Rider, type Skill } from './roster';
import { teamById, teamNeed, TEAMS, type TeamDef } from './teams';
import type { Champions } from './types';

export function esc(value: string): string {
  return value.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] ?? c));
}

const MINI = new Map<string, string>();

/** A picture of a jersey at the size of a line of text. */
export const miniImg = (src: string): string => `<img class="kit-mini" src="${src}" alt="" width="40" height="25" decoding="async">`;

/** A small plain jersey in two colours, for a rider or team without a drawn kit. */
export function plainMini(jersey: string, accent: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="4 22 64 40"><path d="M26 24h20l8 4 12 15-8 6-6-6v18H20V43l-6 6-8-6 12-15z" fill="${jersey}"/><path d="M20 38h32v8H20z" fill="${accent}"/></svg>`;
  return miniImg(`data:image/svg+xml,${encodeURIComponent(svg)}`);
}

/** A small jersey beside a name in a list. */
export function kitMini(teamId: string | undefined): string {
  const team = teamById(teamId ?? '');
  if (!team) return '';
  let html = MINI.get(team.id);
  if (html === undefined) {
    const drawn = teamPicture(team.id);
    html = drawn ? miniImg(drawn) : plainMini(team.kit.jersey, team.kit.accent);
    MINI.set(team.id, html);
  }
  return html;
}

export const teamIdByName = (name: string): string | undefined => TEAMS.find((team) => team.name === name)?.id;

/** The team's jersey and shorts, large. */
export const kitFigure = (team: TeamDef): string => `<img class="cw-fig" src="${teamPicture(team.id) ?? ''}" alt="" loading="lazy">`;

export function flag(code: string, withCode = true): string {
  const src = flagSrc(code);
  const name = esc(nationName(code));
  return `${src ? `<img class="cw-flag" src="${src}" alt="${withCode ? '' : name}" title="${name}">` : ''}${withCode ? esc(code) : ''}`;
}

const TITLES: { key: keyof Champions; kit: 'champworld' | 'champeuro'; label: string }[] = [
  { key: 'worldRoad', kit: 'champworld', label: 'World Champion' },
  { key: 'worldTt', kit: 'champworld', label: 'World Time Trial Champion' },
  { key: 'euroRoad', kit: 'champeuro', label: 'European Champion' },
  { key: 'euroTt', kit: 'champeuro', label: 'European Time Trial Champion' },
];

const titleImg = (kit: 'champworld' | 'champeuro', label: string) => `<img class="cw-champ" src="${championPicture(kit)}" alt="${label}" title="${label}">`;

/** The small champion's jerseys of a rider. They have a column of their own. */
export function titles(champions: Champions, riderId: string): string {
  return TITLES.filter((title) => champions[title.key] === riderId).map((title) => titleImg(title.kit, title.label)).join('');
}

/** The titles a team holds, in words: "World Champion  B. McNairn". */
export function teamTitles(champions: Champions, teamId: string): string {
  const won = ridersOf(teamId).flatMap((rider) => TITLES
    .filter((title) => champions[title.key] === rider.id)
    .map((title) => `<p>${titleImg(title.kit, title.label)}<span>${title.label}</span> <b>${esc(riderName(rider))}</b></p>`));
  return won.length ? `<div class="cw-won">${won.join('')}</div>` : '';
}

const STAR = '<path d="M12 1.8l3.1 6.6 7.2.9-5.3 5 1.4 7.1-6.4-3.5-6.4 3.5L7 14.3l-5.3-5 7.2-.9z"/>';
export function stars(teamId: string): string {
  const count = teamStars(teamId);
  return `<span class="cw-stars" role="img" aria-label="${count} out of 5 stars">${[1, 2, 3, 4, 5].map((n) => `<svg viewBox="0 0 24 24" class="${n <= count ? 'lit' : ''}" aria-hidden="true">${STAR}</svg>`).join('')}</span>`;
}

/** The colour of a rating: green from 75, yellow from 80, orange from 85, red above 90. */
export function tone(value: number): string {
  return value > 90 ? 'cw-top' : value >= 85 ? 'cw-a' : value >= 80 ? 'cw-b' : value >= 75 ? 'cw-c' : '';
}
export const ratingCell = (value: number): string => `<td class="r ${tone(value)}">${value}</td>`;

/** Column widths in px, the same for every table of a kind. 0 shares what is left; a class can hide the column. */
export const cols = (list: [width: number, name?: string][]): string => `<colgroup>${list.map(([w, name = '']) => `<col class="${name}"${w ? ` style="width:${w}px"` : ''}>`).join('')}</colgroup>`;

const RATINGS: { key: keyof Rider['attrs']; full: string; short: string }[] = [
  { key: 'flat', full: 'Flat', short: 'Flat' },
  { key: 'hills', full: 'Hills', short: 'Hill' },
  { key: 'medium', full: 'Medium', short: 'Med' },
  { key: 'mountain', full: 'Mountain', short: 'Mtn' },
  { key: 'tt', full: 'Time trial', short: 'TT' },
  { key: 'sprint', full: 'Sprint', short: 'Spr' },
  { key: 'endurance', full: 'Endurance', short: 'End' },
  { key: 'stamina', full: 'Stamina', short: 'Sta' },
  { key: 'recovery', full: 'Recovery', short: 'Rec' },
];

/** Every list of riders with ratings: my team, and each team's page. `sort` makes the headings buttons. */
export function riderTable(riders: Rider[], champions: Champions, options: { me?: string; sort?: string } = {}): string {
  const { me = '', sort } = options;
  const by = RATINGS.find((rating) => rating.key === sort)?.key;
  const rows = by ? [...riders].sort((a, b) => b.attrs[by] - a.attrs[by]) : riders;
  const head = (key: string, text: string) => (sort === undefined ? text : `<button class="cw-sort" type="button" data-career="sort" data-key="${key}" aria-pressed="${(by ?? '') === key}">${text}</button>`);
  return `<div class="cw-scroll"><table class="cw-table cw-ratings">${cols([[166], [110], [88], [46], [128], ...RATINGS.map((): [number] => [0])])}
    <thead><tr><th>${head('', 'Rider')}</th><th>Title</th><th>Country</th><th class="r">Age</th><th>Role</th>${RATINGS.map(({ key, full, short }) => `<th class="r">${head(key, `<span class="cw-full">${full}</span><span class="cw-short">${short}</span>`)}</th>`).join('')}</tr></thead>
    <tbody>${me}${rows.map((rider) => `<tr><td>${esc(riderName(rider))}</td><td>${titles(champions, rider.id)}</td><td>${flag(rider.country)}</td><td class="r">${rider.age}</td><td>${esc(rider.role)}</td>${RATINGS.map(({ key }) => ratingCell(rider.attrs[key])).join('')}</tr>`).join('')}</tbody></table></div>`;
}

const TEAM_SKILLS: Skill[] = ['mountain', 'hills', 'sprint', 'tt'];

/** The teams to choose from. Each number is the average of the team's three best riders in that skill. */
export function teamTable(ids: string[], selected: string, action: 'draft-team' | 'transfer-team', locked = false): string {
  const row = (id: string) => {
    const team = teamById(id);
    if (!team) return '';
    const values = TEAM_SKILLS.map((key) => teamSkill(id, key));
    const average = values.reduce((sum, value) => sum + value, 0) / values.length;
    const best = ridersOf(id).slice(0, 3).map((rider) => rider.last).join(', ');
    return `<tr data-career="${action}" data-team="${id}" class="${id === selected ? 'on' : ''} ${locked ? 'locked' : ''}"><td>${kitMini(id)}</td><td><button type="button" class="cw-name" aria-pressed="${id === selected}">${esc(team.name)}</button></td><td class="cw-who">${esc(best)}</td>${values.map((value, i) => `<td class="r ${i === 3 ? 'cw-hide' : ''} ${tone(value)}">${value}</td>`).join('')}<td class="r cw-avg">${average.toFixed(1)}</td></tr>`;
  };
  const both = (wide: string, slim: string) => `<span class="cw-wide">${wide}</span><span class="cw-slim">${slim}</span>`;
  return `<table class="cw-table cw-teams">${cols([[60], [146, 'cw-tname'], [0, 'cw-who'], [78, 'cw-n1'], [54, 'cw-n2'], [60, 'cw-n3'], [84, 'cw-hide'], [74, 'cw-n4']])}
    <thead><tr><th></th><th>Team</th><th class="cw-who">Best riders</th><th class="r">${both('Mountain', 'Mtn')}</th><th class="r">Hills</th><th class="r">Sprint</th><th class="r cw-hide">Time trial</th><th class="r">${both('Average', 'Avg')}</th></tr></thead>
    <tbody>${ids.map(row).join('')}</tbody></table>`;
}

const LEADS: { skill: Skill; label: string }[] = [
  { skill: 'mountain', label: 'Mountains' }, { skill: 'hills', label: 'Hills' }, { skill: 'sprint', label: 'Sprints' }, { skill: 'tt', label: 'Time trials' },
];

/** The team's best rider for each kind of road. */
export function teamLeads(teamId: string): { label: string; rider: Rider; value: number }[] {
  return LEADS.flatMap(({ skill, label }) => {
    const rider = teamBest(teamId, skill);
    return rider ? [{ label, rider, value: rider.attrs[skill] }] : [];
  });
}

/** The marked team beside a team table: its jersey, its best riders, and the button to join it. */
export function chosenTeam(teamId: string, button: { act: 'create' | 'sign'; text: string; open: boolean }, extra: string, note: string): string {
  const team = teamById(teamId);
  if (!team) return '';
  return `<aside class="cw-chosen">${kitFigure(team)}<div><h3>${esc(team.name)}</h3><dl>${teamLeads(teamId).map(({ label, rider, value }) => `<dt>${label}</dt><dd>${esc(riderName(rider))} <span class="${tone(value)}">${value}</span></dd>`).join('')}</dl></div>
    ${extra}<button class="btn primary" type="button" data-career="${button.act}" data-team="${teamId}" ${button.open ? '' : 'disabled'}>${button.text}</button><p>${note}</p></aside>`;
}

/** The owner's order for the top of the list; the other teams follow by strength. */
const FIRST = ['atlas', 'hive', 'bullion', 'crimson'];
const rank = (id: string) => (FIRST.includes(id) ? FIRST.indexOf(id) - 1000 : -teamPower(id));

/** All teams, three in a row. A click opens the team. */
export function teamWall(): string {
  const team = (def: TeamDef) => `<li><button type="button" data-career="browse" data-team="${def.id}">${kitFigure(def)}<span class="cw-about"><b>${esc(def.name)}</b>${stars(def.id)}<span class="cw-count">${ridersOf(def.id).length} riders</span>${ridersOf(def.id).slice(0, 3).map((rider) => `<span class="cw-top3">${flag(rider.country, false)}${esc(riderName(rider))}</span>`).join('')}</span></button></li>`;
  return `<ul class="cw-wall">${[...TEAMS].sort((a, b) => rank(a.id) - rank(b.id)).map(team).join('')}</ul>`;
}

export const opensAt = (teamId: string): string => `Opens at ${teamNeed(teamId)} points`;
