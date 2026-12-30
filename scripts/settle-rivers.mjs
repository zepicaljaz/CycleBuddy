// Lowers the rivers of the real roads into the ground the game draws (src/world/settleRivers.ts), in their
// JSON files. Run it after water.mjs, a rebuild, or a change of `fixes.drops` or crags beside a river:
// `npm run settle-rivers` (every road) or `npm run settle-rivers -- <id> ...`. Works on macOS, Linux and Windows.
import { spawnSync } from 'node:child_process';

const ids = process.argv.slice(2).join(',') || 'all';
const run = spawnSync('npx', ['vitest', 'run', 'src/world/rivers.test.ts', '--disable-console-intercept'], {
  stdio: 'inherit',
  shell: process.platform === 'win32',
  env: { ...process.env, SETTLE_RIVERS: ids },
});
process.exit(run.status ?? 1);
