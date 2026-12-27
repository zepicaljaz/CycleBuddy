const { races, teams, riders, champKits, flags } = DATA;
const $ = (s, el = document) => el.querySelector(s);
const MONTHS = ['', 'January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October'];
const LEN = [0, 31, 28, 31, 30, 31, 30, 31, 31, 30, 31];
const GROUPS = [
  { need: 0, title: 'Open now', text: 'Smaller teams. You are the leader from the first race.', ids: ['astera', 'pinkedu', 'loire', 'jayline', 'lottosun', 'creditrouge', 'dutchwind', 'nordicjet'] },
  { need: 800, title: 'From 800 points', text: 'Stronger teammates. Score 800 points in one season to open these.', ids: ['cobalt', 'iberiasun', 'alpinepost', 'goldhour', 'pearl', 'northfuel'] },
  { need: 1800, title: 'From 1800 points', text: 'Five teams that fight for the big races. Score 1800 points in one season.', ids: ['crimson', 'grenat', 'marine', 'ivory', 'movara'] },
  { need: 3000, title: 'From 3000 points', text: 'The three best teams in the world. Score 3000 points in one season.', ids: ['atlas', 'hive', 'bullion'] },
];
/** The sample season: [race, overall place, [stage places]]. */
const SAMPLE = [['opening-classic', 9], ['gulf-classic', 14], ['south-week', 8, [30, 3, 12, 25, 9]], ['san-mare', 5], ['coast-classic', 12], ['riviera-tour', 10, [22, 14, 31, 11]], ['ridge-race', 7], ['ardenne-peak', 13]];
const SKIPPED = ['harbour-race', 'flandres', 'ardenne-arrow'];
const TODAY = 330;
const byId = Object.fromEntries(races.map((r) => [r.id, r]));
const teamOf = Object.fromEntries(teams.map((t) => [t.id, t]));
const num = ([m, d]) => m * 100 + d;
const world = races.filter((r) => r.level === 'world');
const pro = races.filter((r) => r.level === 'pro');
const scored = ([id, place, stages = []]) => (byId[id].gc[place - 1] ?? 0) + stages.reduce((n, p) => n + (byId[id].st[p - 1] ?? 0), 0);
const POINTS = SAMPLE.reduce((n, r) => n + scored(r), 0);
const AUGUST = 1120;
const [MID, HIGH, TOP] = GROUPS.slice(1).map((g) => g.need);
let mine = 'lottosun'; let look = 'lottosun'; let next = 'cobalt'; let month = 5; let table = 'riders'; let browse = null; let sortBy = -1;
const off = new Set([...SKIPPED, ...pro.map((r) => r.id)]);

const date = (r) => { const [a, b] = [r.from, r.to]; if (num(a) === num(b)) return `${a[1]} ${MONTHS[a[0]]}`; return a[0] === b[0] ? `${a[1]} to ${b[1]} ${MONTHS[a[0]]}` : `${a[1]} ${MONTHS[a[0]]} to ${b[1]} ${MONTHS[b[0]]}`; };
const tone = (v) => (v > 90 ? 'top' : v >= 85 ? 'a' : v >= 80 ? 'b' : v >= 75 ? 'c' : '');
const cell = (v) => `<td class="r ${tone(v)}">${v}</td>`;
const best = (r) => Math.max(...r.a.slice(0, 6));
const squad = (id) => riders.filter((r) => r.t === id);
const kit = (id, cls, alt = '') => `<img class="${cls}" src="${teamOf[id].kit}" alt="${alt}">`;
const last = (r) => r.n.slice(3);
const kind = (r) => (r.level === 'pro' ? 'Pro race' : r.level === 'champ' ? 'Championship' : 'World Tour');
const TERRAIN = { gc: 'Mountains', hilly: 'Hills', sprint: 'Flat', classic: 'Classic', tt: 'Time trial' };
const clash = (r) => races.find((o) => o !== r && num(o.from) <= num(r.to) && num(r.from) <= num(o.to));
const groupOf = (id) => GROUPS.find((g) => g.ids.includes(id));

function profile(points, tall = 110) {
  const lo = Math.min(...points); const span = Math.max(60, Math.max(...points) - lo);
  const line = points.map((e, i) => `${(i / (points.length - 1) * 600).toFixed(1)},${(tall - 4 - (e - lo) / span * (tall - 14)).toFixed(1)}`).join(' ');
  return `<svg class="profile" viewBox="0 0 600 ${tall}" preserveAspectRatio="none" aria-hidden="true"><polygon points="0,${tall} ${line} 600,${tall}" fill="rgba(255,127,42,.3)"/><polyline points="${line}" fill="none" stroke="#ff7f2a" stroke-width="2.5" vector-effect="non-scaling-stroke"/></svg>`;
}

const TITLES = { worldRoad: ['world', 'World Champion'], worldTt: ['world', 'World Time Trial Champion'], euroRoad: ['euro', 'European Champion'], euroTt: ['euro', 'European Time Trial Champion'] };
/** The small champion's jerseys. They have a column of their own, so a name never moves for them. */
const titles = (list) => list.map((k) => `<img class="champ" src="${champKits[TITLES[k][0]]}" alt="${TITLES[k][1]}" title="${TITLES[k][1]}">`).join('');
const flag = (code, text = true) => `<img class="flag" src="${flags[code].src}" alt="${text ? '' : flags[code].name}" title="${flags[code].name}">${text ? code : ''}`;
/** Column widths, the same for every table of a kind. 0 shares what is left; a name in the second place hides it on a phone. */
const cols = (list) => `<colgroup>${list.map(([w, c = '']) => `<col class="${c}" ${w ? `style="width:${w}px"` : ''}>`).join('')}</colgroup>`;
const STATS = [['Flat', 'Flat'], ['Hills', 'Hill'], ['Medium', 'Med'], ['Mountain', 'Mtn'], ['Time trial', 'TT'], ['Sprint', 'Spr'], ['Endurance', 'End'], ['Stamina', 'Sta'], ['Recovery', 'Rec']];

/** Every list of riders with ratings: my team and each team's page. */
function riderTable(list, { me = '', sort = false } = {}) {
  const rows = sort && sortBy >= 0 ? [...list].sort((a, b) => b.a[sortBy] - a.a[sortBy]) : list;
  const head = (i, text) => (sort ? `<button class="sort" data-sort="${i}" aria-pressed="${sortBy === i}">${text}</button>` : text);
  return `<div class="scroll"><table class="squad ratings">${cols([[170], [92], [88], [46], [128], ...STATS.map(() => [0])])}
    <thead><tr><th>${head(-1, 'Rider')}</th><th>Title</th><th>Country</th><th class="r">Age</th><th>Role</th>${STATS.map(([full, short], i) => `<th class="r">${head(i, `<span class="full">${full}</span><span class="short">${short}</span>`)}</th>`).join('')}</tr></thead>
    <tbody>${me}${rows.map((r) => `<tr><td>${r.n}</td><td>${titles(r.w)}</td><td>${flag(r.c)}</td><td class="r">${r.y}</td><td>${r.o}</td>${r.a.map(cell).join('')}</tr>`).join('')}</tbody></table></div>`;
}

/** A team's level: the average best rating of its eight strongest riders, as 1 to 5 stars. */
const power = (id) => squad(id).map(best).sort((a, b) => b - a).slice(0, 8).reduce((a, b) => a + b, 0) / 8;
const level = (id) => 1 + [80, 81.5, 82.9, 84.2].filter((mark) => power(id) >= mark).length;
const stars = (id) => `<span class="stars" role="img" aria-label="${level(id)} out of 5 stars">${[1, 2, 3, 4, 5].map((n) => `<svg viewBox="0 0 24 24" class="${n <= level(id) ? 'lit' : ''}" aria-hidden="true"><path d="M12 1.8l3.1 6.6 7.2.9-5.3 5 1.4 7.1-6.4-3.5-6.4 3.5L7 14.3l-5.3-5 7.2-.9z"/></svg>`).join('')}</span>`;

/** A team's rating in one skill: the average of its three best riders in that skill. */
const strength = (id, k) => Math.round(squad(id).map((r) => r.a[k]).sort((a, b) => b - a).slice(0, 3).reduce((a, b) => a + b, 0) / 3);
/** The teams to choose from: a click selects one. */
function teamTable(ids, selected, locked) {
  const row = (id) => { const v = [3, 1, 5, 4].map((k) => strength(id, k)); return `<tr data-team="${id}" class="${id === selected ? 'on' : ''} ${locked ? 'locked' : ''}"><td>${kit(id, 'mini')}</td><td><button class="name" aria-pressed="${id === selected}">${teamOf[id].name}</button></td><td class="who">${squad(id).slice(0, 3).map(last).join(', ')}</td>${v.map((x, i) => `<td class="r ${i === 3 ? 'hide' : ''} ${tone(x)}">${x}</td>`).join('')}<td class="r avg">${(v.reduce((a, b) => a + b, 0) / 4).toFixed(1)}</td></tr>`; };
  return `<table class="teams">${cols([[60], [146, 'tname'], [0, 'who'], [78, 'n1'], [54, 'n2'], [60, 'n3'], [84, 'hide'], [74, 'n4']])}
    <thead><tr><th></th><th>Team</th><th class="who">Best riders</th><th class="r"><span class="wide">Mountain</span><span class="slim">Mtn</span></th><th class="r">Hills</th><th class="r">Sprint</th><th class="r hide">Time trial</th><th class="r"><span class="wide">Average</span><span class="slim">Avg</span></th></tr></thead>
    <tbody>${ids.map(row).join('')}</tbody></table>`;
}

/** The order the owner chose for the top of the list; the rest follow by strength. */
const FIRST = ['atlas', 'hive', 'bullion', 'crimson'];
const place = (id) => (FIRST.includes(id) ? FIRST.indexOf(id) - 1000 : -power(id));
/** All teams, three in a row. A click opens the team. */
function teamList() {
  const team = ({ id, name }) => `<li><button data-browse="${id}">${kit(id, 'fig')}<span class="about"><b>${name}</b>${stars(id)}<span class="count">${squad(id).length} riders</span>${squad(id).slice(0, 3).map((r) => `<span class="top3">${flag(r.c, false)}${r.n}</span>`).join('')}</span></button></li>`;
  return `<ul class="wall">${[...teams].sort((a, b) => place(a.id) - place(b.id)).map(team).join('')}</ul>`;
}
const leaders = (id) => { const s = squad(id); const top = (k) => [...s].sort((a, b) => b.a[k] - a.a[k] || best(a) - best(b))[0]; return [['Mountains', top(3), 3], ['Hills', top(1), 1], ['Sprints', top(5), 5], ['Time trials', top(4), 4]]; };
const chosen = (id, action, text, open) => `<aside class="chosen">${kit(id, 'fig', `${teamOf[id].name} jersey`)}<div><h2>${teamOf[id].name}</h2><dl>${leaders(id).map(([t, r, k]) => `<dt>${t}</dt><dd>${r.n} <span class="${tone(r.a[k])}">${r.a[k]}</span></dd>`).join('')}</dl></div><button class="btn" data-act="${action}" ${open ? '' : 'disabled'}>${open ? text : `Opens at ${groupOf(id).need} points`}</button>`;

const SCREENS = {
  pick: ['Choose a team', 'Continental and Pro teams are gone. You start in the World Tour with one of eight smaller teams, and the other 14 open when you have the points.', () => `
    <h2>Choose your team</h2>
    <div class="pick"><div>${GROUPS.map((g) => `<section class="group"><h3>${g.title}</h3><p>${g.text}</p>${teamTable(g.ids, look, g.need > 0)}</section>`).join('')}</div>
    ${chosen(look, 'start', 'Start with this team', groupOf(look).need === 0)}<p>Above are the team's best riders. Each number in the list is the average of the team's three best riders in that skill, and Average is the mean of those four.</p></aside></div>`],

  season: ['Season page', 'The meter now shows when more teams open. The season strip has more World Tour races, with the Pro races as small squares.', () => {
    const nextRace = byId['basque-week']; const s = nextRace.stages[0]; const proRace = byId['walloon-cup'];
    const state = (r) => { const hit = SAMPLE.find((x) => x[0] === r.id); return hit ? 'done' : r === nextRace ? 'next' : off.has(r.id) ? 'no' : ''; };
    return `<div class="head">${kit(mine, 'fig')}<div><h2>${teamOf[mine].name}</h2><p>World Tour, 30 March 2027</p></div></div>
    <nav class="links">${[['calendar', 'Calendar'], ['standings', 'Standings'], ['team', 'My team'], ['teams', 'All teams'], ['transfer', 'Transfers']].map(([k, t]) => `<button class="link" data-go="${k}">${t}</button>`).join('')}</nav>
    <div class="two"><div><section><p class="label">Next race</p><h3 class="huge">${nextRace.name}</h3><p class="when num">Stage 1 of ${nextRace.stages.length}, 5 April. ${s.km} km, ${s.up} m of climbing</p>${profile(s.prof)}
      <div class="go"><p class="num">Win the race <b>${nextRace.gc[0]}</b>, a stage <b>${nextRace.st[0]}</b>, 10th place <b>${nextRace.gc[9]}</b> points</p><button class="btn">Race brief</button></div></section>
      <section><p class="label" style="color:var(--pro)">Pro race before that</p><h3>${proRace.name}, 1 April</h3><div class="go"><p>Your second squad rides it. You can join them.</p><button class="btn plain" data-go="pro">Look at the race</button></div></section></div>
    <div><section><p class="label">Teams you can join</p><div class="points num"><p><b>${POINTS}</b>points this season</p><p><strong>${MID - POINTS} more</strong> opens ${GROUPS[1].ids.length} teams</p></div>
      <div class="meter num"><i style="width:${POINTS / TOP * 100}%"></i><div class="mark" style="left:${MID / TOP * 100}%"><span><b>${MID}</b>${GROUPS[1].ids.length} more teams</span></div><div class="mark" style="left:${HIGH / TOP * 100}%"><span><b>${HIGH}</b>${GROUPS[2].ids.length} more teams</span></div><div class="mark" style="left:100%"><span><b>${TOP}</b>all 22 teams</span></div></div>
      <p class="muted">You can change teams from 1 to 14 August, or after the season.</p></section>
    <section><p class="label">Season</p><ol class="months">${MONTHS.slice(1).map((m, i) => `<li class="${i === 2 ? 'now' : ''}"><b>${m.slice(0, 3)}</b><div class="dots">${races.filter((r) => r.from[0] === i + 1).map((r) => `<span class="dot ${r.level === 'pro' ? 'pro' : ''} ${state(r)}" title="${r.name}"></span>`).join('')}</div></li>`).join('')}</ol>
      <p class="key"><span><i class="dot done"></i>Ridden</span><span><i class="dot next"></i>Next</span><span><i class="dot"></i>World Tour</span><span><i class="dot pro"></i>Pro race</span></p></section></div></div>`;
  }],

  calendar: ['Calendar', `${world.length} World Tour races, up from 14, and ${pro.length} Pro races below them. Click a month to see its races, and tick the ones you want to ride.`, () => {
    const bar = (r, m) => {
      const a = r.from[0] < m ? 1 : r.from[1]; const b = r.to[0] > m ? LEN[m] : r.to[1]; const days = b - a + 1;
      const same = races.filter((o) => (o.level === 'pro') === (r.level === 'pro') && o !== r && o.from[0] === m && o.from[1] > b).sort((x, y) => x.from[1] - y.from[1])[0];
      const gap = (same ? same.from[1] : 32) - b - 1; const need = (s) => s.length * 0.21 + 0.25;
      const fits = days >= need(r.name); const label = [r.name, r.name.split(' ').slice(0, -1).join(' '), r.name.split(' ')[0]].find((s) => s && (fits || need(s) <= gap)) ?? '';
      const t = { 'italy-tour': 'italy', 'france-tour': 'france', 'spanish-tour': 'spain' }[r.id] ?? r.level;
      return `<button class="ev ${r.level === 'pro' ? 'p' : 'w'} t-${t} ${fits ? '' : 'short'} ${off.has(r.id) ? 'skip' : ''}" style="left:${(a - 1) / 31 * 100}%;width:calc(${days / 31 * 100}% - 2px)" data-month="${m}" title="${r.name}, ${date(r)}" aria-label="${r.name}, ${date(r)}">${label ? `<span>${label}</span>` : ''}</button>`;
    };
    const list = races.filter((r) => r.from[0] === month || r.to[0] === month);
    return `<h2>Calendar 2027</h2><p class="key" style="margin-top:10px"><span><i class="dot done"></i>World Tour</span><span><i class="dot pro done"></i>Pro race</span><span><i class="dot"></i>Outline: you skip it</span></p>
    <div class="year">${MONTHS.slice(1).map((name, i) => `<div class="mrow ${i + 1 === month ? 'on' : ''}"><button data-month="${i + 1}" aria-label="${name}">${name.slice(0, 3)}</button><div class="lane">${races.filter((r) => r.from[0] === i + 1 || r.to[0] === i + 1).map((r) => bar(r, i + 1)).join('')}</div></div>`).join('')}</div>
    <section class="sect"><h3>${MONTHS[month]}</h3><table class="races"><thead><tr><th>Ride</th><th>Race</th><th class="hide">Terrain</th><th class="hide">Hardest day</th><th class="r">Stages</th><th class="r">Win</th></tr></thead><tbody>${list.map((r) => {
      const hard = [...r.stages].sort((a, b) => b.up - a.up)[0]; const c = clash(r);
      return `<tr><td><input type="checkbox" data-race="${r.id}" aria-label="Ride ${r.name}" ${off.has(r.id) ? '' : 'checked'}></td><td><span class="name">${r.name}</span><small><span class="kind ${r.level}">${kind(r)}</span>, ${date(r)}</small>${c ? `<small class="warn">Same days as ${c.name}. You can ride one of them.</small>` : ''}</td><td class="hide">${TERRAIN[r.profile]}</td><td class="hide">${profile(hard.prof, 60)}</td><td class="r">${r.stages.length}</td><td class="r">${r.gc[0]}</td></tr>`;
    }).join('')}</tbody></table></section>`;
  }],

  pro: ['Pro race', 'Each team sends 7 riders from the bottom 12 of its roster. You can ride too, for less than half the points of a World Tour race.', () => {
    const r = byId['walloon-cup']; const s = r.stages[0]; const weights = [1, 3, 1, 0, 0, 1];
    const score = (x) => x.a.slice(0, 6).reduce((n, v, i) => n + v * weights[i], 0) / 6; const sort = (list) => [...list].sort((a, b) => score(b) - score(a));
    const mates = sort(squad(mine).filter((x) => x.p)).slice(0, 7);
    const field = teams.flatMap((t) => sort(riders.filter((x) => x.t === t.id && x.p)).slice(0, 7)); const watch = sort(field.filter((x) => x.t !== mine)).slice(0, 7);
    const list = (rows, withTeam) => `<div class="scroll"><table class="squad">${cols([[0], [88], [150, 'hide'], [58, 'n2'], [58, 'n2'], [62, 'n3']])}<thead><tr><th>Rider</th><th>Country</th><th class="hide">${withTeam ? 'Team' : 'Role'}</th><th class="r">Hills</th><th class="r">Flat</th><th class="r">Sprint</th></tr></thead><tbody>${rows.map((x) => `<tr><td>${x.n}</td><td>${flag(x.c)}</td><td class="hide">${withTeam ? teamOf[x.t].name : x.o}</td>${[1, 0, 5].map((k) => cell(x.a[k])).join('')}</tr>`).join('')}</tbody></table></div>`;
    return `<p class="label" style="color:var(--pro)">Pro race</p><h2 class="huge">${r.name}</h2><p class="when num">1 April. ${s.km} km, ${s.up} m of climbing</p>${profile(s.prof)}
    <div class="choice"><label><input type="radio" name="ride" checked><b>Leave it to the second squad</b><span class="hide">You see the result, no points for you</span></label><label><input type="radio" name="ride"><b>Ride it with them</b><span class="num">Win ${r.gc[0]}, 10th place ${r.gc[9]} points</span></label></div>
    <button class="btn" id="proGo">See the result</button>
    <div class="cols"><section><h3>Your second squad</h3>${list(mates)}</section><section><h3>Riders to watch</h3>${list(watch, true)}</section></div>`;
  }],

  team: ['My team', 'The full 2027 roster, split in two squads by rating. The bottom 12 ride the Pro races.', () => {
    const s = squad(mine); const first = s.filter((x) => !x.p); const second = s.filter((x) => x.p);
    return `<div class="head">${kit(mine, 'fig')}<div><h2>${teamOf[mine].name}</h2><p>${s.length} riders and you</p></div></div>
    <div class="leaders">${leaders(mine).map(([t, x]) => `<p>${t}<b>${x.n}</b></p>`).join('')}</div>
    <section class="sect"><h3>World Tour squad</h3><p>You and ${first.length} riders. Seven of them ride each race with you.</p>${riderTable(first, { me: '<tr class="me"><td>You</td><td></td><td></td><td></td><td>Leader</td><td colspan="9">Your own watts decide</td></tr>' })}</section>
    <section class="sect"><h3>Second squad</h3><p>${second.length} riders for the Pro races.</p>${riderTable(second)}</section>`;
  }],

  teams: ['All teams', 'Click a team to see its riders and their ratings. The stars show how strong a team is, from its eight best riders, and the strongest teams come first.', () => {
    if (!browse) return `<h2>All teams</h2>${teamList()}`;
    const s = squad(browse); const won = s.flatMap((r) => r.w.map((k) => `<p>${titles([k])}<span>${TITLES[k][1]}</span> <b>${r.n}</b></p>`));
    return `<button class="link back" data-back>Back to all teams</button>
    <div class="head big">${kit(browse, 'fig')}<div><h2 class="huge">${teamOf[browse].name}</h2>${stars(browse)}<p>${s.length} riders</p>${won.length ? `<div class="won">${won.join('')}</div>` : ''}</div></div>
    <div id="roster">${riderTable(s, { sort: true })}</div>`;
  }],

  transfer: ['Transfer window', 'New: you can change teams in the middle of the season. This is the sample season on 1 August, with 1120 points, so the 800 point teams are open.', () => {
    const open = GROUPS[1];
    return `<h2>Transfer window</h2><p class="when num">1 to 14 August. You have ${AUGUST} points, and they come with you.</p>
    <div class="pick"><div><section class="group" style="margin-top:0"><h3>Your team</h3><p>Stay, and nothing changes.</p>${teamTable([mine], next)}</section>
    <section class="group"><h3>New teams that want you</h3><p>You passed ${MID} points, so these stay open in every later season too.</p>${teamTable(open.ids, next)}</section>
    ${GROUPS.slice(2).map((g) => `<section class="group"><h3>${g.need - AUGUST} points short</h3><p>These open at ${g.need} points in one season.</p>${teamTable(g.ids, next, true)}</section>`).join('')}</div>
    ${chosen(next, 'sign', next === mine ? 'Stay with this team' : 'Sign with this team', groupOf(next).need <= AUGUST)}<p>${next === mine ? 'The next window is after the season.' : 'You ride for them from the next race.'}</p></aside></div>`;
  }],

  standings: ['Standings', 'Riders, teams and now wins: every race, stage and overall win of the season, Pro races too. The results of the other riders are made up for this preview.', () => {
    const luck = (s) => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return (h % 100) / 100; };
    const all = riders.map((r) => ({ n: r.n, t: r.t, w: r.w, p: Math.round(Math.max(0, (best(r) - 71) / 19) ** 2.6 * 780 * (best(r) > 90 ? 1 : 0.45 + 0.75 * luck(r.n))) }));
    const list = [...all, { n: 'You', t: mine, w: [], p: POINTS, me: 1 }].sort((a, b) => b.p - a.p); const at = list.findIndex((x) => x.me);
    const show = list.map((x, i) => ({ ...x, i })).filter((x) => x.i < 12 || Math.abs(x.i - at) <= 2);
    const tms = teams.map((t) => ({ id: t.id, p: list.filter((x) => x.t === t.id).slice(0, 10).reduce((n, x) => n + x.p, 0) })).sort((a, b) => b.p - a.p);
    // Made-up winners for every race so far: the right rating for the course, and some luck.
    const SKILL = { Flat: 5, Hilly: 1, 'Medium mountain': 2, Mountain: 3, 'Time trial': 4, 'Hilly time trial': 4 };
    const won = {};
    const give = (r, tag, k, what) => { const form = (x) => x.a[k] + 9 * luck(tag + x.n + r.id); const x = riders.filter((y) => r.level === 'world' || y.p).reduce((a, b) => (form(b) > form(a) ? b : a)); (won[x.n] ??= { ...x, race: 0, stage: 0 })[what] += 1; };
    for (const r of races.filter((x) => num(x.to) <= TODAY)) { if (r.stages.length > 1) { r.stages.forEach((s, i) => give(r, `s${i}`, SKILL[s.label], 'stage')); give(r, 'gc', 2, 'race'); } else give(r, 'one', SKILL[r.stages[0].label], 'race'); }
    const wins = [...Object.values(won), { n: 'You', t: mine, w: [], race: 0, stage: 0, me: 1 }].map((x) => ({ ...x, all: x.race + x.stage })).sort((a, b) => b.all - a.all || b.race - a.race);
    const winRow = (x) => `<tr class="${x.me ? 'me' : ''}"><td class="r">${x.all ? wins.findIndex((y) => y.all === x.all) + 1 : ''}</td><td>${kit(x.t, 'mini')}</td><td>${x.n}</td><td>${titles(x.w)}</td><td class="hide">${teamOf[x.t].name}</td><td class="r hide">${x.race}</td><td class="r hide">${x.stage}</td><td class="r avg">${x.all}</td></tr>`;
    const winTable = () => `<table class="squad">${cols([[56, 'c1'], [60, 'c2'], [230, 'tname'], [110, 'tcol'], [0, 'hide'], [80, 'hide'], [80, 'hide'], [80, 'c3']])}<thead><tr><th class="r">Place</th><th></th><th>Rider</th><th>Title</th><th class="hide">Team</th><th class="r hide">Races</th><th class="r hide">Stages</th><th class="r">Wins</th></tr></thead><tbody>${wins.map(winRow).join('')}</tbody></table>`;
    const row = (x, gap) => `<tr class="${x.me ? 'me' : ''}" ${gap ? 'style="border-top:3px double rgba(255,255,255,.3)"' : ''}><td class="r">${x.i + 1}</td><td>${kit(x.t, 'mini')}</td><td>${x.n}</td><td>${titles(x.w)}</td><td class="hide">${teamOf[x.t].name}</td><td class="r">${x.p}</td></tr>`;
    return `<h2>World Tour standings</h2><p class="when">30 March 2027</p><nav class="links" style="margin:0 0 10px">${[['riders', 'Riders'], ['teams', 'Teams'], ['wins', 'Wins']].map(([k, t]) => `<button class="link" data-table="${k}" ${table === k ? 'aria-current="true"' : ''}>${t}</button>`).join('')}</nav>
    ${table === 'wins' ? winTable() : table === 'riders' ? `<table class="squad">${cols([[56, 'c1'], [60, 'c2'], [230, 'tname'], [110, 'tcol'], [0, 'hide'], [80, 'c3']])}<thead><tr><th class="r">Place</th><th></th><th>Rider</th><th>Title</th><th class="hide">Team</th><th class="r">Points</th></tr></thead><tbody>${show.map((x, i) => row(x, i && x.i !== show[i - 1].i + 1)).join('')}</tbody></table>` : `<table class="squad">${cols([[56, 'c1'], [60, 'c2'], [0], [80, 'c3']])}<thead><tr><th class="r">Place</th><th></th><th>Team</th><th class="r">Points</th></tr></thead><tbody>${tms.map((t, i) => `<tr class="${t.id === mine ? 'me' : ''}"><td class="r">${i + 1}</td><td>${kit(t.id, 'mini')}</td><td>${teamOf[t.id].name}</td><td class="r">${t.p}</td></tr>`).join('')}</tbody></table>`}`;
  }],
};

let at = SCREENS[location.hash.slice(1)] ? location.hash.slice(1) : 'pick';
function draw(top) {
  $('#tabs').innerHTML = Object.entries(SCREENS).map(([k, [t]]) => `<button class="link" data-go="${k}" ${k === at ? 'aria-current="page"' : ''}>${t}</button>`).join('');
  $('#note').textContent = SCREENS[at][1]; $('#screen').innerHTML = SCREENS[at][2]();
  if (top) { history.replaceState(null, '', `#${at}`); scrollTo(0, 0); $('#tabs [aria-current]').scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
}
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-go],[data-team],[data-act],[data-month],[data-table],[data-browse],[data-sort],[data-back]'); if (!el) return;
  const d = el.dataset;
  if (d.go) { at = d.go; browse = null; draw(true); $('#screen').focus({ preventScroll: true }); return; }
  if (d.act) { if (d.act === 'start') { mine = look; at = 'season'; } else { mine = next; at = 'team'; } draw(true); return; }
  if (d.team) { if (at === 'pick') look = d.team; else next = d.team; }
  if (d.browse) { browse = d.browse; sortBy = -1; draw(true); $('#screen').focus({ preventScroll: true }); return; }
  if ('back' in d) { const from = browse; browse = null; draw(true); $(`[data-browse="${from}"]`).focus(); return; }
  if (d.sort) { sortBy = +d.sort; const x = $('#roster .scroll').scrollLeft; $('#roster').innerHTML = riderTable(squad(browse), { sort: true }); $('#roster .scroll').scrollLeft = x; $(`[data-sort="${d.sort}"]`).focus({ preventScroll: true }); return; }
  if (d.month) month = +d.month;
  if (d.table) table = d.table;
  draw(); const back = d.team ? `[data-team="${d.team}"] .name` : d.month ? `.mrow > [data-month="${d.month}"]` : `[data-table="${d.table}"]`; $(back)?.focus({ preventScroll: true });
});
document.addEventListener('change', (e) => {
  const id = e.target.dataset.race;
  if (id) { if (e.target.checked) { off.delete(id); const c = clash(byId[id]); if (c) off.add(c.id); } else off.add(id); draw(); $(`[data-race="${id}"]`)?.focus({ preventScroll: true }); }
  if (e.target.name === 'ride') $('#proGo').textContent = document.querySelectorAll('[name=ride]')[1].checked ? 'Race brief' : 'See the result';
});
draw();
