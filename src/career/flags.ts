// Flags for the career lists, drawn as small SVG pictures in one 3:2 shape so every row lines up.
// Fine coats of arms are simplified: at 27 by 18 pixels only their colours and outline can be seen.
const W = 30; const H = 20;
const rect = (x: number, y: number, w: number, h: number, fill: string): string => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"/>`;
const sum = (list: number[]): number => list.reduce((a, b) => a + b, 0);
/** Stripes across (h) or upright (v): colours, and their widths when they differ. */
const h = (colors: string[], parts: number[] = colors.map(() => 1)): string => colors.map((c, i) => rect(0, sum(parts.slice(0, i)) / sum(parts) * H, W, parts[i] / sum(parts) * H + 0.02, c)).join('');
const v = (colors: string[]): string => colors.map((c, i) => rect(i * W / colors.length, 0, W / colors.length + 0.02, H, c)).join('');
const star = (x: number, y: number, r: number, fill: string, points = 5, inner = 0.382, extra = ''): string => `<polygon fill="${fill}" ${extra} points="${Array.from({ length: points * 2 }, (_, i) => { const a = Math.PI * i / points - Math.PI / 2; const q = i % 2 ? r * inner : r; return `${(x + q * Math.cos(a)).toFixed(2)},${(y + q * Math.sin(a)).toFixed(2)}`; }).join(' ')}"/>`;
/** Draws in the flag's own official grid, then fits it to a box. */
const grid = (w: number, hh: number, body: string, x = 0, y = 0, bw = W, bh = H) => `<svg x="${x}" y="${y}" width="${bw}" height="${bh}" viewBox="0 0 ${w} ${hh}" preserveAspectRatio="none">${body}</svg>`;
const nordic = (w: number, hh: number, field: string, bars: [number, number, number, string][]): string => grid(w, hh, rect(0, 0, w, hh, field) + bars.map(([x, y, t, c]) => rect(x, 0, t, hh, c) + rect(0, y, w, t, c)).join(''));
const jack = (x = 0, y = 0, w = W, hh = H) => grid(60, 30, `<clipPath id="j"><path d="M30,15h30v15zv15h-30zh-30v-15zv-15h30z"/></clipPath>${rect(0, 0, 60, 30, '#012169')}<path d="M0,0 60,30M60,0 0,30" stroke="#fff" stroke-width="6"/><path d="M0,0 60,30M60,0 0,30" clip-path="url(#j)" stroke="#c8102e" stroke-width="4"/><path d="M30,0v30M0,15h60" stroke="#fff" stroke-width="10"/><path d="M30,0v30M0,15h60" stroke="#c8102e" stroke-width="6"/>`, x, y, w, hh);
const shield = (x: number, y: number, w: number, hh: number, fill: string, extra = ''): string => `<path fill="${fill}" ${extra} d="M${x},${y}h${w}v${hh * 0.55}q0,${hh * 0.3} ${-w / 2},${hh * 0.45}q${-w / 2},${-hh * 0.15} ${-w / 2},${-hh * 0.45}z"/>`;
const rays = (x: number, y: number, r0: number, r1: number, n: number, fill: string): string => Array.from({ length: n }, (_, i) => { const a = 2 * Math.PI * i / n; const p = (r: number, d: number) => `${(x + r * Math.cos(a + d)).toFixed(2)},${(y + r * Math.sin(a + d)).toFixed(2)}`; return `<polygon fill="${fill}" points="${p(r0, -0.13)} ${p(r1, 0)} ${p(r0, 0.13)}"/>`; }).join('');
const LEAF = 'm4890 4430-45-863a95 95 0 0 1 111-98l859 151-116-320a65 65 0 0 1 20-73l941-762-212-99a65 65 0 0 1-34-79l186-572-542 115a65 65 0 0 1-73-38l-105-247-423 454a65 65 0 0 1-111-57l204-1052-327 189a65 65 0 0 1-91-27l-332-652-332 652a65 65 0 0 1-91 27l-327-189 204 1052a65 65 0 0 1-111 57l-423-454-105 247a65 65 0 0 1-73 38l-542-115 186 572a65 65 0 0 1-34 79l-212 99 941 762a65 65 0 0 1 20 73l-116 320 859-151a95 95 0 0 1 111 98l-45 863z';

const FLAGS: Record<string, [name: string, body: string]> = {
  AUS: ['Australia', rect(0, 0, W, H, '#012169') + jack(0, 0, 15, 10) + star(7.5, 15, 2.9, '#fff', 7, 0.45) + [[22.5, 3.4, 1.5], [22.5, 16.6, 1.5], [18.7, 8.7, 1.5], [25.9, 7.4, 1.5]].map(([x, y, r]) => star(x, y, r, '#fff', 7, 0.45)).join('') + star(24, 10.8, 0.9, '#fff')],
  AUT: ['Austria', h(['#c8102e', '#fff', '#c8102e'])],
  BEL: ['Belgium', v(['#000', '#fdda24', '#ef3340'])],
  CAN: ['Canada', rect(0, 0, W, H, '#fff') + rect(0, 0, 7.5, H, '#d52b1e') + rect(22.5, 0, 7.5, H, '#d52b1e') + `<path fill="#d52b1e" transform="translate(15 10) scale(.0037) translate(-4800 -2430)" d="${LEAF}"/>`],
  CHN: ['China', rect(0, 0, W, H, '#ee1c25') + star(5, 5, 3, '#ff0') + [[10, 2], [12, 4], [12, 7], [10, 9]].map(([x, y]) => star(x, y, 1, '#ff0')).join('')],
  COL: ['Colombia', h(['#fcd116', '#003893', '#ce1126'], [2, 1, 1])],
  CRO: ['Croatia', h(['#f00', '#fff', '#171796']) + shield(11.4, 5.2, 7.2, 9.6, '#fff') + `<clipPath id="c"><path d="M11.4,5.2h7.2v5.28q0,2.88 -3.6,4.32q-3.6,-1.44 -3.6,-4.32z"/></clipPath><g clip-path="url(#c)">${Array.from({ length: 35 }, (_, i) => (i % 2 ? '' : rect(11.4 + (i % 5) * 1.44, 5.2 + Math.floor(i / 5) * 1.44, 1.44, 1.44, '#f00'))).join('')}</g>` + [0, 1, 2, 3, 4].map((i) => rect(11.5 + i * 1.42, 3.4 + (i % 2) * 0.3, 1.3, 1.8, i % 2 ? '#171796' : '#0093dd')).join('')],
  CZE: ['Czechia', h(['#fff', '#d7141a']) + '<path fill="#11457e" d="M0,0 15,10 0,20z"/>'],
  DEN: ['Denmark', nordic(37, 28, '#c8102e', [[12, 12, 4, '#fff']])],
  ECU: ['Ecuador', h(['#ffdd00', '#034ea2', '#ed1c24'], [2, 1, 1]) + '<ellipse cx="15" cy="10.6" rx="2.5" ry="3.2" fill="#7cc4e8" stroke="#b8860b" stroke-width=".7"/><path fill="#5a7d3a" d="M12.8,12q2.2,-2.6 4.4,0q-.6,1.8 -2.2,1.8t-2.2,-1.8z"/><path fill="#3a2a1a" d="M10.6,5.6q2.6,-.4 4.4,1.2q1.8,-1.6 4.4,-1.2q-1.6,2.4 -4.4,2.2q-2.8,.2 -4.4,-2.2z"/>'],
  ERI: ['Eritrea', rect(0, 0, W, 10, '#12ad2b') + rect(0, 10, W, 10, '#4189dd') + '<path fill="#ea0437" d="M0,0 30,10 0,20z"/><circle cx="7.6" cy="10" r="3.7" fill="none" stroke="#ffc726" stroke-width=".9"/><path d="M7.6,13.4V7.4M7.6,10.6 6.1,8.8M7.6,10.6 9.1,8.8" stroke="#ffc726" stroke-width=".9" fill="none"/>'],
  ESP: ['Spain', h(['#aa151b', '#f1bf00', '#aa151b'], [1, 2, 1]) + rect(6.2, 7.6, 0.9, 5.2, '#d8d8d8') + rect(13, 7.6, 0.9, 5.2, '#d8d8d8') + shield(7.6, 7.4, 4.9, 6.2, '#aa151b') + rect(10.05, 7.4, 2.45, 2.6, '#f4f4f4') + rect(7.6, 10, 2.45, 2.2, '#e8b800') + rect(8, 5.7, 4.1, 1.5, '#aa151b') + rect(8, 6.9, 4.1, 0.5, '#c8960c')],
  EST: ['Estonia', h(['#0072ce', '#000', '#fff'])],
  FIN: ['Finland', nordic(18, 11, '#fff', [[5, 4, 3, '#002f6c']])],
  FRA: ['France', v(['#002654', '#fff', '#ce1126'])],
  GBR: ['Great Britain', jack()],
  GER: ['Germany', h(['#000', '#d00', '#ffce00'])],
  GRE: ['Greece', grid(27, 18, Array.from({ length: 9 }, (_, i) => rect(0, i * 2, 27, 2.02, i % 2 ? '#fff' : '#0d5eaf')).join('') + rect(0, 0, 10, 10, '#0d5eaf') + rect(4, 0, 2, 10, '#fff') + rect(0, 4, 10, 2, '#fff'))],
  HUN: ['Hungary', h(['#ce2939', '#fff', '#477050'])],
  IRL: ['Ireland', v(['#169b62', '#fff', '#ff883e'])],
  ISR: ['Israel', rect(0, 0, W, H, '#fff') + rect(0, 2, W, 3, '#0038b8') + rect(0, 15, W, 3, '#0038b8') + '<path d="M15,6.6 17.95,11.7H12.05zM15,13.4 12.05,8.3H17.95z" fill="none" stroke="#0038b8" stroke-width=".8"/>'],
  ITA: ['Italy', v(['#009246', '#fff', '#ce2b37'])],
  KAZ: ['Kazakhstan', rect(0, 0, W, H, '#00afca') + `<circle cx="16" cy="8" r="3" fill="#fec50c"/>${rays(16, 8, 3.4, 5, 16, '#fec50c')}<path fill="#fec50c" d="M8.6,10.4q3.6,4 7.4,3.4q3.8,.6 7.4,-3.4q-1,5.4 -5.8,5.8l-1.6,1.4l-1.6,-1.4q-4.8,-.4 -5.8,-5.8z"/><path d="M1.6,.8v18.4" stroke="#fec50c" stroke-width="1.5" stroke-dasharray="1.6 .7"/>`],
  LAT: ['Latvia', h(['#9e3039', '#fff', '#9e3039'], [2, 1, 2])],
  LTU: ['Lithuania', h(['#fdb913', '#006a44', '#c1272d'])],
  LUX: ['Luxembourg', h(['#ef3340', '#fff', '#00a3e0'])],
  MEX: ['Mexico', v(['#006847', '#fff', '#ce1126']) + '<path d="M11.7,10.4a3.3,3.3 0 0 0 6.6,0" fill="none" stroke="#3f8f4f" stroke-width="1.1"/><path fill="#7a4a1e" d="M12.6,7.6q1.6,-1.6 3.2,-.6l1.4,.2l-.8,.8q1,1.6 -.4,3.2l-1.6,.8l-1,-1.4q-1.4,-1 -.8,-3z"/>'],
  MON: ['Monaco', h(['#ce1126', '#fff'])],
  NED: ['Netherlands', h(['#ae1c28', '#fff', '#21468b'])],
  NOR: ['Norway', nordic(22, 16, '#ba0c2f', [[6, 6, 4, '#fff'], [7, 7, 2, '#00205b']])],
  NZL: ['New Zealand', rect(0, 0, W, H, '#012169') + jack(0, 0, 15, 10) + [[22.5, 4, 1.5], [22.5, 16, 1.8], [19.2, 8.8, 1.6], [25.4, 7.7, 1.4]].map(([x, y, r]) => star(x, y, r, '#c8102e', 5, 0.382, 'stroke="#fff" stroke-width=".5"')).join('')],
  POL: ['Poland', h(['#fff', '#dc143c'])],
  POR: ['Portugal', rect(0, 0, 12, H, '#060') + rect(12, 0, 18, H, '#f00') + '<circle cx="12" cy="10" r="4" fill="none" stroke="#ff0" stroke-width="1.1"/>' + shield(9.6, 7.2, 4.8, 6, '#fff', 'stroke="#f00" stroke-width=".9"') + [[12, 8.6], [12, 10], [12, 11.4], [10.8, 10], [13.2, 10]].map(([x, y]) => rect(x - 0.42, y - 0.5, 0.84, 1, '#039')).join('')],
  RSA: ['South Africa', grid(90, 60, `<clipPath id="t"><path d="M0,0V60L45,30z"/></clipPath>${rect(0, 0, 90, 30, '#e03c31')}${rect(0, 30, 90, 30, '#001489')}<g fill="none"><path d="M90,30H45L0,0v60l45,-30" stroke="#fff" stroke-width="20"/><path d="M0,0 45,30 0,60" fill="#000" stroke="#ffb81c" stroke-width="20" clip-path="url(#t)"/><path d="M0,0 45,30H90M45,30 0,60" stroke="#007749" stroke-width="12"/></g>`)],
  RUS: ['Russia', h(['#fff', '#0039a6', '#d52b1e'])],
  SLO: ['Slovenia', h(['#fff', '#005da4', '#ed1c24']) + shield(5.4, 3.4, 5, 6.8, '#005da4', 'stroke="#ed1c24" stroke-width=".6"') + '<path fill="#fff" d="M5.7,8 6.8,6.6 7.3,7.1 7.9,5.9 8.5,7.1 9,6.6 10.1,8q-.6,1.3 -2.2,1.9q-1.6,-.6 -2.2,-1.9z"/>' + [[7.9, 5.2], [7, 4.3], [8.8, 4.3]].map(([x, y]) => star(x, y, 0.5, '#ffdd00', 6, 0.55)).join('')],
  SUI: ['Switzerland', rect(0, 0, W, H, '#da291c') + rect(13, 4, 4, 12, '#fff') + rect(9, 8, 12, 4, '#fff')],
  SVK: ['Slovakia', h(['#fff', '#0b4ea2', '#ee1c25']) + shield(5, 4.6, 7.6, 10.8, '#ee1c25', 'stroke="#fff" stroke-width=".8"') + '<path d="M8.8,6v6.4M7.2,7.6h3.2M6.6,9.6h4.4" stroke="#fff" stroke-width="1"/><path fill="#0b4ea2" d="M5.6,12.2q1.4,-1.4 2.2,-.2q1,-1.6 2,0q.8,-1.2 2.2,.2q-.8,1.8 -3.2,2.8q-2.4,-1 -3.2,-2.8z"/>'],
  SWE: ['Sweden', nordic(16, 10, '#006aa7', [[5, 4, 2, '#fecc02']])],
  URU: ['Uruguay', Array.from({ length: 9 }, (_, i) => rect(0, i * H / 9, W, H / 9 + 0.02, i % 2 ? '#0038a8' : '#fff')).join('') + rect(0, 0, 11, H / 9 * 5, '#fff') + rays(5.5, 5.5, 2, 4.4, 16, '#fcd116') + '<circle cx="5.5" cy="5.5" r="2.2" fill="#fcd116" stroke="#7b3f00" stroke-width=".25"/>'],
  USA: ['United States', Array.from({ length: 13 }, (_, i) => rect(0, i * H / 13, W, H / 13 + 0.02, i % 2 ? '#fff' : '#b31942')).join('') + rect(0, 0, 12, H / 13 * 7, '#0a3161') + Array.from({ length: 9 }, (_, r) => Array.from({ length: r % 2 ? 5 : 6 }, (_, c) => star(1 + c * 2 + (r % 2), 1.08 * (r + 1), 0.55, '#fff')).join('')).join('')],
  VEN: ['Venezuela', h(['#ffcc00', '#00247d', '#cf142b']) + Array.from({ length: 8 }, (_, i) => { const a = Math.PI * (1.1 + 0.8 * i / 7); return star(15 + 5 * Math.cos(a), 13 + 5 * Math.sin(a), 0.75, '#fff'); }).join('')],
};

/** The country's name for a rider's code: SLO is Slovenia. */
export const nationName = (code: string): string => FLAGS[code]?.[0] ?? code;

/** Every country with a drawn flag, by name. */
export const NATIONS: string[] = Object.keys(FLAGS).sort((a, b) => nationName(a).localeCompare(nationName(b)));

const SRC = new Map<string, string>();

/** The flag as an image address, or undefined for a country without a drawing. */
export function flagSrc(code: string): string | undefined {
  if (!FLAGS[code]) return undefined;
  let src = SRC.get(code);
  if (!src) {
    src = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">${FLAGS[code][1]}</svg>`)}`;
    SRC.set(code, src);
  }
  return src;
}
