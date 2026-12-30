/**
 * Every Career screen as an HTML string. The lists and jerseys are in lists.ts, the calendar and the
 * page of one race in calendarView.ts, the styles in career.css (classes that start with `cw-`).
 */
import { calendarHtml, clock, placeWord, raceKind, rowTone, stageProfile } from './calendarView';
import { FREE_CAREER_MONTHS, PRICE } from '../site/offer';
import { FIRST_YEAR, formatDate, MONTHS, raceDays, RACES, stageWindow, terrainBand, terrainLabel, type RaceDef } from './calendar';
import { NATIONS, nationName } from './flags';
import { chosenTeam, cols, esc, kitFigure, kitMini, opensAt, riderTable, stars, teamIdByName, teamLeads, teamTable, teamTitles, teamWall, titles } from './lists';
import { careerDay, careerTotals, pointsRanking, proRaceBefore, racePayout, ranking, seasonProgress, standingIn, teamProgress, transferWindow, WINDOW, windowDates, winRanking, type SeasonRaceStatus, type SeasonUpdate, type TeamProgress } from './progress';
import { riderById, riderName, ridersOf } from './roster';
import { teammatesFor, type Career, type CareerTab } from './season';
import { aiField, eligibleMates, favoursPunch, rate, startMateCount } from './squad';
import { TEAM_ORDERS } from './teamOrders';
import { TEAM_LEVELS, teamById, teamCode, teamNeed, TEAMS } from './teams';
import type { CareerState, ClassRow } from './types';

export { kitMini, miniImg, plainMini, teamIdByName } from './lists';

const LINKS: [CareerTab, string][] = [['calendar', 'Calendar'], ['rankings', 'Standings'], ['team', 'My team'], ['teams', 'All teams'], ['transfer', 'Transfers']];

/** The Career pages, along the top of every one of them. */
function links(career: Career): string {
  const link = ([tab, text]: [CareerTab, string]) => `<button type="button" class="cw-link" data-career="tab" data-tab="${tab}" ${tab === career.tab ? 'aria-current="page"' : ''}>${text}</button>`;
  return `<nav class="cw-links" aria-label="Career pages">${career.tab === 'hub' ? '' : link(['hub', 'Season'])}${LINKS.map(link).join('')}</nav>`;
}

export function careerHtml(career: Career, playerName = 'You'): string {
  if (!career.state || career.state.mustPick || career.tab === 'pick') return pickHtml(career);
  const stop = career.tab === 'hub' || career.tab === 'brief' ? career.stopped() : null;
  if (stop) return stoppedHtml(career, stop);
  if (career.tab === 'hub') return `<div class="career-home cw cw-hub">${hubHtml(career)}</div>`;
  if (career.tab === 'brief') return page('Next race', briefHtml(career, playerName));
  if (career.tab === 'record') return page('Record', recordHtml(career));
  const body = career.tab === 'calendar' ? calendarHtml(career)
    : career.tab === 'rankings' ? standingsHtml(career, playerName)
      : career.tab === 'team' ? teamHtml(career)
        : career.tab === 'teams' ? teamsHtml(career)
          : transferHtml(career);
  return `<div class="career cw"><div class="cw-in">${links(career)}${body}</div></div>`;
}

/** The end of the free months (or a later season): what the rider did so far, what waits, and the way on. */
function stoppedHtml(career: Career, next: RaceDef): string {
  const state = career.state!;
  const first = state.year === FIRST_YEAR;
  const season = seasonProgress(state);
  const places = season.months.flatMap((month) => month.races).filter((race) => race.place).sort((a, b) => a.place! - b.place!).slice(0, 3);
  const waiting = RACES.filter((race) => race.month === next.month && race.level !== 'pro' && !state.done.includes(race.id)).slice(0, 5);
  const figure = (value: number, one: string, many: string) => `<p><b>${value}</b><span>${value === 1 ? one : many}</span></p>`;
  const row = (left: string, right: string) => `<tr><td>${esc(left)}</td><td>${right}</td></tr>`;
  return `<div class="career cw"><div class="cw-in">${links(career)}<div class="season-stop"><div>
      <p class="kick">${first ? `${MONTHS[FREE_CAREER_MONTHS]} ${state.year}, the free part ends here` : `Season ${state.year}`}</p>
      <h2>Your season continues ${first ? `in ${MONTHS[next.month]}` : 'with Premium'}</h2>
      <p>${esc(next.name)} is next. With Premium you ride it, the rest of the season and every season after.</p>
      <div class="lock-acts"><button class="btn primary big" type="button" data-career="premium">Try free for ${PRICE.trialDays} days</button><button class="btn" type="button" data-career="tab" data-tab="calendar">See the calendar</button></div>
      <p class="muted">Your season is saved. If you wait, it stays exactly here until you come back.</p></div>
    <div><div class="season-figs">${figure(season.ridden, 'race ridden', 'races ridden')}${figure(season.wins, 'win', 'wins')}${figure(season.podiums, 'podium', 'podiums')}${figure(Math.round(state.cyb.player ?? 0), 'point', 'points')}</div>
      ${places.length ? `<h3>Your best so far</h3><table>${places.map((race) => row(race.name, placeWord(race.place!))).join('')}</table>` : ''}
      ${waiting.length ? `<h3>Waiting in ${MONTHS[next.month]}</h3><table>${waiting.map((race) => { const day = raceDays(race, state.year)[0]; return row(race.name, formatDate(day.month, day.day)); }).join('')}</table>` : ''}</div></div></div></div>`;
}

function page(title: string, body: string): string {
  return `<div class="career">
    <div class="panel-head"><h2>${title}</h2></div>
    <div class="panel-body">${body}</div>
  </div>`;
}

/** Choose a team: for a new career, or for an old one whose team is gone. */
function pickHtml(career: Career): string {
  const moved = career.state?.mustPick ? career.state : null;
  const best = moved?.bestPoints ?? 0;
  const look = teamById(career.draftTeam) ? career.draftTeam : TEAMS[0].id;
  const groups = TEAM_LEVELS.map((level) => `<section class="cw-group"><h4>${level.title}</h4><p>${level.text}</p>${teamTable(level.teams, look, 'draft-team', level.need > best)}</section>`).join('');
  const nations = NATIONS.map((code) => `<option value="${code}" ${code === career.draftNation ? 'selected' : ''}>${esc(nationName(code))}</option>`).join('');
  const nation = `<label class="cw-nation"><span>You ride for</span><select data-career="nation">${nations}</select></label>`;
  const pace = moved ? '' : `<details class="pick-pace">
        <summary>Bunch pace <span class="muted">You can change it before every race</span></summary>
        <div class="effort-grid">
          ${slider('draft-flat', 'Flat bunch', career.draftFlat)}
          ${slider('draft-hill', 'Hills', career.draftHill)}
          ${slider('draft-mountain', 'Mountains', career.draftMountain)}
        </div>
        <p class="muted">These are the watts per kilo the bunch rides. Climbers can go a little over that on the last ascent. Sprinters go much harder in the final few hundred metres.</p>
      </details>`;
  const why = moved
    ? `<p class="cw-when">Career is World Tour only now, with the teams and riders of 2027. Your old team is not in it, so choose a new one. Your results stay on your record, and your ${best} points from last season count.</p>`
    : '';
  const open = teamNeed(look) <= best;
  return `<div class="career cw"><div class="cw-in">
    <h3>Choose your team</h3>${why}
    <div class="cw-pick"><div>${groups}${pace}</div>
    ${chosenTeam(look, { act: 'create', text: open ? 'Start with this team' : opensAt(look), open }, nation, "Above are the team's best riders. Each number in the list is the average of the team's three best riders in that skill, and Average is the mean of those four.")}</div>
  </div></div>`;
}

/** One line: label, slider, value. Used on the race brief, where three sit stacked. */
function paceRow(id: string, label: string, value: number, max = 6.2): string {
  return `<label class="pace-row"><span>${label}</span>
    <input data-career="${id}" type="range" min="1" max="${max}" step="0.1" value="${value}" />
    <b data-for="${id}">${value.toFixed(1)}</b><small>W/kg</small>
  </label>`;
}

function slider(id: string, label: string, value: number, max = 6.2): string {
  return `<label class="field">${label} <b data-for="${id}">${value.toFixed(1)}</b> W/kg
    <input data-career="${id}" type="range" min="1" max="${max}" step="0.1" value="${value}" />
  </label>`;
}

/** The season page: the next race, the way to stronger teams, and the year month by month. */
function hubHtml(career: Career): string {
  const state = career.state!;
  const team = teamById(state.teamId)!;
  const today = careerDay(state);
  return `<header class="cw-head">${kitFigure(team)}<div><h2>${esc(team.name)}</h2><p>World Tour, ${formatDate(today.month, today.day)} ${state.year}</p></div></header>
    ${links(career)}
    <div class="cw-two"><div>${hubNext(career)}${hubPro(state)}</div><div>${hubTeams(state)}${hubSeason(state)}</div></div>
    <nav class="cw-quiet"><button type="button" class="cw-link" data-career="tab" data-tab="record">Your record</button><button type="button" class="cw-link" data-career="download">Download save</button></nav>`;
}

function hubNext(career: Career): string {
  const state = career.state!;
  const race = state.active ? RACES.find((item) => item.id === state.active?.raceId) : career.nextEntered();
  if (!race) {
    if (state.seasonOver) return '<section><p class="cw-label">Season done</p><h3>Every race is over</h3><div class="cw-go"><p>Choose your team for next year.</p><button class="btn primary" type="button" data-career="tab" data-tab="transfer">Transfers</button></div></section>';
    return `<section><p class="cw-label">No race ticked</p><h3>Pick your next race</h3><p class="cw-when">Tick a race on the calendar to ride it. Races you leave unticked are ridden without you.</p>
      <div class="cw-go"><button class="btn primary" type="button" data-career="tab" data-tab="calendar">Open the calendar</button><button class="btn" type="button" data-career="advance">Simulate the rest</button></div></section>`;
  }
  const index = state.active?.stageIndex ?? 0;
  const stage = race.stages[index];
  const window = stageWindow(stage);
  const when = raceDays(race, state.year)[index];
  const many = race.stages.length > 1;
  const gc = state.active && index > 0 ? overallLine(state.active.gc) : '';
  return `<section><p class="cw-label">${state.active ? 'Race in progress' : 'Next race'}</p><h3 class="cw-huge">${esc(race.name)}</h3>
    <p class="cw-when">${many ? `Stage ${index + 1} of ${race.stages.length}, ` : ''}${formatDate(when.month, when.day)}. ${window.km.toFixed(1)} km, ${Math.round(window.ascent)} m of climbing</p>${stageProfile(stage)}
    <div class="cw-go"><p>${gc ? `${gc}<br>` : ''}${stakeLine(race)}</p><button class="btn primary" type="button" data-career="brief">${state.active ? 'Continue the race' : 'Race brief'}</button></div></section>`;
}

function hubPro(state: CareerState): string {
  const race = proRaceBefore(state);
  if (!race) return '';
  return `<section><p class="cw-label pro">Pro race before that</p><h4>${esc(race.name)}, ${formatDate(race.month, race.day)}</h4><div class="cw-go"><p>Your second squad rides it. You can join them.</p><button class="btn" type="button" data-career="race" data-race="${race.id}" data-from="hub">Look at the race</button></div></section>`;
}

/** "Win the race 420, a stage 45, 10th place 55 points". */
function stakeLine(race: RaceDef): string {
  const pay = racePayout(race);
  const tenth = pay.tenth ? `, 10th place <b>${pay.tenth}</b>` : '';
  return pay.stageWin ? `Win the race <b>${pay.win}</b>, a stage <b>${pay.stageWin}</b>${tenth} points` : `Win <b>${pay.win}</b>${tenth} points`;
}

/** "680 more opens 6 teams". */
function goalLine(next: TeamProgress['next']): string {
  return next ? `<strong>${next.left} more</strong> opens ${next.opens} teams` : `All ${TEAMS.length} teams are open to you`;
}

function hubTeams(state: CareerState): string {
  const progress = teamProgress(state);
  const at = (value: number) => `${Math.min(100, (value / progress.scale) * 100).toFixed(1)}%`;
  const open = transferWindow(state) === 'summer';
  return `<section><p class="cw-label">Teams you can join</p><div class="cw-points"><p><b>${progress.points}</b>points this season</p><p>${goalLine(progress.next)}</p></div>
    <div class="cw-meter" role="meter" aria-valuemin="0" aria-valuemax="${progress.scale}" aria-valuenow="${Math.min(progress.points, progress.scale)}" aria-label="Points this season"><i style="width:${at(progress.points)}"></i>${progress.steps.map((step) => `<div class="cw-mark ${step.at <= progress.best ? 'open' : ''}" style="left:${at(step.at)}"><span><b>${step.at}</b>${step.label}</span></div>`).join('')}</div>
    ${open ? '<div class="cw-go"><p>The transfer window is open until the last race of the season.</p><button class="btn" type="button" data-career="tab" data-tab="transfer">Look at the teams</button></div>' : `<p class="muted">You can change teams from ${windowDates(state.year)}, or after the season.</p>`}</section>`;
}

const STATUS_WORD: Record<SeasonRaceStatus, string> = {
  ridden: 'ridden', skipped: 'you skipped it', now: 'in progress', next: 'next', planned: 'on your calendar', off: 'without you',
};
const STATUS_DOT: Record<SeasonRaceStatus, string> = { ridden: 'done', skipped: 'no', now: 'next', next: 'next', planned: '', off: 'no' };

function hubSeason(state: CareerState): string {
  const season = seasonProgress(state);
  const months = season.months.map((month) => {
    const dots = month.races.map((race) => {
      const label = `${race.name}, ${formatDate(race.month, race.day)}: ${race.place ? `you were ${placeWord(race.place)}` : STATUS_WORD[race.status]}`;
      return `<span class="cw-dot ${race.pro ? 'pro' : ''} ${STATUS_DOT[race.status]}" role="img" aria-label="${esc(label)}" title="${esc(label)}"></span>`;
    }).join('');
    return `<li class="${month.month === season.current ? 'now' : ''}"><b>${month.name.slice(0, 3)}</b><div class="cw-dots">${dots}</div></li>`;
  }).join('');
  return `<section><p class="cw-label">Season</p><ol class="cw-months">${months}</ol>
    <p class="cw-key"><span><i class="cw-dot done"></i>Ridden</span><span><i class="cw-dot next"></i>Next</span><span><i class="cw-dot"></i>World Tour</span><span><i class="cw-dot pro"></i>Pro race</span></p></section>`;
}

/**
 * The season line on the race results: points this stage added, the ranking move, and the
 * points meter moving from where it was to where it is now.
 */
export function seasonUpdateHtml(update: SeasonUpdate, nextLabel = ''): string {
  const rank = update.rankAfter == null
    ? 'No place in the standings yet'
    : update.rankBefore == null
      ? `${placeWord(update.rankAfter)} in the standings`
      : update.rankBefore === update.rankAfter
        ? `Still ${placeWord(update.rankAfter)} in the standings`
        : `Standings <b>${update.rankBefore}</b> → <b>${update.rankAfter}</b>`;
  const pct = (share: number) => `${(share * 100).toFixed(1)}%`;
  return `<section class="season-update" aria-label="Season update">
    <p class="season-update-gain"><b>+${update.gained}</b> points</p>
    <div class="season-update-body">
      <p>${rank} · <b>${update.points}</b> points · ${goalLine(update.next)}</p>
      <div class="meter small" role="meter" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(update.to * 100)}" aria-label="Points this season">
        <span class="meter-fill was" style="width:${pct(update.from)}"></span>
        <span class="meter-fill gain" style="left:${pct(update.from)};width:${pct(Math.max(0, update.to - update.from))}"></span>
      </div>
      ${nextLabel ? `<p class="muted">${esc(nextLabel)}</p>` : ''}
    </div>
  </section>`;
}

/** Standings: riders, teams and wins, one list at a time. */
function standingsHtml(career: Career, playerName: string): string {
  const state = career.state!;
  const today = careerDay(state);
  const tables: [Career['rankTable'], string][] = [['riders', 'Riders'], ['teams', 'Teams'], ['wins', 'Wins']];
  const tabs = tables.map(([key, text]) => `<button type="button" class="cw-link" data-career="rank-table" data-table="${key}" ${career.rankTable === key ? 'aria-current="true"' : ''}>${text}</button>`).join('');
  const who = (id: string) => {
    if (id === 'player') return { name: playerName || 'You', teamId: state.teamId };
    const rider = riderById(id);
    return { name: rider ? riderName(rider) : id, teamId: rider?.teamId ?? '' };
  };
  // Place, jersey, rider, title and team: the same first columns for riders and wins.
  const start = (row: { id: string; place: number | null }) => {
    const { name, teamId } = who(row.id);
    return `<td class="r">${row.place ?? ''}</td><td>${kitMini(teamId)}</td><td>${esc(name)}</td><td>${titles(state.champions, row.id)}</td><td class="cw-hide">${esc(teamById(teamId)?.name ?? '')}</td>`;
  };
  const startCols: [number, string?][] = [[56, 'cw-c1'], [60, 'cw-c2'], [230, 'cw-tname'], [110, 'cw-tcol'], [0, 'cw-hide']];
  const startHeads = '<th class="r">Place</th><th></th><th>Rider</th><th>Title</th><th class="cw-hide">Team</th>';
  let table = '';
  if (career.rankTable === 'teams') {
    const rows = ranking(state.teamPoints, TEAMS.map((team) => team.id)).filter((row) => teamById(row.id));
    table = `<table class="cw-table">${cols([[56, 'cw-c1'], [60, 'cw-c2'], [0], [80, 'cw-c3']])}<thead><tr><th class="r">Place</th><th></th><th>Team</th><th class="r">Points</th></tr></thead><tbody>${rows.map((row) => `<tr class="${row.id === state.teamId ? 'me' : ''}"><td class="r">${row.place ?? ''}</td><td>${kitMini(row.id)}</td><td>${esc(teamById(row.id)!.name)}</td><td class="r">${row.value}</td></tr>`).join('')}</tbody></table>`;
  } else if (career.rankTable === 'wins') {
    table = `<table class="cw-table">${cols([...startCols, [80, 'cw-hide'], [80, 'cw-hide'], [80, 'cw-c3']])}<thead><tr>${startHeads}<th class="r cw-hide">Races</th><th class="r cw-hide">Stages</th><th class="r">Wins</th></tr></thead><tbody>${winRanking(state).map((row) => `<tr class="${row.id === 'player' ? 'me' : ''}">${start(row)}<td class="r cw-hide">${row.races}</td><td class="r cw-hide">${row.stages}</td><td class="r cw-avg">${row.value}</td></tr>`).join('')}</tbody></table>`;
  } else {
    // The top twelve, and the riders around you.
    const all = pointsRanking(state);
    const me = all.findIndex((row) => row.id === 'player');
    const shown = all.map((row, index) => ({ row, index })).filter(({ index }) => index < 12 || Math.abs(index - me) <= 2);
    table = `<table class="cw-table">${cols([...startCols, [80, 'cw-c3']])}<thead><tr>${startHeads}<th class="r">Points</th></tr></thead><tbody>${shown.map(({ row, index }, i) => `<tr class="${row.id === 'player' ? 'me' : ''} ${i && index !== shown[i - 1].index + 1 ? 'cw-gap' : ''}">${start(row)}<td class="r">${row.value}</td></tr>`).join('')}</tbody></table>`;
  }
  // Before the first race there is nobody to list, you included.
  const empty = career.rankTable === 'wins' ? !winRanking(state).length : career.rankTable === 'riders' && !pointsRanking(state).length;
  if (empty) table = `<p class="muted">${career.rankTable === 'wins' ? 'No wins yet this season.' : 'No points yet this season.'} The list starts after the first race.</p>`;
  return `<h3>World Tour standings</h3><p class="cw-when">${formatDate(today.month, today.day)} ${state.year}</p><nav class="cw-links cw-sub" aria-label="Lists">${tabs}</nav>${table}`;
}

/** My team: the two squads, and you. */
function teamHtml(career: Career): string {
  const state = career.state!;
  const team = teamById(state.teamId)!;
  const riders = ridersOf(team.id);
  const first = riders.filter((rider) => !rider.proRaces);
  const second = riders.filter((rider) => rider.proRaces);
  const me = `<tr class="me"><td>You</td><td>${titles(state.champions, 'player')}</td><td></td><td></td><td>Leader</td><td colspan="9">Your own watts decide</td></tr>`;
  return `<header class="cw-head">${kitFigure(team)}<div><h3>${esc(team.name)}</h3><p>${riders.length} riders and you</p></div></header>
    <div class="cw-leaders">${teamLeads(team.id).map(({ label, rider }) => `<p>${label}<b>${esc(riderName(rider))}</b></p>`).join('')}</div>
    <section class="cw-sect"><h4>World Tour squad</h4><p>You and ${first.length} riders. Seven of them ride each race with you.</p>${riderTable(first, state.champions, { me })}</section>
    <section class="cw-sect"><h4>Second squad</h4><p>${second.length} riders for the Pro races.</p>${riderTable(second, state.champions)}</section>
    <button class="btn ghost danger" type="button" data-career="reset">Delete this career</button>`;
}

/** All teams, or the page of the one you opened. */
function teamsHtml(career: Career): string {
  const team = teamById(career.browseTeam ?? '');
  if (!team) return `<h3>All teams</h3>${teamWall()}`;
  const riders = ridersOf(team.id);
  const champions = career.state!.champions;
  return `<button type="button" class="cw-link cw-back" data-career="browse">Back to all teams</button>
    <header class="cw-head big">${kitFigure(team)}<div><h3 class="cw-huge">${esc(team.name)}</h3>${stars(team.id)}<p>${riders.length} riders</p>${teamTitles(champions, team.id)}</div></header>
    ${riderTable(riders, champions, { sort: career.riderSort })}`;
}

/** Transfers: stay, or join a team your points opened. From 1 August to the last race, and after the season, which this page also closes. */
function transferHtml(career: Career): string {
  const state = career.state!;
  const window = transferWindow(state);
  const { points, best } = teamProgress(state);
  const opened = TEAM_LEVELS.filter((level) => level.need <= best).reverse();
  const others = (ids: string[]) => ids.filter((id) => id !== state.teamId);
  const canJoin = (id: string) => id === state.teamId || teamNeed(id) <= best;
  const look = teamById(career.transferTeam ?? '')?.id ?? others(opened[0]?.teams ?? [])[0] ?? state.teamId;
  // Closed from January to July, and in the middle of a race.
  const dates = windowDates(state.year);
  const later = state.active && careerDay(state).month >= WINDOW.month ? 'after this race' : `from ${dates}`;
  const over = window === 'season';
  const title = over ? `Season ${state.year} is over` : 'Transfer window';
  const line = over ? `${points} points this season. Choose your team for ${state.year + 1}.`
    : window ? `${dates}. You have ${points} points, and they come with you.`
      : `The window is open ${later}. You have ${points} points this season.`;
  const groups = [
    `<section class="cw-group"><h4>Your team</h4><p>${over ? 'Stay for another season.' : 'Stay, and nothing changes.'}</p>${teamTable([state.teamId], look, 'transfer-team')}</section>`,
    ...opened.filter((level) => others(level.teams).length).map((level) => `<section class="cw-group"><h4>${level.need ? 'New teams that want you' : 'Open to everyone'}</h4><p>${level.need ? `You passed ${level.need} points, so these stay open in every later season too.` : 'The smaller teams always have a place for you.'}</p>${teamTable(others(level.teams), look, 'transfer-team')}</section>`),
    ...TEAM_LEVELS.filter((level) => level.need > best && others(level.teams).length).map((level) => `<section class="cw-group"><h4>${level.need - points} points short</h4><p>These open at ${level.need} points in one season.</p>${teamTable(others(level.teams), look, 'transfer-team', true)}</section>`),
  ].join('');
  const stay = look === state.teamId;
  const text = !canJoin(look) ? opensAt(look) : !window ? 'The window is closed' : stay ? 'Stay with this team' : 'Sign with this team';
  const note = over ? `This starts season ${state.year + 1}.` : !window ? `You can change teams ${later}.` : stay ? 'You can still change until the last race of the season.' : 'You ride for them from the next race.';
  return `<h3>${title}</h3><p class="cw-when">${line}</p>${over ? reviewHtml(state) : ''}
    <div class="cw-pick"><div>${groups}</div>${chosenTeam(look, { act: 'sign', text, open: !!window && canJoin(look) }, '', note)}</div>`;
}

/** How the season went, in numbers. */
function reviewHtml(state: CareerState): string {
  const season = seasonProgress(state);
  const stat = (value: number | string, label: string) => `<div><dd>${value}</dd><dt>${label}</dt></div>`;
  const place = standingIn(state.cyb).place;
  return `<dl class="record-totals">
      ${stat(place ? placeWord(place) : '–', 'In the standings')}
      ${stat(season.ridden, season.ridden === 1 ? 'Race ridden' : 'Races ridden')}
      ${stat(season.wins, season.wins === 1 ? 'Win' : 'Wins')}
      ${stat(season.podiums, season.podiums === 1 ? 'Podium' : 'Podiums')}
      ${stat(season.topTen, 'Top 10')}
      ${stat(season.best ? placeWord(season.best.place) : '–', season.best ? `Best, ${esc(season.best.race)}` : 'Best result')}
    </dl>`;
}

/** "4th overall, 0:42 behind" after the first stage of a stage race. */
function overallLine(gc: ClassRow[]): string {
  const index = gc.findIndex((row) => row.riderId === 'player');
  if (index < 0) return '';
  if (index === 0) return 'You lead the race overall';
  const gap = gc[index].value - gc[0].value;
  return `You are ${placeWord(index + 1)} overall, ${clock(gap)} behind`;
}

function recordHtml(career: Career): string {
  const state = career.state!;
  const notes = state.stageNotes ?? [];
  const legacy = state.palmares.filter((item) => {
    if (item.kind === 'overall') return true;
    return !notes.some((note) => note.year === item.year && (note.raceId === item.raceId || item.name.startsWith(note.race)));
  });
  const totals = careerTotals(state);
  const total = (value: number, label: string) => `<div><dd>${value}</dd><dt>${label}</dt></div>`;
  const head = `<dl class="record-totals">
    ${total(totals.raceWins, totals.raceWins === 1 ? 'Race win' : 'Race wins')}
    ${total(totals.stageWins, totals.stageWins === 1 ? 'Stage win' : 'Stage wins')}
    ${total(totals.podiums, totals.podiums === 1 ? 'Podium' : 'Podiums')}
    ${total(totals.topTen, 'Top 10')}
    ${total(totals.stages, totals.stages === 1 ? 'Stage ridden' : 'Stages ridden')}
    ${total(totals.seasons, totals.seasons === 1 ? 'Season' : 'Seasons')}
  </dl>`;
  const years = [...new Set([...notes.map((note) => note.year), ...state.palmares.map((item) => item.year)])].sort((a, b) => b - a);
  const seasonBlock = (year: number) => {
    const finals = state.palmares
      .filter((item) => item.year === year && item.kind !== 'stage')
      .sort((a, b) => a.place - b.place || a.name.localeCompare(b.name))
      .map((item) => `<li class="${item.place <= 3 ? 'podium' : ''}"><b>${placeWord(item.place)}</b> ${esc(item.name)}${item.kind === 'overall' ? ' <small>overall</small>' : ''}</li>`)
      .join('');
    const older = legacy
      .filter((item) => item.year === year && item.kind === 'stage')
      .map((item) => `<li><b>${placeWord(item.place)}</b> ${esc(item.name)}</li>`)
      .join('');
    const stages = notes
      .filter((note) => note.year === year)
      .map((note) => `<tr class="${note.place <= 3 ? 'podium' : ''}"><td>${esc(note.race)}</td><td class="muted">${esc(note.stage === note.race ? '' : note.stage)}</td><td class="num"><b>${placeWord(note.place)}</b></td><td class="num">${clock(note.time)}</td></tr>`)
      .join('');
    return `<section class="record-season">
      <h3>${year}</h3>
      ${finals || older ? `<ul class="record-finals">${finals}${older}</ul>` : '<p class="muted">No top 10 overall this season.</p>'}
      ${stages ? `<details><summary>Every stage you rode</summary><table class="standings"><tbody>${stages}</tbody></table></details>` : ''}
    </section>`;
  };
  const yours = years.length ? years.map(seasonBlock).join('') : '<p class="muted">Nothing on the palmarès yet. Your top 10s and every stage you ride go here.</p>';
  const saved = [...state.history, ...state.races];
  const byRace = new Map<string, typeof saved>();
  for (const race of saved) {
    const list = byRace.get(race.raceId) ?? [];
    list.push(race);
    byRace.set(race.raceId, list);
  }
  const order = (id: string) => {
    const race = RACES.find((item) => item.id === id);
    if (!race) return 9;
    if (race.id === 'france-tour' || race.id === 'italy-tour' || race.id === 'spanish-tour') return 0;
    if (race.champ) return 1;
    if (race.level === 'world') return 2;
    if (race.level === 'pro') return 3;
    return 4;
  };
  const blocks = [...byRace.entries()]
    .sort((a, b) => order(a[0]) - order(b[0]) || a[1][0].name.localeCompare(b[1][0].name))
    .map(([id, years]) => {
      const race = RACES.find((item) => item.id === id);
      const level = race ? raceKind(race) : '';
      const rows = [...years].sort((a, b) => b.year - a.year).flatMap((item) => {
        const spots = item.podium?.length ? item.podium : [{ riderId: item.winnerId, name: item.winnerName, team: item.winnerTeam }];
        return spots.map((spot, index) => `<tr class="${spot.riderId === 'player' ? 'me' : ''}"><td>${index === 0 ? item.year : ''}</td><td>${index + 1}</td><td>${kitMini(teamIdByName(spot.team))}${esc(spot.name)}</td><td>${esc(spot.team)}</td></tr>`);
      }).join('');
      return `<article><h3>${esc(years[0].name)} <small>${esc(level)}</small></h3><table class="standings"><tbody>${rows}</tbody></table></article>`;
    }).join('');
  return `<div class="career-record">${head}<section><h3>Your results</h3>${yours}</section><section class="podiums"><h3>Podiums</h3><p class="muted">First, second and third in every competition, kept from one season to the next.</p>${blocks || '<p>No races finished yet.</p>'}</section></div>`;
}

function briefHtml(career: Career, playerName = 'You'): string {
  const state = career.state!;
  const active = state.active;
  if (!active) return '<p>Pick a race from the calendar.</p>';
  const race = RACES.find((item) => item.id === active.raceId);
  if (!race) return '<p>That race is missing.</p>';
  const stage = race.stages[active.stageIndex];
  if (!stage) return '<p>That stage is missing.</p>';
  const window = stageWindow(stage);
  const when = raceDays(race, state.year)[active.stageIndex];
  const need = startMateCount(race);
  const chosen = new Set(active.squad ?? teammatesFor(state).map((rider) => rider.id));
  const picking = active.stageIndex === 0 && need > 0;
  const pool = picking ? eligibleMates(state.teamId, race, state) : [];
  const mateRow = (rider: (typeof pool)[number]) => {
    const { flat, mountain, sprint } = rider.attrs;
    const top = Math.max(flat, mountain, sprint);
    const cell = (value: number) => `<span class="num${value === top ? ' top' : ''}">${value}</span>`;
    return `<label class="mate${chosen.has(rider.id) ? ' on' : ''}"><input type="checkbox" data-career="squad" data-rider="${rider.id}" ${chosen.has(rider.id) ? 'checked' : ''}/><i aria-hidden="true"></i><span class="mate-name"><b>${esc(riderName(rider))}</b><small>${rider.country}</small></span>${cell(flat)}${cell(mountain)}${cell(sprint)}</label>`;
  };
  const mateHead = '<div class="mate-head" aria-hidden="true"><span></span><span>Rider</span><span>Flat</span><span>Mountain</span><span>Sprint</span></div>';
  const half = Math.ceil(pool.length / 2);
  const mates = picking
    ? [pool.slice(0, half), pool.slice(half)].filter((col) => col.length).map((col) => `<div class="mate-col">${mateHead}${col.map(mateRow).join('')}</div>`).join('')
    : squadStanding(state, active, playerName);
  const stars = aiField(race, state.teamId, true, active.squad, state)
    .sort((a, b) => rate(b.rider, race.profile, favoursPunch(race)) - rate(a.rider, race.profile, favoursPunch(race)))
    .slice(0, 8)
    .map((slot) => `<li><b>${kitMini(slot.rider.teamId)}${esc(riderName(slot.rider))}</b><span>${esc(teamById(slot.rider.teamId)?.name ?? slot.rider.country)}</span></li>`)
    .join('');
  const standing = (title: string, rows: ClassRow[], unit: 'time' | 'pts') => `<section><h3>${title}</h3>${raceStandingTable(rows, unit, state.teamId, playerName)}</section>`;
  const results = active.stageIndex > 0
    ? `<h4 class="brief-results-title">Current results · after stage ${active.stageIndex} of ${race.stages.length}</h4><div class="brief-results rank-grid">${standing('Overall', active.gc, 'time')}${standing('Sprint', active.sprint, 'pts')}${standing('Mountains', active.kom, 'pts')}</div>`
    : '';
  const TACTIC = TEAM_ORDERS;
  const tactics = (Object.keys(TACTIC) as CareerState['tactic'][]).map((tactic) => `<label class="seg${state.tactic === tactic ? ' on' : ''}"><input type="radio" name="tactic" data-career="tactic" data-tactic="${tactic}" ${state.tactic === tactic ? 'checked' : ''}/><b>${TACTIC[tactic][0]}</b><span>${TACTIC[tactic][1]}</span></label>`).join('');
  const stageLine = [stage.name !== race.name ? esc(stage.name) : '', window.reverse ? 'Ridden the other way' : ''].filter(Boolean).join(' · ');
  const stat = (label: string, value: string, unit = '') => `<div><dt>${label}</dt><dd>${value}${unit ? `<small>${unit}</small>` : ''}</dd></div>`;
  const ready = !picking || chosen.size === need;
  return `<div class="career-brief">
    <header class="brief-title">
      <div class="brief-name">
        <h3>${esc(race.name)}</h3>
        ${stageLine ? `<p>${stageLine}</p>` : ''}
      </div>
      <dl class="brief-stats">
        ${stat('Date', when ? formatDate(when.month, when.day) : '–')}
        ${stat('Distance', window.km.toFixed(1), 'km')}
        ${stat('Climbing', String(Math.round(window.ascent)), 'm')}
        ${stat('Terrain', terrainLabel(window.kind, terrainBand(window.ascent, window.km)))}
        ${stat('Stage', `${active.stageIndex + 1}<small>/${race.stages.length}</small>`)}
      </dl>
    </header>
    <div class="brief-top">
      ${briefStake(state, race, active)}
      <div class="brief-actions">
        ${active.stageIndex === 0 ? '<button class="brief-skip" type="button" data-career="skip">Skip this race</button>' : ''}
        <button class="btn primary big" type="button" data-career="start">Start stage</button>
      </div>
    </div>
    <div class="brief-map">
      <div class="brief-profile">
        <canvas class="route-profile stage-profile" data-stage="${race.id}:${active.stageIndex}"></canvas>
        <div class="brief-pace">
          <h4>Bunch pace</h4>
          ${window.kind === 'tt'
            ? paceRow('diff-tt', 'Time trial', state.ttWkg, 10)
            : `${paceRow('diff-flat', 'Flat', state.flatWkg)}${paceRow('diff-hill', 'Hills', state.hillWkg)}${paceRow('diff-mountain', 'Mountains', state.mountainWkg)}`}
        </div>
      </div>
      <section class="brief-watch">
        <h4>Riders to watch</h4>
        <ol>${stars}</ol>
      </section>
    </div>
    <section class="brief-squad">
      <header class="squad-head">
        <h4>Teammates</h4>
        ${picking ? `<span class="squad-count${ready ? ' ready' : ''}"><b>${chosen.size}</b>/${need} picked</span><span class="muted">This squad starts every stage.</span>` : '<span class="muted">The riders you chose for this race.</span>'}
      </header>
      ${picking ? `<div class="squad-pick">${mates}</div>` : `<ul class="squad-list">${mates}</ul>`}
      <h4 class="tactic-title">Team orders</h4>
      <div class="tactic" role="radiogroup" aria-label="Team orders">${tactics}</div>
    </section>
    ${results}
  </div>`;
}

/** "+1:23" behind the leader, "Leader", or a dash for a rider not on the overall. */
function gcGap(gc: ClassRow[], riderId: string): { place: number | null; gap: string } {
  const index = gc.findIndex((row) => row.riderId === riderId);
  if (index < 0) return { place: null, gap: '–' };
  if (index === 0) return { place: 1, gap: 'Leader' };
  const behind = gc[index].value - gc[0].value;
  return { place: index + 1, gap: behind < 0.5 ? 's.t.' : `+${clock(behind)}` };
}

/**
 * The squad on the brief: you first, then your teammates. From stage 2 on each has a place
 * overall and the time to the leader, and the list is in overall order.
 */
function squadStanding(state: CareerState, active: NonNullable<CareerState['active']>, playerName: string): string {
  const racing = active.stageIndex > 0;
  const mates = teammatesFor(state).map((rider) => ({ id: rider.id, name: rider.name, note: rider.role, me: false }));
  const everyone = [{ id: 'player', name: playerName || 'You', note: 'Leader of the team', me: true }, ...mates]
    .map((rider) => ({ ...rider, ...gcGap(active.gc, rider.id) }));
  if (racing) everyone.sort((a, b) => (a.place ?? 999) - (b.place ?? 999));
  return everyone.map((rider) => {
    const gc = racing ? `<span class="squad-gc"><b>${rider.place ? placeWord(rider.place) : '–'}</b> ${esc(rider.gap)}</span>` : '';
    return `<li class="${rider.me ? 'me' : 'teammate'}"><b>${esc(rider.name)}</b><span>${esc(rider.note)}</span>${gc}</li>`;
  }).join('');
}

/** A race classification on the brief: the top 8, then you and your teammates further down, in place. */
function raceStandingTable(rows: ClassRow[], unit: 'time' | 'pts', myTeam: string, playerName: string): string {
  if (!rows.length) return '<p class="muted">No points yet</p>';
  const mine = (row: ClassRow) => row.riderId === 'player' || row.teamId === myTeam;
  const shown = rows.map((row, index) => ({ row, place: index + 1 })).filter(({ row, place }) => place <= 8 || mine(row));
  const leader = rows[0].value;
  const body = shown.map(({ row, place }, index) => {
    const skipped = index > 0 && place > shown[index - 1].place + 1 ? '<tr class="gap" aria-hidden="true"><td colspan="4">⋮</td></tr>' : '';
    const name = row.riderId === 'player' ? playerName || 'You' : row.name;
    const value = unit === 'time'
      ? (place === 1 ? clock(row.value) : `+${clock(row.value - leader)}`)
      : `${row.value} pts`;
    return `${skipped}<tr class="${rowTone(row.riderId, row.teamId, myTeam)}"><td class="pos">${place}</td><td>${kitMini(row.teamId)}${esc(name)}</td><td class="muted">${esc(teamCode(row.teamId))}</td><td class="num">${value}</td></tr>`;
  }).join('');
  return `<table class="standings brief-class"><colgroup><col class="c-pos"/><col class="c-name"/><col class="c-team"/><col class="c-num"/></colgroup><tbody>${body}</tbody></table>`;
}

/** On the brief: where you stand in this race, what it pays, and how far the next teams are. */
function briefStake(state: CareerState, race: RaceDef, active: NonNullable<CareerState['active']>): string {
  const progress = teamProgress(state);
  const gc = active.stageIndex > 0 ? overallLine(active.gc) : '';
  return `<div class="brief-stake">
    ${gc ? `<p class="brief-gc">${gc}</p>` : ''}
    <p>${stakeLine(race)}</p>
    <p class="muted">You have <b>${progress.points}</b> · ${goalLine(progress.next)}</p>
  </div>`;
}
