// Regenerates src/routes/real/routeIndex.json (name, country, length and climbing of each real
// route, for the Free ride lists) from src/routes/real/routes/*.json. Run it after building
// or rebuilding a route: `npm run route-index`. Works on macOS, Linux and Windows.
import { spawnSync } from 'node:child_process';

const run = spawnSync('npx', ['vitest', 'run', 'src/routes/real/routes.test.ts'], {
  stdio: 'inherit',
  shell: process.platform === 'win32',
  env: { ...process.env, UPDATE_ROUTE_INDEX: '1' },
});
process.exit(run.status ?? 1);
