const { races, teams, riders, champKits } = DATA;
const $ = (s, el = document) => el.querySelector(s);
const MONTHS = ['', 'January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October'];
const LEN = [0, 31, 28, 31, 30, 31, 30, 31, 31, 30, 31];
const GROUPS = [
  { need: 0, title: 'Open now', text: 'Smaller teams. You are the leader from the first race.', ids: ['astera', 'pinkedu', 'loire', 'jayline', 'lottosun', 'creditrouge', 'dutchwind', 'nordicjet'] },
  { need: 800, title: 'From 800 points', text: 'Stronger teammates. Score 800 points in one season to open these.', ids: ['cobalt', 'iberiasun', 'alpinepost', 'goldhour', 'pearl', 'ivory', 'northfuel', 'movara'] },
  { need: 2500, title: 'From 2500 points', text: 'The six best teams in the world. Score 2500 points in one season.', ids: ['crimson', 'atlas', 'hive', 'bullion', 'grenat', 'marine'] },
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
const [MID, TOP] = [GROUPS[1].need, GROUPS[2].need];
let mine = 'lottosun'; let look = 'lottosun'; let next = 'cobalt'; let month = 5; let table = 'riders'; let browse = 'atlas'; let query = ''; let sortBy = -1;
const off = new Set([...SKIPPED, ...pro.map((r) => r.id)]);

const date = (r) => { const [a, b] = [r.from, r.to]; if (num(a) === num(b)) return `${a[1]} ${MONTHS[a[0]]}`; return a[0] === b[0] ? `${a[1]} to ${b[1]} ${MONTHS[a[0]]}` : `${a[1]} ${MONTHS[a[0]]} to ${b[1]} ${MONTHS[b[0]]}`; };
const tone = (v) => (v > 90 ? 'top' : v >= 85 ? 'a' : v >= 80 ? 'b' : v >= 75 ? 'c' : '');
const cell = (v) => `<td class="r ${tone(v)}">${v}</td>`;
const best = (r) => Math.max(...r.a.slice(0, 6));
const squad = (id) => riders.filter((r) => r.t === id);
const strength = (id, k) => { const v = squad(id).map((r) => r.a[k]).sort((a, b) => b - a); return Math.round((v[0] + v[1] + v[2]) / 3); };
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

const TITLES = { worldRoad: ['world', 'World Champion', 'World', 'road races'], worldTt: ['world', 'World Time Trial Champion', 'World TT', 'time trials'], euroRoad: ['euro', 'European Champion', 'European', 'road races'], euroTt: ['euro', 'European Time Trial Champion', 'European TT', 'time trials'] };
/** The small champion's jerseys after a name, with the title in words. */
const titles = (list) => list.map((k) => `<span class="title" title="${TITLES[k][1]}"><img src="${champKits[TITLES[k][0]]}" alt="${TITLES[k][1]}"><span aria-hidden="true">${TITLES[k][2]}</span></span>`).join('');
const plain = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const COLS = ['Flat', 'Hill', 'Med', 'Mtn', 'TT', 'Spr', 'End', 'Sta', 'Rec'];
/** The riders of the open team, or everyone the search finds. */
function roster() {
  const found = query ? riders.filter((r) => plain(`${r.n} ${teamOf[r.t].name} ${r.c}`).includes(plain(query))) : squad(browse);
  const rows = sortBy < 0 ? found : [...found].sort((a, b) => b.a[sortBy] - a.a[sortBy]);
  const shown = rows.slice(0, 60);
  const title = query ? `<h3>${found.length} ${found.length === 1 ? 'rider' : 'riders'} found</h3>${found.length > 60 ? '<p class="muted">The first 60 are shown.</p>' : ''}` : `<div class="head">${kit(browse, 'fig')}<div><h2>${teamOf[browse].name}</h2><p>${found.length} riders</p></div></div>`;
  return `${title}<div class="scroll"><table class="squad all rank"><thead><tr><th><button class="sort" data-sort="-1" aria-pressed="${sortBy < 0}">Rider</button></th><th>Country</th><th class="r">Age</th><th>Role</th>${COLS.map((c, i) => `<th class="r"><button class="sort" data-sort="${i}" aria-pressed="${sortBy === i}">${c}</button></th>`).join('')}</tr></thead><tbody>${shown.map((r) => `<tr><td>${query ? kit(r.t, 'mini', teamOf[r.t].name) : ''}${r.n}${titles(r.w)}</td><td>${r.c}</td><td class="r">${r.y}</td><td>${r.o}</td>${r.a.map(cell).join('')}</tr>`).join('')}</tbody></table></div>`;
}

function teamTable(ids, selected, locked) {
  return `<table class="teams"><thead><tr><th></th><th>Team</th><th class="who">Best riders</th><th class="r">Mountain</th><th class="r">Hills</th><th class="r">Sprint</th><th class="r hide">Time trial</th></tr></thead><tbody>${ids.map((id) => `<tr data-team="${id}" class="${id === selected ? 'on' : ''} ${locked ? 'locked' : ''}"><td>${kit(id, 'mini')}</td><td><button class="name" aria-pressed="${id === selected}">${teamOf[id].name}</button></td><td class="who">${squad(id).slice(0, 3).map(last).join(', ')}</td>${[3, 1, 5].map((k) => cell(strength(id, k))).join('')}<td class="r hide ${tone(strength(id, 4))}">${strength(id, 4)}</td></tr>`).join('')}</tbody></table>`;
}
const leaders = (id) => { const s = squad(id); const top = (k) => [...s].sort((a, b) => b.a[k] - a.a[k] || best(a) - best(b))[0]; return [['Mountains', top(3), 3], ['Hills', top(1), 1], ['Sprints', top(5), 5], ['Time trials', top(4), 4]]; };
const chosen = (id, action, text, open) => `<aside class="chosen">${kit(id, 'fig', `${teamOf[id].name} jersey`)}<div><h2>${teamOf[id].name}</h2><dl>${leaders(id).map(([t, r, k]) => `<dt>${t}</dt><dd>${r.n} <span class="${tone(r.a[k])}">${r.a[k]}</span></dd>`).join('')}</dl></div><button class="btn" data-act="${action}" ${open ? '' : 'disabled'}>${open ? text : `Opens at ${groupOf(id).need} points`}</button>`;

const SCREENS = {
  pick: ['Choose a team', 'Continental and Pro teams are gone. You start in the World Tour with one of eight smaller teams, and the other 14 open when you have the points.', () => `
    <h2>Choose your team</h2>
    <div class="pick"><div>${GROUPS.map((g) => `<section class="group"><h3>${g.title}</h3><p>${g.text}</p>${teamTable(g.ids, look, g.need > 0)}</section>`).join('')}</div>
    ${chosen(look, 'start', 'Start with this team', groupOf(look).need === 0)}<p>The numbers are the average of the team's three best riders.</p></aside></div>`],

  season: ['Season page', 'The meter now shows when more teams open. The season strip has more World Tour races, with the Pro races as small squares.', () => {
    const nextRace = byId['basque-week']; const s = nextRace.stages[0]; const proRace = byId['walloon-cup'];
    const state = (r) => { const hit = SAMPLE.find((x) => x[0] === r.id); return hit ? 'done' : r === nextRace ? 'next' : off.has(r.id) ? 'no' : ''; };
    return `<div class="head">${kit(mine, 'fig')}<div><h2>${teamOf[mine].name}</h2><p>World Tour, 30 March 2027</p></div></div>
    <nav class="links">${[['calendar', 'Calendar'], ['standings', 'Standings'], ['team', 'My team'], ['teams', 'All teams'], ['transfer', 'Transfers']].map(([k, t]) => `<button class="link" data-go="${k}">${t}</button>`).join('')}</nav>
    <div class="two"><div><section><p class="label">Next race</p><h3 class="huge">${nextRace.name}</h3><p class="when num">Stage 1 of ${nextRace.stages.length}, 5 April. ${s.km} km, ${s.up} m of climbing</p>${profile(s.prof)}
      <div class="go"><p class="num">Win the race <b>${nextRace.gc[0]}</b>, a stage <b>${nextRace.st[0]}</b>, 10th place <b>${nextRace.gc[9]}</b> points</p><button class="btn">Race brief</button></div></section>
      <section><p class="label" style="color:var(--pro)">Pro race before that</p><h3>${proRace.name}, 1 April</h3><div class="go"><p>Your second squad rides it. You can join them.</p><button class="btn plain" data-go="pro">Look at the race</button></div></section></div>
    <div><section><p class="label">Teams you can join</p><div class="points num"><p><b>${POINTS}</b>points this season</p><p><strong>${MID - POINTS} more</strong> opens 8 teams</p></div>
      <div class="meter num"><i style="width:${POINTS / TOP * 100}%"></i><div class="mark" style="left:${MID / TOP * 100}%"><span><b>${MID}</b>8 more teams</span></div><div class="mark" style="left:100%"><span><b>${TOP}</b>all 22 teams</span></div></div>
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
    const list = (rows, withTeam) => `<div class="scroll"><table class="squad"><thead><tr><th>Rider</th>${withTeam ? '<th>Team</th>' : '<th>Role</th>'}<th class="r">Hills</th><th class="r">Flat</th><th class="r">Sprint</th></tr></thead><tbody>${rows.map((x) => `<tr><td>${x.n}</td><td>${withTeam ? teamOf[x.t].name : x.o}</td>${[1, 0, 5].map((k) => cell(x.a[k])).join('')}</tr>`).join('')}</tbody></table></div>`;
    return `<p class="label" style="color:var(--pro)">Pro race</p><h2 class="huge">${r.name}</h2><p class="when num">1 April. ${s.km} km, ${s.up} m of climbing</p>${profile(s.prof)}
    <div class="choice"><label><input type="radio" name="ride" checked><b>Leave it to the second squad</b><span class="hide">You see the result, no points for you</span></label><label><input type="radio" name="ride"><b>Ride it with them</b><span class="num">Win ${r.gc[0]}, 10th place ${r.gc[9]} points</span></label></div>
    <button class="btn" id="proGo">See the result</button>
    <div class="cols"><section><h3>Your second squad</h3>${list(mates)}</section><section><h3>Riders to watch</h3>${list(watch, true)}</section></div>`;
  }],

  team: ['My team', 'The full 2027 roster, split in two squads by rating. The bottom 12 ride the Pro races.', () => {
    const rows = (list) => list.map((x) => `<tr><td>${x.n}${titles(x.w)}</td><td>${x.c}</td><td class="r">${x.y}</td><td>${x.o}</td>${x.a.map(cell).join('')}</tr>`).join('');
    const head = `<thead><tr><th>Rider</th><th>Country</th><th class="r">Age</th><th>Role</th>${['Flat', 'Hills', 'Medium', 'Mountain', 'Time trial', 'Sprint', 'Endurance', 'Stamina', 'Recovery'].map((k) => `<th class="r">${k}</th>`).join('')}</tr></thead>`;
    const s = squad(mine); const first = s.filter((x) => !x.p); const second = s.filter((x) => x.p);
    return `<div class="head">${kit(mine, 'fig')}<div><h2>${teamOf[mine].name}</h2><p>${s.length} riders and you</p></div></div>
    <div class="leaders">${leaders(mine).map(([t, x]) => `<p>${t}<b>${x.n}</b></p>`).join('')}</div>
    <section class="sect"><h3>World Tour squad</h3><p>You and ${first.length} riders. Seven of them ride each race with you.</p><div class="scroll"><table class="squad">${head}<tbody><tr class="me"><td>You</td><td></td><td></td><td>Leader</td><td colspan="9">Your own watts decide</td></tr>${rows(first)}</tbody></table></div></section>
    <section class="sect"><h3>Second squad</h3><p>${second.length} riders for the Pro races.</p><div class="scroll"><table class="squad">${head}<tbody>${rows(second)}</tbody></table></div></section>`;
  }],

  teams: ['All teams', 'New tab: every team with its riders. Click a column to sort. The four champions wear these jerseys until the championships in October 2027.', () => {
    const champ = (k) => { const r = riders.find((x) => x.w.includes(k)); return `<li><button data-browse="${r.t}"><img class="fig" src="${champKits[TITLES[k][0]]}" alt=""><span>${TITLES[k][1]}<b style="color:var(--text)">${r.n}</b>Worn in ${TITLES[k][3]}</span></button></li>`; };
    const has = (id) => titles(squad(id).flatMap((r) => r.w));
    return `<h2>All teams</h2><ul class="champs">${Object.keys(TITLES).map(champ).join('')}</ul>
    <div class="find"><label class="teamSel">Team<select id="teamSel">${teams.map((t) => `<option value="${t.id}" ${t.id === browse ? 'selected' : ''}>${t.name}</option>`).join('')}</select></label><label>Find a rider in any team<input type="search" id="find" value="${query.replace(/"/g, '&quot;')}"></label></div>
    <div class="browse"><ul class="list">${teams.map((t) => `<li><button data-browse="${t.id}" ${t.id === browse && !query ? 'aria-current="true"' : ''}>${kit(t.id, 'mini')}${t.name}${has(t.id)}</button></li>`).join('')}</ul><div id="roster">${roster()}</div></div>`;
  }],

  transfer: ['Transfer window', 'New: you can change teams in the middle of the season. This is the sample season on 1 August, with 1120 points, so the middle group is open.', () => {
    const open = GROUPS[1]; const top = GROUPS[2];
    return `<h2>Transfer window</h2><p class="when num">1 to 14 August. You have ${AUGUST} points, and they come with you.</p>
    <div class="pick"><div><section class="group" style="margin-top:0"><h3>Your team</h3><p>Stay, and nothing changes.</p>${teamTable([mine], next)}</section>
    <section class="group"><h3>New teams that want you</h3><p>You passed ${MID} points, so these stay open in every later season too.</p>${teamTable(open.ids, next)}</section>
    <section class="group"><h3>${TOP - AUGUST} points short</h3><p>These open at ${TOP} points in one season.</p>${teamTable(top.ids, next, true)}</section></div>
    ${chosen(next, 'sign', next === mine ? 'Stay with this team' : 'Sign with this team', groupOf(next).need <= AUGUST)}<p>${next === mine ? 'The next window is after the season.' : 'You ride for them from the next race.'}</p></aside></div>`;
  }],

  standings: ['Standings', 'Every rider now has the team jersey next to the name, and champions have theirs after it. The results of the other riders are made up for this preview.', () => {
    const luck = (s) => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return (h % 100) / 100; };
    const all = riders.map((r) => ({ n: r.n, t: r.t, w: r.w, p: Math.round(Math.max(0, (best(r) - 71) / 19) ** 2.6 * 780 * (best(r) > 90 ? 1 : 0.45 + 0.75 * luck(r.n))) }));
    const list = [...all, { n: 'You', t: mine, w: [], p: POINTS, me: 1 }].sort((a, b) => b.p - a.p); const at = list.findIndex((x) => x.me);
    const show = list.map((x, i) => ({ ...x, i })).filter((x) => x.i < 12 || Math.abs(x.i - at) <= 2);
    const tms = teams.map((t) => ({ id: t.id, p: list.filter((x) => x.t === t.id).slice(0, 10).reduce((n, x) => n + x.p, 0) })).sort((a, b) => b.p - a.p);
    const row = (x, gap) => `<tr class="${x.me ? 'me' : ''}" ${gap ? 'style="border-top:3px double rgba(255,255,255,.3)"' : ''}><td class="r">${x.i + 1}</td><td>${kit(x.t, 'mini')}${x.n}${titles(x.w)}</td><td class="hide">${teamOf[x.t].name}</td><td class="r">${x.p}</td></tr>`;
    return `<h2>World Tour standings</h2><p class="when">30 March 2027</p><nav class="links" style="margin:0 0 10px">${[['riders', 'Riders'], ['teams', 'Teams']].map(([k, t]) => `<button class="link" data-table="${k}" ${table === k ? 'aria-current="true"' : ''}>${t}</button>`).join('')}</nav>
    ${table === 'riders' ? `<table class="squad rank"><thead><tr><th class="r">Place</th><th>Rider</th><th class="hide">Team</th><th class="r">Points</th></tr></thead><tbody>${show.map((x, i) => row(x, i && x.i !== show[i - 1].i + 1)).join('')}</tbody></table>` : `<table class="squad"><thead><tr><th class="r">Place</th><th></th><th>Team</th><th class="r">Points</th></tr></thead><tbody>${tms.map((t, i) => `<tr class="${t.id === mine ? 'me' : ''}"><td class="r">${i + 1}</td><td>${kit(t.id, 'mini')}</td><td>${teamOf[t.id].name}</td><td class="r">${t.p}</td></tr>`).join('')}</tbody></table>`}`;
  }],
};

let at = SCREENS[location.hash.slice(1)] ? location.hash.slice(1) : 'pick';
function draw(top) {
  $('#tabs').innerHTML = Object.entries(SCREENS).map(([k, [t]]) => `<button class="link" data-go="${k}" ${k === at ? 'aria-current="page"' : ''}>${t}</button>`).join('');
  $('#note').textContent = SCREENS[at][1]; $('#screen').innerHTML = SCREENS[at][2]();
  if (top) { history.replaceState(null, '', `#${at}`); scrollTo(0, 0); $('#tabs [aria-current]').scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
}
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-go],[data-team],[data-act],[data-month],[data-table],[data-browse],[data-sort]'); if (!el) return;
  const d = el.dataset;
  if (d.go) { at = d.go; draw(true); $('#screen').focus({ preventScroll: true }); return; }
  if (d.act) { if (d.act === 'start') { mine = look; at = 'season'; } else { mine = next; at = 'team'; } draw(true); return; }
  if (d.team) { if (at === 'pick') look = d.team; else next = d.team; }
  if (d.browse) { browse = d.browse; query = ''; }
  if (d.sort) { sortBy = +d.sort; $('#roster').innerHTML = roster(); $(`[data-sort="${d.sort}"]`).focus({ preventScroll: true }); return; }
  if (d.month) month = +d.month;
  if (d.table) table = d.table;
  draw(); const back = d.browse ? `.list [data-browse="${d.browse}"]` : d.team ? `[data-team="${d.team}"] .name` : d.month ? `.mrow > [data-month="${d.month}"]` : `[data-table="${d.table}"]`; $(back)?.focus({ preventScroll: true });
});
document.addEventListener('input', (e) => { if (e.target.id !== 'find') return; query = e.target.value.trim(); $('#roster').innerHTML = roster(); $('.list [aria-current]')?.removeAttribute('aria-current'); if (!query) $(`.list [data-browse="${browse}"]`).setAttribute('aria-current', 'true'); });
document.addEventListener('change', (e) => {
  if (e.target.id === 'teamSel') { browse = e.target.value; query = ''; draw(); $('#teamSel').focus({ preventScroll: true }); return; }
  const id = e.target.dataset.race;
  if (id) { if (e.target.checked) { off.delete(id); const c = clash(byId[id]); if (c) off.add(c.id); } else off.add(id); draw(); $(`[data-race="${id}"]`)?.focus({ preventScroll: true }); }
  if (e.target.name === 'ride') $('#proGo').textContent = document.querySelectorAll('[name=ride]')[1].checked ? 'Race brief' : 'See the result';
});
draw();
