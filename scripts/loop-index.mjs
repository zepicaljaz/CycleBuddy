// Regenerates src/routes/real/loopIndex.json (name, landscape, length and climbing of each real
// loop, for the Free ride lists) from src/routes/real/loops/*.json. Run it after building
// or rebuilding a loop: `npm run loop-index`. Works on macOS, Linux and Windows.
import { spawnSync } from 'node:child_process';

const run = spawnSync('npx', ['vitest', 'run', 'src/routes/real/loops.test.ts'], {
  stdio: 'inherit',
  shell: process.platform === 'win32',
  env: { ...process.env, UPDATE_LOOP_INDEX: '1' },
});
process.exit(run.status ?? 1);
