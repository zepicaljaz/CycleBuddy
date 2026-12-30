// The road picker of Free ride, Hill climb race and Training plans: a list of names on the left
// (search and sort), the chosen climb or route whole on the right (roadDetail.ts, ui/roadPanel.ts).
// The app gives it rows and what to show; it keeps the list, the search and the keys.
import type { Difficulty } from '../routes/types';
import { escapeHtml as esc, f0, f1, mountRoadPanel, type RoadPanelHost } from '../ui/roadPanel';
import { LOCK } from '../ui/premium';
import { DIFFICULTY_LABEL, rideDetail, roadDetailHtml, type RoadDetail } from './roadDetail';

export const DIFFICULTY_RANK: Record<Difficulty, number> = { flat: 0, hilly: 1, medium: 2, mountain: 3, epic: 4 };

export type PickSort = 'distance' | 'elevation' | 'grade' | 'type' | 'country' | 'loop';

/** One road in the list. */
export interface PickRow {
  id: string;
  name: string;
  /** Another name for it. Only searched. */
  also?: string;
  lengthM: number;
  gainM: number;
  difficulty: Difficulty;
  /** Average gradient, 0..1 (climbs). */
  grade?: number;
  country?: string;
  region?: string;
  /** The loop or route a climb is on. */
  loop?: string;
  /** It needs Premium, and the rider has none. It can be looked at, not ridden. */
  locked?: boolean;
}

/** What the rider set. The app keeps one per screen, so it is still there after a ride. */
export interface PickState {
  sort: PickSort;
  desc: boolean;
  query: string;
}

const SORT_LABEL: Record<PickSort, string> = { distance: 'Distance', elevation: 'Elevation', grade: 'Grade', type: 'Type', country: 'Country', loop: 'Loop' };

/** Distance, elevation and grade open with the biggest; type, country and loop from flat and from A. */
const startsDesc = (sort: PickSort): boolean => sort === 'distance' || sort === 'elevation' || sort === 'grade';

export function sortHint(sort: PickSort, desc: boolean): string {
  if (sort === 'distance') return desc ? 'Longest first' : 'Shortest first';
  if (sort === 'elevation') return desc ? 'Most climbing first' : 'Least climbing first';
  if (sort === 'grade') return desc ? 'Steepest first' : 'Shallowest first';
  if (sort === 'type') return desc ? 'Epic first' : 'Flat first';
  return desc ? 'Z to A' : 'A to Z';
}

/** Lower case, no accents: "vrsic" finds Vršič. */
export function fold(value: string): string {
  return value.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/[’']/g, '');
}

/** Every word of the search is somewhere in the road's name, place, loop or type. */
export function matchesQuery(row: PickRow, query: string): boolean {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const hay = fold([row.name, row.also, row.country, row.region, row.loop, DIFFICULTY_LABEL[row.difficulty]].filter(Boolean).join(' '));
  return words.every((word) => hay.includes(word));
}

export function sortRows(rows: readonly PickRow[], sort: PickSort, desc: boolean): PickRow[] {
  const dir = desc ? -1 : 1;
  const byName = (a: PickRow, b: PickRow) => a.name.localeCompare(b.name);
  const text = (row: PickRow) => (sort === 'country' ? row.country : row.loop) ?? '';
  const value = (row: PickRow) =>
    sort === 'distance' ? row.lengthM : sort === 'elevation' ? row.gainM : sort === 'grade' ? row.grade ?? 0 : DIFFICULTY_RANK[row.difficulty];
  return [...rows].sort((a, b) =>
    sort === 'country' || sort === 'loop' ? dir * text(a).localeCompare(text(b)) || byName(a, b) : dir * (value(a) - value(b)) || byName(a, b));
}

/** The heading a row stands under: only when the list is sorted by something many roads share. */
function groupOf(row: PickRow, sort: PickSort): string {
  if (sort === 'type') return DIFFICULTY_LABEL[row.difficulty];
  if (sort === 'country') return row.country ?? '';
  if (sort === 'loop') return row.loop ?? '';
  return '';
}

function rowHtml(row: PickRow, sort: PickSort, selected: boolean): string {
  // Under the name: where it is and its type, less what the heading above already says.
  const place = row.loop && row.loop !== row.name ? row.loop : row.country ?? row.region ?? '';
  const under = [place, DIFFICULTY_LABEL[row.difficulty]].filter((s) => s && s !== groupOf(row, sort)).join(' · ');
  const second = sort === 'grade' && row.grade !== undefined ? `${f1(row.grade * 100)} %` : `${f0(row.gainM)} m`;
  return `<button type="button" class="pick-row${row.locked ? ' locked' : ''}" role="option" data-road="${esc(row.id)}" aria-selected="${selected}" tabindex="${selected ? 0 : -1}">
      <span class="pick-name"><b>${row.locked ? LOCK : ''}${esc(row.name)}</b><small>${esc(under)}</small></span>
      <span class="pick-nums"><b>${f1(row.lengthM / 1000)} km</b><small>${second}</small></span>
    </button>`;
}

/** The list's rows, with headings when sorted by type, country or loop. */
export function rowsHtml(rows: readonly PickRow[], state: PickState, selected: string, noun: string): string {
  const sorted = sortRows(rows.filter((row) => matchesQuery(row, state.query)), state.sort, state.desc);
  // With locked roads the free ones come first, unless the sort has headings of its own.
  const split = sorted.some((row) => row.locked) && !sorted.some((row) => groupOf(row, state.sort));
  const shown = split ? [...sorted.filter((row) => !row.locked), ...sorted.filter((row) => row.locked)] : sorted;
  const heading = (row: PickRow) => (split ? (row.locked ? 'Premium' : 'Free') : groupOf(row, state.sort));
  if (!shown.length) return `<p class="pick-none">No ${esc(noun)} matches that.</p>`;
  // The keyboard comes in at the chosen road, or at the first one when the search hides it.
  const inList = shown.some((row) => row.id === selected);
  const parts: string[] = [];
  let last = '';
  for (const row of shown) {
    const group = heading(row);
    if (group && group !== last) {
      last = group;
      parts.push(`<p class="pick-group" role="presentation">${esc(group)} <span>${shown.filter((r) => heading(r) === group).length}</span></p>`);
    }
    parts.push(rowHtml(row, state.sort, row.id === selected));
  }
  const html = parts.join('');
  return inList ? html : html.replace('tabindex="-1"', 'tabindex="0"');
}

function sortsHtml(sorts: readonly PickSort[], state: PickState): string {
  return sorts
    .map((sort) => {
      const on = sort === state.sort;
      const desc = on ? state.desc : startsDesc(sort);
      return `<button type="button" data-pick-sort="${sort}" aria-pressed="${on}" title="${sortHint(sort, desc)}">${SORT_LABEL[sort]}${on ? `<span aria-hidden="true">${desc ? '↓' : '↑'}</span>` : ''}</button>`;
    })
    .join('');
}

export interface PickerView {
  rows: readonly PickRow[];
  sorts: readonly PickSort[];
  state: PickState;
  selected: string;
  /** "climb" and "climbs". */
  noun: [string, string];
  /** HTML over the search: Hill climb's switch between the two kinds of climb. */
  above?: string;
  /** HTML under the search: Hill climb's loop filter. */
  below?: string;
  /** HTML at the right of the count, just over the list: Hill climb's "Show reversed climbs". */
  beside?: string;
}

/** A list keeps its sort only where that sort exists; else it falls back to elevation. */
function validSort(v: Pick<PickerView, 'sorts' | 'state'>): void {
  if (v.sorts.includes(v.state.sort)) return;
  v.state.sort = 'elevation';
  v.state.desc = false;
}

const countText = (v: PickerView): string => {
  const n = v.rows.filter((row) => matchesQuery(row, v.state.query)).length;
  const all = v.rows.length;
  return `${n === all ? all : `${n} of ${all}`} ${all === 1 ? v.noun[0] : v.noun[1]}`;
};

/** The picker's HTML. The right side is filled in by `bindRoadPicker`, once its size is known. */
export function roadPickerHtml(v: PickerView): string {
  validSort(v);
  return `
    <div class="road-picker">
      <div class="pick-side">
        <div class="pick-tools">
          ${v.above ?? ''}
          <input class="pick-search" type="search" placeholder="Search ${esc(v.noun[1])}" aria-label="Search ${esc(v.noun[1])}" value="${esc(v.state.query)}" autocomplete="off" spellcheck="false" />
          ${v.below ?? ''}
          <div class="pick-sorts" role="group" aria-label="Sort by">${sortsHtml(v.sorts, v.state)}</div>
          <div class="pick-over"><p class="pick-count" aria-live="polite">${countText(v)}</p>${v.beside ?? ''}</div>
        </div>
        <div class="pick-list" role="listbox" aria-label="${esc(v.noun[1])}">${rowsHtml(v.rows, v.state, v.selected, v.noun[0])}</div>
      </div>
      <div class="pick-detail" aria-live="off"></div>
    </div>`;
}

export interface PickerActions {
  /** What to show for a road now (its index figures alone while its file is on the way). */
  detail(id: string): RoadDetail | null;
  /** Fetches a road's file. Resolves at once when it is there. */
  load(id: string): Promise<void>;
  /** The rider chose another road. */
  onSelect(id: string): void;
  /** The chosen road's file has arrived. */
  onLoaded?(id: string): void;
  onLoadError?(): void;
  onReverse?(id: string, reverse: boolean): void;
  onQuery?(query: string): void;
}

export interface RoadPicker {
  /** Draws the right side again (a best time arrived, the way round changed). */
  redraw(): void;
  stop(): void;
}

/** Wires a picker that is on the page. It takes `v.selected` along as the choice changes. */
export function bindRoadPicker(root: HTMLElement, v: PickerView, act: PickerActions): RoadPicker {
  const list = root.querySelector<HTMLElement>('.pick-list')!;
  const search = root.querySelector<HTMLInputElement>('.pick-search')!;
  const sorts = root.querySelector<HTMLElement>('.pick-sorts')!;
  const count = root.querySelector<HTMLElement>('.pick-count')!;
  const panel = root.querySelector<HTMLElement>('.pick-detail')!;
  const host: RoadPanelHost<string> = mountRoadPanel(
    panel,
    (id, w, h) => {
      const detail = act.detail(id);
      return detail ? roadDetailHtml(detail, w, h) : '';
    },
    (el, id) => {
      const detail = act.detail(id);
      return detail ? rideDetail(el, detail) : () => {};
    },
  );
  const rows = () => [...list.querySelectorAll<HTMLButtonElement>('[data-road]')];
  const rowOf = (id: string) => rows().find((row) => row.dataset.road === id);

  /** Shows the chosen road, now if its file is here, else its figures first and the rest when it arrives. */
  const show = (animate: boolean) => {
    const id = v.selected;
    if (!id) return;
    host.show(id, animate);
    if (act.detail(id)?.route) return;
    act.load(id).then(
      () => {
        if (!panel.isConnected || v.selected !== id) return;
        // First what it changes round the panel (the start points), so the panel is drawn at its final size.
        act.onLoaded?.(id);
        host.show(id, animate);
      },
      () => {
        if (panel.isConnected && v.selected === id) act.onLoadError?.();
      },
    );
  };

  const select = (row: HTMLButtonElement, focus: boolean) => {
    const id = row.dataset.road!;
    if (focus) row.focus({ preventScroll: true });
    row.scrollIntoView({ block: 'nearest' });
    if (id === v.selected) return;
    v.selected = id;
    for (const other of rows()) {
      other.setAttribute('aria-selected', String(other === row));
      other.tabIndex = other === row ? 0 : -1;
    }
    panel.scrollTop = 0;
    act.onSelect(id);
    show(true);
  };

  const paintList = () => {
    list.innerHTML = rowsHtml(v.rows, v.state, v.selected, v.noun[0]);
    sorts.innerHTML = sortsHtml(v.sorts, v.state);
    count.textContent = countText(v);
  };

  list.addEventListener('click', (event) => {
    const row = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('[data-road]') : null;
    if (row) select(row, false);
  });
  list.addEventListener('keydown', (event) => {
    const all = rows();
    const at = all.indexOf(document.activeElement as HTMLButtonElement);
    if (at < 0) return;
    const to = event.key === 'ArrowDown' ? at + 1 : event.key === 'ArrowUp' ? at - 1 : event.key === 'Home' ? 0 : event.key === 'End' ? all.length - 1 : -2;
    if (to === -2) return;
    event.preventDefault();
    if (to === -1) search.focus();
    else if (all[to]) select(all[to], true);
  });
  search.addEventListener('input', () => {
    v.state.query = search.value;
    paintList();
    list.scrollTop = 0;
    act.onQuery?.(search.value);
  });
  search.addEventListener('keydown', (event) => {
    // Down goes to the list; Enter takes the first road found.
    if (event.key !== 'ArrowDown' && event.key !== 'Enter') return;
    const first = rows()[0];
    if (!first) return;
    event.preventDefault();
    select(first, true);
  });
  sorts.addEventListener('click', (event) => {
    const button = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-pick-sort]') : null;
    const sort = v.sorts.find((s) => s === button?.dataset.pickSort);
    if (!sort) return;
    if (v.state.sort === sort) v.state.desc = !v.state.desc;
    else {
      v.state.sort = sort;
      v.state.desc = startsDesc(sort);
    }
    paintList();
    sorts.querySelector<HTMLElement>(`[data-pick-sort="${sort}"]`)?.focus();
    list.scrollTop = 0;
  });
  panel.addEventListener('change', (event) => {
    const box = event.target instanceof HTMLInputElement && event.target.matches('[data-reverse]') ? event.target : null;
    if (!box) return;
    act.onReverse?.(v.selected, box.checked);
    host.show(v.selected, true);
    panel.querySelector<HTMLInputElement>('[data-reverse]')?.focus({ preventScroll: true });
  });

  // The list opens at the chosen road, in the middle of what is seen.
  const chosen = rowOf(v.selected);
  if (chosen) list.scrollTop = Math.max(0, chosen.offsetTop - list.clientHeight / 2 + chosen.offsetHeight / 2);
  show(false);
  return { redraw: () => host.show(v.selected, false), stop: host.stop };
}
