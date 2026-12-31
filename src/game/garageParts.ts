import type { GarageShot } from '../world/world';

/**
 * The parts of the Bike and kit page, in the order of its list. `shot`: where the camera stands
 * while that part is open. The page has one link, whichever part is open (`playPath.ts`).
 */
export type GaragePart = 'jersey' | 'helmet' | 'glasses' | 'shoes' | 'skin' | 'frame' | 'wheels';

export const GARAGE_PARTS: Record<GaragePart, { title: string; group: 'Rider' | 'Bike'; shot: GarageShot }> = {
  jersey: { title: 'Jersey', group: 'Rider', shot: { angle: 56, eye: 1.4, y: 0.84, w: 1.75, h: 1.75 } },
  helmet: { title: 'Helmet', group: 'Rider', shot: { angle: 48, eye: 1.7, y: 1.42, w: 0.75, h: 0.75, ahead: 0.2 } },
  glasses: { title: 'Glasses', group: 'Rider', shot: { angle: 42, eye: 1.5, y: 1.47, w: 0.46, h: 0.42, ahead: 0.32 } },
  shoes: { title: 'Shoes', group: 'Rider', shot: { angle: 84, eye: 0.6, y: 0.36, w: 0.95, h: 0.8 } },
  skin: { title: 'Skin tone', group: 'Rider', shot: { angle: 40, eye: 1.5, y: 1.15, w: 0.95, h: 1.05, ahead: 0.15 } },
  frame: { title: 'Frame', group: 'Bike', shot: { angle: 90, eye: 0.85, y: 0.62, w: 1.85, h: 1.35 } },
  wheels: { title: 'Wheels', group: 'Bike', shot: { angle: 74, eye: 0.75, y: 0.72, w: 1.85, h: 1.6 } },
};

export const GARAGE_PART_IDS = Object.keys(GARAGE_PARTS) as GaragePart[];
/** What the page opens on. */
export const FIRST_PART: GaragePart = 'jersey';
