import fs from 'node:fs';
import path from 'node:path';

const workspace = process.argv[2];
if (!workspace) throw new Error('用法：npm run import -- <博文工作区>');
const groups = JSON.parse(fs.readFileSync('site/settings.json', 'utf8')).categories;
const datesPath = 'site/post-dates.json';
const dates = JSON.parse(fs.readFileSync(datesPath, 'utf8'));
const imports = { markdown: 0, pdf: 0, images: 0 };
for (const { folder: group } of groups) {
  const from = path.join(workspace, group);
  if (!fs.statSync(from).isDirectory()) throw new Error('找不到分类 ' + from);
  for (const item of fs.readdirSync(from, { recursive: true, withFileTypes: true })) {
    if (!item.isFile()) continue;
    const file = path.join(item.parentPath, item.name);
    const relative = path.relative(workspace, file);
    const extension = path.extname(file).toLowerCase();
    let target;
    if (extension === '.md') {
      target = path.join('site/content', relative);
      dates[relative.replaceAll('\\', '/')] = fs.statSync(file).mtime.toISOString();
      imports.markdown++;
    } else if (extension === '.pdf' || ['.png', '.jpg', '.jpeg', '.webp', '.gif'].includes(extension)) {
      target = path.join('media', relative);
      imports[extension === '.pdf' ? 'pdf' : 'images']++;
    }
    if (target) {
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.copyFileSync(file, target);
    }
  }
}
fs.writeFileSync(datesPath, JSON.stringify(dates, null, 2) + '\n');
console.log(imports);
