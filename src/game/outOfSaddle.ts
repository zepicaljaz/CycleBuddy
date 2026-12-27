/**
 * Who rides out of the saddle in a ride, and how far up they are. The look is in `world/riderStand.ts`.
 *
 * - The player: 3 second power, the number on the HUD, at 110 % of FTP or more. In every mode.
 * - AI riders in a road race (Career, Pro race): while they attack (`outOfSaddle` in `ai/road.ts`), so the
 *   player sees who went, and in the sprint for the win. Once somebody has won, nobody else gets up to sprint:
 *   the whole bunch would, one after the other, in the last metres.
 */
import { outOfSaddle, type RoadActor, type RoadPlan } from '../ai/road';
import { surgesIn } from '../ai/raceBrain';

/** The player stands from this share of FTP. */
const STAND_FROM = 1.1;
/** Seconds under it before the player sits again, so power hovering round the line does not bob them up and down. */
const SIT_AFTER_S = 3;
/** Under this share of FTP the effort is over: no waiting. */
const SIT_BELOW = 0.9;
/** Seconds from the saddle to standing, and back. The same as in the preview. */
export const RISE_S = 0.6;

export class OutOfSaddle {
  /** 0 seated to 1 standing, per rider in the order of `sim.racers`. */
  private readonly up: Float32Array;
  private playerUp = false;
  private won = false;
  private under = 0;
  private pending = 0;

  constructor(riders: number) {
    this.up = new Float32Array(riders);
  }

  /** The player's power for the last `dt` seconds. */
  effort(dt: number, watts: number, ftp: number): void {
    // Whole watts, as the HUD shows them: 275 W at an FTP of 250 is 110 %.
    const w = Math.round(watts);
    if (ftp > 0 && w >= Math.round(ftp * STAND_FROM)) {
      this.playerUp = true;
      this.under = 0;
    } else if (this.playerUp) {
      this.under += dt;
      if (this.under >= SIT_AFTER_S || w < ftp * SIT_BELOW) this.playerUp = false;
    }
  }

  /** Notes a physics step. Perf: only the drawn frame shows it, so `settle` moves the riders once for all of them. */
  defer(dt: number): void {
    this.pending += dt;
  }

  /** Moves every rider toward standing or the saddle for the time noted. `plan` is the road race, if it is one. */
  settle(racers: readonly RoadActor[], plan: RoadPlan | undefined): void {
    if (this.pending <= 0) return;
    const move = this.pending / RISE_S;
    this.pending = 0;
    const surges = plan ? surgesIn(racers) : undefined;
    if (plan && !this.won) for (const r of racers) if (r.finishTime != null) this.won = true;
    for (let i = 0; i < this.up.length; i++) {
      const r = racers[i];
      const stand = r.isPlayer
        ? this.playerUp
        : plan !== undefined && outOfSaddle(r, plan, surges) && (r.mode !== 'sprint' || !this.won || this.up[i] > 0);
      this.up[i] = stand ? Math.min(1, this.up[i] + move) : Math.max(0, this.up[i] - move);
    }
  }

  of(index: number): number {
    return this.up[index];
  }
}
