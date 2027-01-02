import type { Move, PersonColors } from './people';
import type { Figure } from './personModel';

// Who stands at the roadside. The figures are personModel.ts, what they do personPose.ts, the drawing people.ts.

export type SpectatorKind = 'man' | 'woman' | 'elder' | 'child';

interface SpectatorLook {
  figure: Figure;
  colors: PersonColors;
  /** What they do: the first most of the time. */
  moves: readonly Move[];
}

const SKINS = [0xe8b18c, 0xc68656, 0xf0c39d, 0x9a5b37, 0xd99b73] as const;
const SNEAKERS = { shoes: 0xd9d6cc, socks: 0xd8d6cf } as const;

/** Few figures (a draw call each) in many colours. */
const MEN: Figure = { build: 'man', top: 'tee', legs: 'shorts', shoes: 'trainers', on: 'hair' };
const CAPPED: Figure = { ...MEN, on: 'cap', holds: 'flag' };
const FAN: Figure = { build: 'man', top: 'jersey', legs: 'trousers', shoes: 'trainers', on: 'cap', stripe: true };
const SHIRT: Figure = { build: 'man', top: 'shirt', legs: 'trousers', shoes: 'trainers', on: 'hair', face: 'beard' };
const WOMAN: Figure = { build: 'woman', top: 'tee', legs: 'shorts', shoes: 'trainers', on: 'long' };
const WOMAN_LONG: Figure = { build: 'woman', top: 'shirt', legs: 'trousers', shoes: 'trainers', on: 'long' };
const ELDER: Figure = { build: 'elder', top: 'shirt', legs: 'trousers', shoes: 'trainers', on: 'hat' };
const CHILD: Figure = { build: 'child', top: 'tee', legs: 'shorts', shoes: 'trainers', on: 'hair' };
const CHILD_CAP: Figure = { ...CHILD, on: 'cap' };

export const SPECTATOR_LOOKS: Record<SpectatorKind, readonly SpectatorLook[]> = {
  man: [
    { figure: MEN, colors: { top: 0xd34b45, legs: 0x2d3e59, hair: 0x2c211a, skin: SKINS[0], ...SNEAKERS }, moves: ['cheer', 'clap', 'fist'] },
    { figure: SHIRT, colors: { top: 0x3d73a8, accent: 0x3d73a8, legs: 0x35373a, hair: 0x574133, skin: SKINS[1], shoes: 0x554236 }, moves: ['clap', 'watch', 'point'] },
    { figure: CAPPED, colors: { top: 0xe2ae3d, legs: 0x26364d, hat: 0xdad8d0, extra: 0xe63c3c, accent: 0xf5f3ec, hair: 0x332019, skin: SKINS[2], ...SNEAKERS }, moves: ['flag'] },
    { figure: FAN, colors: { top: 0x4b895c, accent: 0xf7f3e7, legs: 0x464146, hat: 0x2f5f86, hair: 0x231914, skin: SKINS[3], shoes: 0x2b2d31 }, moves: ['fist', 'cheer', 'lean'] },
    { figure: MEN, colors: { top: 0xdcd9cd, legs: 0x566247, hair: 0x6a4b36, skin: SKINS[4], ...SNEAKERS }, moves: ['lean', 'clap', 'wave'] },
  ],
  woman: [
    { figure: WOMAN, colors: { top: 0xd95f78, legs: 0x27344c, hair: 0x31221b, skin: SKINS[2], ...SNEAKERS }, moves: ['wave', 'clap', 'cheer'] },
    { figure: WOMAN_LONG, colors: { top: 0xe1b14e, accent: 0xe1b14e, legs: 0x34465f, hair: 0xa46d3c, skin: SKINS[0], ...SNEAKERS }, moves: ['clap', 'watch', 'wave'] },
    { figure: { ...WOMAN, holds: 'phone' }, colors: { top: 0x3c999a, legs: 0x3c3541, hair: 0x25201e, skin: SKINS[3], ...SNEAKERS }, moves: ['photo'] },
    { figure: WOMAN, colors: { top: 0x9a68b0, legs: 0x29334b, hair: 0x6e3427, skin: SKINS[4], ...SNEAKERS }, moves: ['cheer', 'wave', 'clap'] },
    { figure: WOMAN_LONG, colors: { top: 0xd6d2c5, accent: 0xd6d2c5, legs: 0xab4548, hair: 0xc69a63, skin: SKINS[1], shoes: 0x3b3634 }, moves: ['watch', 'clap', 'point'] },
  ],
  elder: [
    { figure: ELDER, colors: { top: 0xcfc8b4, accent: 0xcfc8b4, legs: 0x343a42, hat: 0xb79e74, hair: 0xd8d4c9, skin: SKINS[0], shoes: 0x59483d }, moves: ['watch', 'clap'] },
    { figure: { ...ELDER, on: 'hair', face: 'tash' }, colors: { top: 0x7a866d, accent: 0x7a866d, legs: 0x4c443d, hair: 0xb8b7ae, skin: SKINS[1], shoes: 0x443a34 }, moves: ['clap', 'watch', 'wave'] },
    { figure: ELDER, colors: { top: 0x9b6a5d, accent: 0x9b6a5d, legs: 0x39404c, hat: 0xd8d0ba, hair: 0xcfcabd, skin: SKINS[2], shoes: 0xcdc8bb }, moves: ['watch', 'point', 'clap'] },
    { figure: { ...ELDER, on: 'hair', face: 'tash' }, colors: { top: 0x5d7f98, accent: 0x5d7f98, legs: 0x706557, hair: 0x9c978b, skin: SKINS[3], shoes: 0x463c35 }, moves: ['clap', 'wave'] },
  ],
  child: [
    { figure: CHILD, colors: { top: 0xeb6b42, legs: 0x2d597a, hair: 0x402619, skin: SKINS[2], ...SNEAKERS }, moves: ['jump', 'cheer', 'wave'] },
    { figure: CHILD_CAP, colors: { top: 0x4e92d1, legs: 0x3f4043, hat: 0xffe17d, hair: 0x241a16, skin: SKINS[1], ...SNEAKERS }, moves: ['wave', 'jump'] },
    { figure: CHILD, colors: { top: 0xf1cc46, legs: 0xb65045, hair: 0x8b5a34, skin: SKINS[0], shoes: 0x554334, socks: 0xd8d6cf }, moves: ['jump', 'clap'] },
    { figure: CHILD_CAP, colors: { top: 0xdf7ba5, legs: 0x344461, hat: 0x6f9f72, hair: 0x5b2d22, skin: SKINS[4], ...SNEAKERS }, moves: ['clap', 'wave', 'jump'] },
    { figure: CHILD, colors: { top: 0xdcdacf, legs: 0x2f7564, hair: 0xb77c45, skin: SKINS[3], ...SNEAKERS }, moves: ['cheer', 'jump'] },
  ],
};

/** One of them: what they look like and do. `n` picks among their movements. */
export function spectatorPerson(kind: SpectatorKind, look: number, n = 0): { figure: Figure; colors: PersonColors; move: Move } {
  const looks = SPECTATOR_LOOKS[kind];
  const { figure, colors, moves } = looks[look % looks.length];
  return { figure, colors, move: moves[n % moves.length] };
}

/** Two draws of the random numbers, always: where the crowd stands depends on it. */
export function pickSpectator(rng: () => number): { kind: SpectatorKind; look: number } {
  const roll = rng();
  const kind: SpectatorKind = roll < 0.34 ? 'man' : roll < 0.66 ? 'woman' : roll < 0.84 ? 'elder' : 'child';
  return { kind, look: Math.floor(rng() * SPECTATOR_LOOKS[kind].length) };
}
