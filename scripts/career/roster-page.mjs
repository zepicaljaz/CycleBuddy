// The page build-roster.mjs writes: every team, every rider, the ratings. One file, opens without a server.
import { KEYS, ROLE, PRO_SQUAD } from './build-roster.mjs';

/** The real team each of ours follows, and where its 2027 list comes from. */
const FOLLOWS = {
  atlas: 'UAE Team Emirates XRG', hive: 'Lease a Bike (was Visma)', bullion: 'Red Bull-Bora-Hansgrohe', marine: 'Decathlon CMA CGM', northfuel: 'Uno-X Mobility',
  crimson: 'Lidl-Trek', pinkedu: 'EF Education-EasyPost', astera: 'XDS Astana', movara: 'Movistar', ivory: 'Alpecin-Premier Tech', jayline: 'Jayco GreenEDGE',
  grenat: 'Netcompany Ineos', loire: 'Groupama-FDJ United', cobalt: 'Soudal Safety Jogger', pearl: 'Bahrain Victorious', goldhour: 'Tudor', creditrouge: 'Cofidis',
  lottosun: 'Lotto Intermarché', nordicjet: 'Unibet Rose Rockets', iberiasun: 'NSN Cycling Team', alpinepost: 'Pinarello Q36.5', dutchwind: 'Picnic PostNL',
};
const HEAD = { fl: 'Flat', hi: 'Hill', me: 'Med', mo: 'Mtn', tt: 'TT', sp: 'Spr', en: 'End', st: 'Sta', re: 'Rec' };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const tone = (v) => (v > 90 ? 'top' : v >= 85 ? 'a' : v >= 80 ? 'b' : v >= 75 ? 'c' : '');
const sure = (r) => r.sources.some((s) => s !== 'transfer lists');

function row(r) {
  const from = r.isNew ? `<small>${r.isNew === 'a lower team' ? 'new to the top level' : `from ${esc(r.isNew)}`}</small>` : '';
  return `<tr data-q="${esc(`${r.first} ${r.last} ${r.real} ${r.country}`.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase())}">
<th scope="row">${esc(r.first)} <b>${esc(r.last)}</b></th><td class="real">${esc(r.real)}${sure(r) ? '' : ' *'}${from}</td><td>${r.country}</td><td class="n">${r.age}${r.ageKnown ? '' : '?'}</td><td>${ROLE[r.type]}</td>${KEYS.map((k) => `<td class="n ${tone(r.r[k])}">${r.r[k]}</td>`).join('')}<td class="n best">${r.best}</td></tr>`;
}

function section(t) {
  const main = t.riders.filter((r) => !r.pro);
  const pro = t.riders.filter((r) => r.pro);
  const cols = 6 + KEYS.length;
  return `<section id="${t.id}">
<header><img src="${t.kit}" alt="" width="72" height="96"><div><h2>${esc(t.name)}</h2><p>Follows ${esc(FOLLOWS[t.id])}. ${t.riders.length} riders.</p></div></header>
<div class="scroll"><table><thead><tr><th>Our rider</th><th>Real rider</th><th>Country</th><th class="n">Age</th><th>Role</th>${KEYS.map((k) => `<th class="n">${HEAD[k]}</th>`).join('')}<th class="n">Best</th></tr></thead>
<tbody>${main.map(row).join('')}<tr class="cut"><td colspan="${cols}">These ${pro.length} have the lowest ratings and ride the Pro races</td></tr>${pro.map(row).join('')}</tbody></table></div></section>`;
}

export function page({ teams }) {
  const count = teams.reduce((n, t) => n + t.riders.length, 0);
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Career rosters 2027</title><style>
:root{--bg:#0f1720;--line:rgba(255,255,255,.12);--text:#f3f5f7;--muted:rgba(243,245,247,.68);--accent:#ff7f2a;--display:'Poppins','Avenir Next','Segoe UI',sans-serif;color-scheme:dark}
*{box-sizing:border-box}html{scroll-padding-top:16px}body{margin:0;background:var(--bg);color:var(--text);font:15px/1.4 'Roboto','Segoe UI',system-ui,sans-serif;display:grid;grid-template-columns:270px minmax(0,1fr)}
aside{position:sticky;top:0;height:100vh;overflow:auto;padding:20px 0 20px 20px;border-right:1px solid var(--line);scrollbar-width:thin}
h1,h2{font-family:var(--display);font-weight:800;text-transform:uppercase;letter-spacing:.01em;margin:0;line-height:1.1}h1{font-size:30px}h2{font-size:28px}
aside label{display:block;margin:0 16px 12px 0;color:var(--muted);font-size:14px}aside input{display:block;width:100%;margin-top:4px;font:inherit;font-size:16px;color:var(--text);background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.25);border-radius:3px;padding:9px 10px}
nav a{display:flex;align-items:center;gap:10px;padding:5px 12px 5px 0;color:var(--text);text-decoration:none;border-right:3px solid transparent}nav a:hover{background:rgba(255,255,255,.06)}nav a.on{border-color:var(--accent)}nav a.none{opacity:.35}
nav img{width:32px;height:32px;object-fit:cover;object-position:top;flex:none}nav b{display:block;font-size:15px;line-height:1.2}nav small{color:var(--muted);font-size:12.5px}
a:focus-visible,input:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
main{padding:24px 28px 60px;min-width:0}.intro{max-width:72ch}.intro p{margin:10px 0 0;color:var(--muted);font-size:16px}
.key{display:flex;flex-wrap:wrap;gap:4px 22px;margin:14px 0 0;padding:0;list-style:none;font-size:14px;font-variant-numeric:tabular-nums}
section{margin-top:44px}section header{display:flex;align-items:center;gap:16px;margin-bottom:8px}section header p{margin:4px 0 0;color:var(--muted);font-size:16px}
.scroll{overflow-x:auto}table{border-collapse:collapse;width:100%;min-width:900px;font-variant-numeric:tabular-nums}
thead th{color:var(--muted);font-size:13px;font-weight:600;text-align:left;border-bottom:1px solid rgba(255,255,255,.3)}th,td{padding:6px 8px;border-bottom:1px solid rgba(255,255,255,.07);white-space:nowrap}tbody th{text-align:left;font-weight:400}.n{text-align:right}thead .n{text-align:right}
td small{color:var(--muted);margin-left:8px;font-size:12.5px}.real{color:#c9d3dc}.top{color:#ff5a4f;font-weight:700}.a{color:#ffa05c;font-weight:700}.b{color:#ffd65a}.c{color:#8fdc9a}.best{font-weight:800;font-size:16px}
.cut td{padding:14px 8px 6px;color:var(--accent);font-weight:600;border-bottom-color:rgba(255,127,42,.5)}tr[hidden],section[hidden]{display:none}
.notes{max-width:80ch;margin-top:60px;border-top:1px solid var(--line);padding-top:20px;color:var(--muted)}.notes h2{color:var(--text);font-size:20px}.notes a{color:#ffa05c}
@media(max-width:1240px){body{font-size:14px;grid-template-columns:196px minmax(0,1fr)}aside{padding-left:14px}nav small{display:none}main{padding:20px 16px 60px}table{min-width:0}th,td{padding:6px 5px}td.real{white-space:normal}td small{display:block;margin:0}}
@media(max-width:820px){table{min-width:760px}tbody th{position:sticky;left:0;background:var(--bg)}body{display:block}aside{position:static;height:auto;border:0;padding:16px}nav{display:grid;grid-template-columns:1fr 1fr}main{padding:8px 16px 40px}aside label{margin-right:0}}
</style></head><body>
<aside><label>Find a rider<input id="q" type="search" placeholder="Our name or the real one"></label><nav aria-label="Teams">${teams.map((t) => `<a href="#${t.id}"><img src="${t.kit}" alt=""><span><b>${esc(t.name)}</b><small>${esc(FOLLOWS[t.id])}</small></span></a>`).join('')}</nav></aside>
<main><div class="intro"><h1>Career rosters 2027</h1>
<p>${count} riders in 22 teams, each one following a real rider on their 2027 team. The bottom ${PRO_SQUAD} of every team ride the Pro races.</p>
<ul class="key"><li><span class="top">Over 90</span> the very best</li><li><span class="a">85 to 90</span> world class</li><li><span class="b">80 to 84</span> can win World Tour races</li><li><span class="c">75 to 79</span> strong</li><li>under 75: a helper on this road</li></ul>
<p>Med is medium mountains, End endurance, Sta stamina, Rec recovery. A star after a real name means only news reports put the rider in that team, not a full team list. A question mark after an age means it is a guess.</p></div>
${teams.map(section).join('')}
<div class="notes"><h2>Where this comes from</h2>
<p>Team lists for 2027: <a href="https://www.cyclingranking.com/teams/2027">CyclingRanking</a> and the 2027 team pages on Dutch Wikipedia, checked against the transfer lists of <a href="https://www.domestiquecycling.com/en/features/the-2026-2027-transfer-overview/">Domestique</a>, <a href="https://www.idlprocycling.com/cycling/cycling-transfers-20262027-the-road-season-has-ended-but-the-transfer-market-is-in-full-swing">IDL Pro Cycling</a>, <a href="https://www.cyclingweekly.com/racing/all-the-pro-cycling-transfers-for-2027">Cycling Weekly</a> and <a href="https://procyclinguk.com/mens-cycling-transfers-hub/">ProCyclingUK</a>. Read on 27 December 2026.</p>
<p>No complete 2027 list was published for Lease a Bike. Its team is the 2026 one with the known arrivals and departures.</p>
<p>The ratings are our own judgement of each rider, checked against the 2026 ranking on CyclingRanking. They are not taken from another game. Helpers and young riders are the least certain.</p></div></main>
<script>
const q=document.getElementById('q'),links=[...document.querySelectorAll('nav a')],secs=[...document.querySelectorAll('section')];
q.addEventListener('input',()=>{const v=q.value.normalize('NFD').replace(/[\\u0300-\\u036f]/g,'').toLowerCase().trim();secs.forEach((s,i)=>{let hit=0;s.querySelectorAll('tr[data-q]').forEach(r=>{const ok=!v||r.dataset.q.includes(v);r.hidden=!ok;hit+=ok});s.querySelector('.cut').hidden=!!v;s.hidden=!hit;links[i].classList.toggle('none',!hit)})});
const seen=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting)links.forEach(a=>a.classList.toggle('on',a.hash==='#'+e.target.id))}),{rootMargin:'-10% 0px -80% 0px'});secs.forEach(s=>seen.observe(s));
</script></body></html>`;
}
