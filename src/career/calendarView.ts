/** The calendar of the year, and the page of one race (career/panel.ts puts them in the Career window). */
import { MONTHS, raceDays, raceMonths, RACES, raceSpan, sharesDay, stageCourse, stageWindow, terrainBadge, terrainBand, terrainLabel, type RaceDef, type RaceStage } from './calendar';
import { cols, esc, flag, kitMini, ratingCell } from './lists';
import { nextRace, racePayout } from './progress';
import { riderName, type Rider } from './roster';
import type { Career } from './season';
import { aiField, eligibleMates, favoursPunch, rate, squadFor } from './squad';
import { teamById, teamCode } from './teams';
import type { CareerState, RaceProfile } from './types';

/** Heights along a stage, start to finish. Kept, because measuring a stage walks its whole road. */
const HEIGHTS = new Map<string, number[]>();
function heights(stage: RaceStage): number[] {
  const key = `${stage.segment}${stage.reverse ? ':back' : ''}`;
  let list = HEIGHTS.get(key);
  if (!list) {
    const { route, from, to } = stageCourse(stage);
    list = Array.from({ length: 61 }, (_, i) => Math.round(route.elevationAt(from + ((to - from) * i) / 60)));
    HEIGHTS.set(key, list);
  }
  return list;
}

/** The side view of a stage. A flat stage stays flat: the drawing is never less than 60 m high. */
export function stageProfile(stage: RaceStage, tall = 110): string {
  const points = heights(stage);
  const low = Math.min(...points);
  const span = Math.max(60, Math.max(...points) - low);
  const line = points.map((y, i) => `${((i / (points.length - 1)) * 600).toFixed(1)},${(tall - 4 - ((y - low) / span) * (tall - 14)).toFixed(1)}`).join(' ');
  return `<svg class="cw-profile" viewBox="0 0 600 ${tall}" preserveAspectRatio="none" aria-hidden="true"><polygon points="0,${tall} ${line} 600,${tall}" fill="rgba(255,127,42,.3)"/><polyline points="${line}" fill="none" stroke="#ff7f2a" stroke-width="2.5" vector-effect="non-scaling-stroke"/></svg>`;
}

const HARDEST = new Map<string, RaceStage>();
function hardest(race: RaceDef): RaceStage {
  let stage = HARDEST.get(race.id);
  if (!stage) {
    stage = [...race.stages].sort((a, b) => stageWindow(b).ascent - stageWindow(a).ascent)[0];
    HARDEST.set(race.id, stage);
  }
  return stage;
}

export const raceKind = (race: RaceDef): string => (race.champ ? 'Championship' : race.level === 'pro' ? 'Pro race' : 'World Tour');
const TERRAIN: Record<RaceProfile, string> = { gc: 'Mountains', hilly: 'Hills', sprint: 'Flat', classic: 'Classic', tt: 'Time trial' };
const TONE: Record<string, string> = { 'italy-tour': 'italy', 'france-tour': 'france', 'spanish-tour': 'spain' };

/** Your final place in a race this season: a number, 0 for ridden without a place, null when you did not ride. */
function placeIn(state: CareerState, race: RaceDef): number | null {
  const saved = state.races.find((item) => item.raceId === race.id && item.year === state.year);
  if (saved?.playerPlace != null) return saved.playerPlace;
  return (state.stageNotes ?? []).some((note) => note.raceId === race.id && note.year === state.year) && state.done.includes(race.id) ? 0 : null;
}

export function placeWord(place: number): string {
  const mod = place % 100;
  const suffix = mod >= 11 && mod <= 13 ? 'th' : place % 10 === 1 ? 'st' : place % 10 === 2 ? 'nd' : place % 10 === 3 ? 'rd' : 'th';
  return `${place}${suffix}`;
}

/** A race on the year: its days on the month's line, World Tour above and Pro below. */
function bar(race: RaceDef, month: number, state: CareerState): string {
  const days = raceDays(race, state.year).filter((slot) => slot.month === month).map((slot) => slot.day);
  const first = days[0];
  const last = days[days.length - 1];
  const pro = race.level === 'pro';
  const after = RACES.filter((other) => other !== race && (other.level === 'pro') === pro && other.month === month && other.day > last).map((other) => other.day);
  const gap = Math.min(32, ...after) - last - 1;
  // About 0.21 days of width a letter. A name too long for its bar stands after it, or gets shorter.
  const need = (text: string) => text.length * 0.21 + 0.25;
  const fits = days.length >= need(race.name);
  const label = [race.name, race.name.split(' ').slice(0, -1).join(' '), race.name.split(' ')[0]].find((text) => text && (fits || need(text) <= gap)) ?? '';
  const mine = state.active?.raceId === race.id || state.entered.includes(race.id) || placeIn(state, race) !== null;
  const text = `${race.name}, ${raceSpan(race, state.year)}`;
  return `<button type="button" class="cw-ev ${pro ? 'p' : 'w'} t-${TONE[race.id] ?? race.level} ${fits ? '' : 'short'} ${mine ? '' : 'skip'}" style="left:${((first - 1) / 31) * 100}%;width:calc(${(days.length / 31) * 100}% - 2px)" data-career="month" data-month="${month}" title="${esc(text)}" aria-label="${esc(text)}">${label ? `<span>${esc(label)}</span>` : ''}</button>`;
}

export function calendarHtml(career: Career): string {
  const state = career.state!;
  const months = raceMonths(state.year);
  const next = state.active ? RACES.find((race) => race.id === state.active?.raceId) : nextRace(state);
  const month = career.calendarMonth && months.includes(career.calendarMonth) ? career.calendarMonth : next?.month ?? months[months.length - 1];
  const inMonth = (at: number) => RACES.filter((race) => raceDays(race, state.year).some((slot) => slot.month === at));
  const rows = inMonth(month).map((race) => {
    const done = state.done.includes(race.id);
    const active = state.active?.raceId === race.id;
    const place = placeIn(state, race);
    const box = active ? 'Now'
      : done ? (place ? `<b>${placeWord(place)}</b>` : '–')
        : `<input type="checkbox" data-career="enter" data-race="${race.id}" aria-label="Ride ${esc(race.name)}" ${state.entered.includes(race.id) ? 'checked' : ''}>`;
    const clash = done || active ? undefined : RACES.find((other) => other !== race && !state.done.includes(other.id) && sharesDay(race, other, state.year));
    const winner = done ? state.races.find((item) => item.raceId === race.id && item.year === state.year)?.winnerName : '';
    return `<tr><td>${box}</td><td><button type="button" class="cw-name" data-career="race" data-race="${race.id}">${esc(race.name)}</button><small><span class="cw-kind ${race.level}">${raceKind(race)}</span>, ${raceSpan(race, state.year)}</small>${clash ? `<small class="cw-warn">Same days as ${esc(clash.name)}. You can ride one of them.</small>` : ''}${winner ? `<small>Won by ${esc(winner)}</small>` : ''}</td><td class="cw-hide">${TERRAIN[race.profile]}</td><td class="cw-hide">${stageProfile(hardest(race), 60)}</td><td class="r">${race.stages.length}</td><td class="r">${racePayout(race).win}</td></tr>`;
  }).join('');
  return `<h3>Calendar ${state.year}</h3>
    <p class="cw-key"><span><i class="cw-dot done"></i>World Tour</span><span><i class="cw-dot pro done"></i>Pro race</span><span><i class="cw-dot"></i>Outline: you skip it</span></p>
    <div class="cw-year">${months.map((at) => `<div class="cw-mrow ${at === month ? 'on' : ''}"><button type="button" data-career="month" data-month="${at}" aria-label="${MONTHS[at]}">${MONTHS[at].slice(0, 3)}</button><div class="cw-lane">${inMonth(at).map((race) => bar(race, at, state)).join('')}</div></div>`).join('')}</div>
    <section class="cw-sect"><h4>${MONTHS[month]}</h4><table class="cw-table cw-races">${cols([[58], [0], [110, 'cw-hide'], [160, 'cw-hide'], [70], [60]])}<thead><tr><th>Ride</th><th>Race</th><th class="cw-hide">Terrain</th><th class="cw-hide">Hardest day</th><th class="r">Stages</th><th class="r">Win</th></tr></thead><tbody>${rows}</tbody></table></section>`;
}

function stageNote(kind: string, finish: string, climbs: { name: string }[], summitFinish: boolean): string {
  const last = climbs.at(-1)?.name;
  const names = climbs.map((climb) => climb.name).join(', ');
  if (kind === 'tt' && finish === 'mountain') return 'You ride alone, against the clock, on a climb. The time comes from the time trial and the mountains.';
  if (kind === 'tt') return 'You ride alone, against the clock. Drafting does not count.';
  if (climbs.length && !summitFinish && finish !== 'sprint') return `You cross ${names}. The finish is in the valley after ${last}.`;
  if (finish === 'sprint') return climbs.length ? `The road stays with the bunch. ${names} ${climbs.length > 1 ? 'are' : 'is'} on the way, and it ends in a sprint.` : 'A flat road. The bunch stays together until the sprint.';
  if (finish === 'hill') return last ? `The finish is on ${last}.` : 'It finishes uphill.';
  return last ? `The last climb is ${last}. That is where the time gaps open.` : 'A mountain finish.';
}

/** Every stage of a race: what it is, its climbs and its profile (drawn on the canvas by app.ts). */
function stageList(race: RaceDef, year: number): string {
  const days = raceDays(race, year);
  return race.stages.map((stage, index) => {
    const window = stageWindow(stage);
    const band = terrainBand(window.ascent, window.km);
    const climbs = window.climbs.map((climb) => `${climb.name} ${climb.km.toFixed(1)} km at ${climb.grade.toFixed(1)}%`).join(' · ');
    const slot = days[index];
    return `<div class="stage-detail">
      <div>
        <span class="badge ${terrainBadge(window.kind, band)}">${esc(terrainLabel(window.kind, band))}</span>
        <b>${esc(stage.name)}</b>
        <p>${slot ? `${slot.day} ${MONTHS[slot.month]} · ` : ''}${window.km.toFixed(1)} km · ${Math.round(window.ascent)} m of climbing</p>
        <p class="loop-note">Loop · ${esc(window.routeName)}${window.reverse ? ' · the other way' : ''}</p>
        <p>${esc(stageNote(window.kind, window.finish, window.climbs, window.summitFinish))}</p>
        ${climbs ? `<p class="climb-note">${esc(climbs)}</p>` : ''}
      </div>
      <canvas class="route-profile stage-profile" data-stage="${race.id}:${index}"></canvas>
    </div>`;
  }).join('');
}

export function clock(seconds: number): string {
  const s = Math.round(seconds);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}` : `${m}:${String(sec).padStart(2, '0')}`;
}

/** "me" for your row, "teammate" for a rider on your team. */
export function rowTone(riderId: string, teamId: string, myTeam: string): string {
  if (riderId === 'player') return 'me';
  return myTeam && teamId === myTeam ? 'teammate' : '';
}

function resultTable(title: string, rows: { riderId: string; name: string; teamId: string; value: number }[], unit: 'time' | 'pts', myTeam: string): string {
  if (!rows.length) return '';
  const body = rows.map((row, index) => `<tr class="${rowTone(row.riderId, row.teamId, myTeam)}"><td>${index + 1}</td><td>${kitMini(row.teamId)}</td><td>${esc(row.name)}</td><td>${esc(teamCode(row.teamId))}</td><td class="r">${unit === 'time' ? clock(row.value) : `${row.value} pts`}</td></tr>`).join('');
  return `<section><h4>${title}</h4><table class="cw-table">${cols([[40], [56], [0], [56], [84]])}<tbody>${body}</tbody></table></section>`;
}

/** The final classifications of a race held this season. */
function resultHtml(race: RaceDef, state: CareerState): string {
  const saved = state.races.find((item) => item.raceId === race.id && item.year === state.year);
  if (!saved) return '';
  const place = placeIn(state, race);
  const best = (saved.time ?? []).findIndex((row) => row.teamId === state.teamId && row.riderId !== 'player');
  const mate = best >= 0 ? saved.time![best] : undefined;
  const lines = [
    `${esc(saved.winnerName)} (${esc(saved.winnerTeam)}) won.`,
    place ? `You were ${placeWord(place)}.` : '',
    mate ? `Your team's best was ${esc(mate.name)}, ${placeWord(best + 1)}.` : '',
  ].filter(Boolean).join(' ');
  return `<section class="cw-sect"><h4>Result</h4><p>${lines}</p><div class="cw-results">${resultTable(race.stages.length === 1 ? 'Finish' : 'Time', saved.time ?? [], 'time', state.teamId)}${race.stages.length === 1 ? '' : `${resultTable('Sprint', saved.sprint ?? [], 'pts', state.teamId)}${resultTable('Mountains', saved.mountains ?? [], 'pts', state.teamId)}`}</div></section>`;
}

function squadList(title: string, riders: Rider[], withTeam: boolean): string {
  const rows = riders.map((rider) => `<tr><td>${esc(riderName(rider))}</td><td>${flag(rider.country)}</td><td class="cw-hide">${esc(withTeam ? teamById(rider.teamId)?.name ?? '' : rider.role)}</td>${ratingCell(rider.attrs.hills)}${ratingCell(rider.attrs.flat)}${ratingCell(rider.attrs.sprint)}</tr>`).join('');
  return `<section><h4>${title}</h4><table class="cw-table">${cols([[0], [88], [150, 'cw-hide'], [58, 'cw-n2'], [58, 'cw-n2'], [62, 'cw-n3']])}<thead><tr><th>Rider</th><th>Country</th><th class="cw-hide">${withTeam ? 'Team' : 'Role'}</th><th class="r">Hills</th><th class="r">Flat</th><th class="r">Sprint</th></tr></thead><tbody>${rows}</tbody></table></section>`;
}

/** One race: its road, and its result once it is held. A Pro race also asks whether you ride it. */
export function raceHtml(career: Career): string {
  const state = career.state!;
  const race = RACES.find((item) => item.id === career.browseRace);
  if (!race) return '<p>That race is missing.</p>';
  const pro = race.level === 'pro';
  const done = state.done.includes(race.id);
  const active = state.active?.raceId === race.id;
  const pay = racePayout(race);
  const oneDay = race.stages.length === 1;
  const window = stageWindow(race.stages[0]);
  const facts = oneDay ? `${window.km.toFixed(1)} km, ${Math.round(window.ascent)} m of climbing` : `${race.stages.length} stages`;
  const head = `<p class="cw-label ${pro ? 'pro' : ''}">${raceKind(race)}</p><h3 class="cw-huge">${esc(race.name)}</h3><p class="cw-when">${raceSpan(race, state.year)}. ${facts}</p>${stageProfile(oneDay ? race.stages[0] : hardest(race))}`;
  const stages = `<section class="cw-sect"><h4>${oneDay ? 'The road' : 'Stages'}</h4>${stageList(race, state.year)}</section>`;
  if (!pro || done || active) return `${head}${done ? resultHtml(race, state) : ''}${stages}`;

  const next = nextRace(state);
  const entered = state.entered.includes(race.id);
  // It is up now when no race you ride comes before it.
  const now = !state.active && !state.seasonOver && (!next || RACES.indexOf(race) <= RACES.indexOf(next));
  const ride = career.proRide;
  const button = ride
    ? now ? '<button class="btn primary" type="button" data-career="ride-pro" data-now="1">Race brief</button>'
      : entered ? '<p>It is on your calendar.</p>' : '<button class="btn primary" type="button" data-career="ride-pro">Put it on my calendar</button>'
    : now ? '<button class="btn primary" type="button" data-career="leave-pro" data-now="1">See the result</button>'
      : entered ? '<button class="btn primary" type="button" data-career="leave-pro">Take it off my calendar</button>' : `<p>Your second squad rides it when the season gets there.</p>`;
  const choice = `<div class="cw-choice" role="radiogroup" aria-label="Who rides"><label><input type="radio" name="cw-ride" data-career="pro-ride" data-ride="0" ${ride ? '' : 'checked'}><b>Leave it to the second squad</b><span class="cw-hide">You see the result, no points for you</span></label><label><input type="radio" name="cw-ride" data-career="pro-ride" data-ride="1" ${ride ? 'checked' : ''}><b>Ride it with them</b><span>Win ${pay.win}, 10th place ${pay.tenth} points</span></label></div>`;
  const punch = favoursPunch(race);
  const best = (riders: Rider[]) => riders.sort((a, b) => rate(b, race.profile, punch) - rate(a, race.profile, punch));
  const watch = best(aiField(race, null, false).map((slot) => slot.rider).filter((rider) => rider.teamId !== state.teamId)).slice(0, 7);
  return `${head}${choice}${button}
    <div class="cw-cols">${squadList('Your second squad', best(squadFor(state.teamId, race, Math.min(7, eligibleMates(state.teamId, race).length))), false)}${squadList('Riders to watch', watch, true)}</div>
    ${oneDay ? '' : stages}`;
}
