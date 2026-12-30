import type { RouteDef } from './types';

/**
 * Catches a broken route definition before the builder turns it into NaN
 * elevations or a road that silently wraps. Section indices are stored in a
 * Uint8Array, so a route can hold at most 255 sections.
 */
export function routeDefProblems(def: RouteDef): string[] {
  const out: string[] = [];
  if (!def.sections.length) out.push('no sections');
  if (def.sections.length > 255) out.push(`${def.sections.length} sections, the limit is 255`);
  def.sections.forEach((s, i) => {
    if (!(s.length > 0) || !Number.isFinite(s.length)) out.push(`section ${i}: length ${s.length}`);
    if (!s.grades.length) out.push(`section ${i}: no grades`);
    else if (s.grades.some((g) => !Number.isFinite(g) || Math.abs(g) > 30)) out.push(`section ${i}: a grade is not a number or steeper than 30%`);
  });
  for (const c of def.climbs ?? []) {
    if (c.fromSection < 0 || c.toSection >= def.sections.length || c.fromSection > c.toSection) {
      out.push(`climb ${c.id}: sections ${c.fromSection}–${c.toSection} are outside the route`);
    } else if (c.startFrac !== undefined && !(c.startFrac >= 0 && c.startFrac < 1)) {
      out.push(`climb ${c.id}: starts ${c.startFrac} of the way through section ${c.fromSection}, which is outside it`);
    } else if (c.endFrac !== undefined && !(c.endFrac > (c.fromSection === c.toSection ? c.startFrac ?? 0 : 0) && c.endFrac <= 1)) {
      out.push(`climb ${c.id}: ends ${c.endFrac} of the way through section ${c.toSection}, outside it or before its start`);
    } else if (c.at && !(c.at[0] >= 0 && c.at[1] > c.at[0] && c.at[1] <= def.sections.reduce((a, s) => a + s.length, 0) + 1)) {
      out.push(`climb ${c.id}: set from ${c.at[0]} to ${c.at[1]} m, outside the route or backwards`);
    }
  }
  for (const r of def.reverseSides ?? []) {
    if (!(r.to >= 0 && r.from > r.to && r.from <= def.sections.reduce((a, s) => a + s.length, 0) + 1)) out.push(`reverse climb ${r.id}: from ${r.from} m back to ${r.to} m, outside the route or not backwards`);
  }
  return out;
}
