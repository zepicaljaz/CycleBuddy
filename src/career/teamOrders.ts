import type { CareerState } from './types';

/** The team orders on the race brief (panel.ts) and on the site's Career page: name, what the teammates do. */
export const TEAM_ORDERS: Record<CareerState['tactic'], [string, string]> = {
  control: ['Control the race', 'They ride on the front at the bunch pace until the last 800 m.'],
  sprint: ['Lead out the sprint', 'They share the wind as the pace lifts from several kilometres out.'],
  climb: ['Pace the last climb', 'They set the tempo from the foot of the last climb.'],
};
