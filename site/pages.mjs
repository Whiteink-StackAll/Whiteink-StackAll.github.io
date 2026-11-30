import { spawnSync } from 'node:child_process';
import { python, pythonEnv } from './python.mjs';

export function renderPages(pages) {
  const result = spawnSync(python, ['site/render.py'], {
    input: JSON.stringify(pages),
    encoding: 'utf8',
    env: pythonEnv
  });
  if (result.status !== 0) {
    throw new Error('Django 页面构建失败。请先按 README 安装 Python 依赖。\n' +
      (result.stderr || result.error?.message || ''));
  }
}
