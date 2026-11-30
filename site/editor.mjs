import { spawnSync } from 'node:child_process';
import { python, pythonEnv } from './python.mjs';

const result = spawnSync(python, ['editor/manage.py', ...process.argv.slice(2)], {
  stdio: 'inherit',
  env: pythonEnv
});
if (result.error) console.error(result.error.message);
process.exitCode = result.status ?? 1;
