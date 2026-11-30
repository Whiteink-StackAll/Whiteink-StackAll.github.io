import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { python, pythonEnv } from './python.mjs';

const workspace = path.resolve(process.argv[2] || '');
if (!process.argv[2] || !fs.statSync(workspace, { throwIfNoEntry: false })?.isDirectory()) {
  throw new Error('用法：npm run import -- <博文工作区>');
}
const groups = JSON.parse(fs.readFileSync('site/settings.json', 'utf8')).categories;
const merges = JSON.parse(fs.readFileSync('site/pdf-merges.json', 'utf8'));
const excluded = new Set(merges.flatMap(merge => merge.inputs));
const datesPath = 'site/post-dates.json';
const dates = JSON.parse(fs.readFileSync(datesPath, 'utf8'));
const imports = { markdown: 0, pdf: 0, images: 0 };

function copy(source, target) {
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.copyFileSync(source, target);
}

function importFile(parts, folder = '') {
  const src = path.join(workspace, folder, ...parts);
  const extension = path.extname(src).toLowerCase();
  if (folder === '' && parts[0] === '关于我.md') {
    copy(src, 'site/about.md');
    return;
  }
  const relative = [folder, ...parts].filter(Boolean).join('/');
  if (excluded.has(relative)) return;
  const destination = [folder || '_uncategorized', ...parts].join('/');
  if (extension === '.md') {
    if (folder !== '' && groups.find(group => group.folder === folder)?.pdf) {
      throw new Error('仅 PDF 的分类中有 Markdown 原稿：' + relative);
    }
    dates[destination] = fs.statSync(src).mtime.toISOString();
    copy(src, path.join('site/content', destination));
    imports.markdown++;
  } else if (extension === '.pdf' || ['.png', '.jpg', '.jpeg', '.webp', '.gif'].includes(extension)) {
    copy(src, path.join('media', destination));
    imports[extension === '.pdf' ? 'pdf' : 'images']++;
  }
}

function importFolder(folder, parts = []) {
  for (const entry of fs.readdirSync(path.join(workspace, folder, ...parts), { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue;
    const nested = [...parts, entry.name];
    if (entry.isFile()) importFile(nested, folder);
    else if (entry.isDirectory() && folder) importFolder(folder, nested);
  }
}

const folders = new Set(groups.map(group => group.folder));
const unknown = fs.readdirSync(workspace, { withFileTypes: true })
  .filter(entry => entry.isDirectory() && !entry.name.startsWith('.') && !folders.has(entry.name));
if (unknown.length) throw new Error('请先在站点配置中登记原稿分类：' + unknown.map(entry => entry.name).join('、'));

const result = spawnSync(python, ['site/merge_pdfs.py', workspace], { stdio: 'inherit', env: pythonEnv });
if (result.status !== 0) throw new Error('PDF 合并失败。请检查原稿与 Python 依赖。', { cause: result.error });

importFolder('');
for (const folder of folders) {
  if (fs.statSync(path.join(workspace, folder), { throwIfNoEntry: false })?.isDirectory()) importFolder(folder);
}
for (const relative of Object.keys(dates)) {
  if (!fs.existsSync(path.join('site/content', relative))) delete dates[relative];
}
fs.writeFileSync(datesPath, JSON.stringify(dates, null, 2) + '\n');
console.log({ ...imports, merged: merges.length });
