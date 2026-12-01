import fs from 'node:fs';
import path from 'node:path';
import MarkdownIt from 'markdown-it';
import { cjkFriendly } from '@mdit/plugin-cjk-friendly';
import { searchablePdf } from './pdf-search.mjs';
import { katex } from '@mdit/plugin-katex';
import hljs from 'highlight.js';
import { load } from 'cheerio';
import { renderPages } from './pages.mjs';

async function build() {
const github = 'https://github.com/Whiteink-StackAll/Whiteink-StackAll.github.io';
const settings = JSON.parse(fs.readFileSync('site/settings.json', 'utf8'));
const categories = settings.categories;
const uncategorized = { id: 'uncategorized', folder: '_uncategorized', label: '' };
const groups = [...categories, uncategorized];
const primaryGroups = categories.filter(group => !group.parent);
const merges = JSON.parse(fs.readFileSync('site/pdf-merges.json', 'utf8'));
const mergeInputsByOutput = new Map(merges.map(merge => [merge.output, merge.inputs]));
const groupsByFolder = new Map(groups.map(group => [group.folder, group]));
const sourceGroup = file => groupsByFolder.get(file.split('/')[0]);
const legacySuffix = ' - White_ink - 博客园';
const titleStem = value => value.replace(/ - White_ink - 博客园$/, '');
const postUrl = (group, stem) => '/posts/' + group.id + '/' + encode(titleStem(stem)) + '/';
const groupById = new Map(groups.map(group => [group.id, group]));
for (const group of groups) {
  if (!group.parent) continue;
  const parent = groupById.get(group.parent);
  if (!parent || parent.parent) throw new Error('无效的上级分类：' + group.parent);
}
const dates = JSON.parse(fs.readFileSync('site/post-dates.json', 'utf8'));
const origin = 'https://whiteink-stackall.github.io';
const esc = MarkdownIt().utils.escapeHtml;
const encode = value => value.split('/').map(encodeURIComponent).join('/');
const topic = group => '/topics/' + group.id + '/';
const groupLocation = group => topic(group);
const media = relative => '/media/' + encode(relative);
const disk = value => value.replaceAll('\\', '/');
const formatDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' });
const sortText = (a, b) => a.localeCompare(b, 'zh-Hans', { numeric: true });
const list = folder => fs.readdirSync(folder, { recursive: true, withFileTypes: true })
  .filter(item => item.isFile()).map(item => disk(path.join(item.parentPath, item.name))).sort(sortText);

const md = MarkdownIt({
  linkify: true,
  highlight(code, language) {
    if (language && hljs.getLanguage(language)) {
      return '<pre class="hljs"><code>' + hljs.highlight(code, { language }).value + '</code></pre>';
    }
    return '<pre class="hljs"><code>' + esc(code) + '</code></pre>';
  }
}).use(cjkFriendly).use(katex, { allowInlineWithSpace: true, strict: 'ignore', throwOnError: false });

md.core.ruler.after('inline', 'bitwise_and', state => {
  for (const token of state.tokens) {
    for (const math of token.children || [token]) {
      if (math.type === 'math_inline') {
        math.content = math.content.replace(/\bx\s*&\s*y\b/g, 'x \\mathbin{\\&} y');
      }
    }
  }
});

const subfolder = stem => stem.includes('/') ? path.posix.dirname(stem) : '';
const entries = [];
for (const group of groups) {
  const textDir = 'site/content/' + group.folder;
  const mediaDir = 'media/' + group.folder;
  const textFiles = !group.pdf && fs.existsSync(textDir)
    ? list(textDir).filter(file => /\.md$/i.test(file)) : [];
  const pdfFiles = fs.existsSync(mediaDir)
    ? list(mediaDir).filter(file => /\.pdf$/i.test(file)) : [];
  const pdfByStem = new Map(pdfFiles.map(file => [file.slice(mediaDir.length + 1, -4), file]));
  for (const file of textFiles) {
    const relative = file.slice(textDir.length + 1);
    const stem = relative.slice(0, -3);
    const pdfFile = pdfByStem.get(stem);
    pdfByStem.delete(stem);
    let markdown = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
    const heading = /^#\s+(.+?)\s*\r?\n/.exec(markdown);
    if (heading) markdown = markdown.slice(heading[0].length);
    entries.push({
      group, relative: group.folder + '/' + relative, markdown, is_pdf: false,
      subgroup: subfolder(stem),
      title: heading ? heading[1].trim() : path.posix.basename(stem),
      modified: dates[group.folder + '/' + relative] || '',
      url: postUrl(group, stem), pdf: pdfFile ? media(pdfFile.slice(6)) : '',
      pdfFile: pdfFile && mergeInputsByOutput.has(pdfFile.slice(6)) ? pdfFile : '',
    });
  }
  for (const [stem, pdfFile] of pdfByStem) {
    const relative = pdfFile.slice(6);
    entries.push({
      group, relative, pdfFile, is_pdf: true, subgroup: subfolder(stem),
      title: titleStem(path.posix.basename(stem)), url: postUrl(group, stem), pdf: media(relative),
    });
  }
}
const byRelative = new Map(entries.filter(entry => entry.relative).map(entry => [entry.relative, entry]));
const unresolved = [];
for (const entry of entries) {
  const $ = load(entry.markdown !== undefined ? md.render(entry.markdown) : (entry.html || ''), null, false);
  $('a[href], img[src]').each((_, element) => {
    const node = $(element);
    const isImage = element.name === 'img';
    const key = isImage ? 'src' : 'href';
    const value = node.attr(key);
    if (isImage) node.attr({ loading: 'lazy', decoding: 'async' });
    if (!entry.relative || !value || /^(?:[a-z]+:|\/|#)/i.test(value)) return;
    const [source, suffix = ''] = value.split(/(?=[?#])/u, 2);
    const relative = path.posix.normalize(path.posix.join(path.posix.dirname(entry.relative), decodeURIComponent(source)));
    const match = byRelative.get(relative);
    if (match && !isImage && relative.endsWith('.md')) node.attr(key, match.url + suffix);
    else if (fs.existsSync('media/' + relative)) node.attr(key, media(relative) + suffix);
    else unresolved.push(entry.relative + ' -> ' + value);
  });
  const used = new Set();
  entry.headings = [];
  $('h1,h2,h3,h4,h5,h6').each((index, element) => {
    const node = $(element);
    const text = node.text().trim();
    const level = Number(element.name[1]);
    const base = node.attr('id') || 'section-' + text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '');
    let id = base === 'section-' ? 'section-' + (index + 1) : base;
    for (let sequence = 2; used.has(id); sequence++) id = base + '-' + sequence;
    used.add(id);
    node.attr('id', id);
    if (level < 4) entry.headings.push({ text, id, level });
  });
  entry.html = $.html();
  const description = $('p').toArray()
    .filter(p => !$(p).find('.katex, .katex-error').length)
    .map(p => $(p).text().replace(/\s+/g, ' ').trim())
    .find(text => text.length > 6 && !/^https?:\/\/\S+$/.test(text));
  entry.summary = description ? description.slice(0, 100) + (description.length > 100 ? '…' : '') : '';
}
for (const entry of entries) {
  const $ = load(entry.html, null, false);
  $('.katex, .katex-error').remove();
  entry.body = $.root().text();
  if (entry.pdfFile) {
    try {
      entry.body += ' ' + await searchablePdf(entry.pdfFile);
    } catch {
      console.warn('PDF 正文无法提取：' + entry.relative);
    }
  }
  entry.body = entry.body.replace(/\s+/g, ' ').trim();
}
if (unresolved.length) throw new Error('无法解析文章中的本地资源：\n' + unresolved.join('\n'));
const unique = new Set(entries.map(entry => entry.url));
if (unique.size !== entries.length) throw new Error('文章路径冲突');

const track = settings.music.track;
if (!/^\d+$/.test(track.id)) throw new Error('网易云歌曲 ID 应为数字');
function imagePath(source) {
  if (!source.startsWith('/ink/') || !fs.statSync('.' + source, { throwIfNoEntry: false })?.isFile()) {
    throw new Error('找不到图片：' + source);
  }
  return '/' + encode(source.slice(1));
}
const shared = {
  github, origin,
  navigation: [
    { id: 'home', path: '/', label: '首页' },
    { id: 'categories', path: '/archives/', label: '分类' },
    { id: 'friends', path: '/friends/', label: '友链' },
  ],
  track: {
    ...track, cover: imagePath(track.cover),
    link: 'https://music.163.com/song?id=' + track.id,
    audio: 'https://music.163.com/song/media/outer/url?id=' + track.id + '.mp3'
  },
};
const siteCopy = settings.copy || {};
const pages = [];
function page(url, template, title, options = {}) {
  const active = options.active || '';
  pages.push({ path: decodeURIComponent(url), template: template + '.html', context: {
    ...shared, title, active,
    page_title: title === 'White Ink' ? title : title + ' · White Ink',
    description: options.description || siteCopy.description || 'White Ink 的算法竞赛、计算机学习与技术笔记。',
    is_about: active === 'about',
    ...options
  } });
}

for (const entry of entries) {
  entry.display_date = entry.is_pdf ? 'PDF' : entry.modified ? formatDate.format(new Date(entry.modified)) : '文章';
  for (const heading of entry.headings) heading.anchor = encodeURIComponent(heading.id);
}
const section = (id, title, items, subheading = false) => ({ id, title, items, subheading });
for (const entry of entries) {
  const placement = settings.postPlacement?.[entry.relative];
  entry.category = placement ? groupById.get(placement.category) : entry.group;
  entry.section = placement ? placement.section : entry.subgroup;
  if (!entry.category) throw new Error('文章分类不存在：' + entry.relative);
  const sources = mergeInputsByOutput.get(entry.pdfFile?.slice(6)) || [];
  entry.categories = [...new Set([entry.category, ...sources.map(sourceGroup)])];
}
const inCategory = (entry, group) => entry.categories.includes(group);
const folderUrl = (group, segments) => topic(group) + encode(segments.join('/')) + '/';
const folderMetadata = (group, segments) => group.folderSections?.[segments.join('/')];
const folderLabel = (group, segments) => folderMetadata(group, segments)?.label ?? segments.at(-1);
const foldersFor = (entry, group) => group.sectionsFromFolders && entry.category === group && entry.section
  ? entry.section.split('/') : [];
const childrenOf = group => groups.filter(child => child.parent === group.id);
const cards = primaryGroups.filter(group => group.folder).map(group => ({
  ...group, url: topic(group),
  count: entries.filter(entry => entry.categories.some(item => item === group || item.parent === group.id)).length,
}));
const newest = (a, b) => (Date.parse(b.modified) || 0) - (Date.parse(a.modified) || 0) || sortText(a.title, b.title);
const notes = entries.filter(entry => !entry.is_pdf).sort(newest);
const pdfs = entries.filter(entry => entry.is_pdf).sort((a, b) => sortText(a.title, b.title));
const ordered = [...notes, ...pdfs];
const pinnedPaths = new Set(settings.pinnedPosts || []);
const pins = items => items.filter(entry => pinnedPaths.has(entry.relative));
const ordinary = items => items.filter(entry => !pinnedPaths.has(entry.relative));
const pinnedSection = items => pins(items).length ? [section('pinned', '置顶博文', pins(items))] : [];
const latest = ordinary(notes).slice(0, 5);
const hero = settings.hero;
if (!hero.images.length || !Number.isSafeInteger(hero.intervalMs) || hero.intervalMs < 3000) {
  throw new Error('首页轮播至少需要一张图，切换间隔至少为 3000 毫秒');
}
const slides = hero.images.map(({src, position = '50% 50%'}) => {
  if (!/^\d{1,3}% \d{1,3}%$/.test(position)) throw new Error('封面裁切位置应为两个百分比');
  return { url: imagePath(src), position };
});
const motes = Array.from({ length: 12 }, (_, i) => ({
  x: 38 + i * 5, y: 12 + (i * 17) % 79, delay: (-i * 1.7).toFixed(1), duration: 9 + i % 6,
}));
page('/', 'home', 'White Ink', {
  active: 'home', cards, description: siteCopy.homeDescription || 'White_ink 的博客。',
  hero: {
    title: siteCopy.heroTitle || 'White Ink', kicker: siteCopy.heroKicker || '白墨阁',
    tagline: siteCopy.heroTagline || '远方盛大。', interval: hero.intervalMs, slides, motes,
  },
  sections: [...pinnedSection(ordered), section('latest', '最新笔记', latest)],
});

page('/archives/', 'archive', '文章分类', {
  active: 'categories', cards, total: entries.length,
  sections: [section('articles', '', ordered)],
});

page('/search/', 'redirect', '白墨阁', { target: '/', link_label: '前往白墨阁首页搜索', keep_query: true });

const about = load(md.render(fs.readFileSync('site/about.md', 'utf8')), null, false);
const identity = about('h1').first();
const tagline = identity.next('p');
const name = identity.text().trim();
const taglineHtml = tagline.html() || '';
identity.remove();
tagline.remove();
about('h3').filter((_, heading) => about(heading).text() === '平台账号').next('ul').addClass('about-platforms');
page('/about/', 'about', '关于我', {
  active: 'about', math: true, name, tagline: taglineHtml,
  total: entries.length, category_count: primaryGroups.length,
  contact: [
    { label: 'GitHub', url: settings.profile?.github || about('a[href^="https://github.com/"]').first().attr('href') },
    { label: 'BiliBili', url: settings.profile?.bilibili || 'https://space.bilibili.com/95964272' },
  ].filter(link => link.url),
  about_body: about.html(), description: about('blockquote').first().text().trim(),
});

const friends = settings.friendLinks.map(link => {
  const url = new URL(link.url);
  if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new Error('友链必须是 HTTP 或 HTTPS 地址');
  return { ...link, url: url.href, host: url.hostname, initial: link.name.slice(0, 1).toUpperCase(),
    avatar: link.avatar ? imagePath(link.avatar) : '' };
});
page('/friends/', 'friends', '友链', { active: 'friends', friends });

function renderTopic(group, items, segments = []) {
  const folder = segments.at(-1);
  const title = folder ? folderLabel(group, segments) : group.label;
  const folders = new Map();
  for (const entry of items) {
    const child = foldersFor(entry, group)[segments.length];
    if (!child) continue;
    if (!folders.has(child)) folders.set(child, []);
    folders.get(child).push(entry);
  }

  const folderCards = folder ? [] : childrenOf(group).map(child => ({
    label: child.label, count: items.filter(entry => inCategory(entry, child)).length, url: topic(child),
  }));
  const rank = name => folderMetadata(group, [...segments, name])?.index ?? 0;
  for (const name of [...folders.keys()].sort((a, b) => rank(b) - rank(a) || sortText(a, b))) {
    const childItems = folders.get(name);
    const childPath = [...segments, name];
    folderCards.push({
      label: folderLabel(group, childPath), count: childItems.length, url: folderUrl(group, childPath),
      anchor: segments.length === 0 ? 'pdf-archive-' + name : '',
    });
    renderTopic(group, childItems, childPath);
  }

  const list = ordinary(items);
  if (group.id === 'algorithms' && !folder) {
    const firstPdf = list.findIndex(entry => entry.is_pdf);
    if (firstPdf >= 0) list[firstPdf] = { ...list[firstPdf], anchor: 'cnblogs' };
  }
  const crumbs = folder ? [{ label: group.label, url: topic(group) }] : [];
  for (const [index] of segments.slice(0, -1).entries()) {
    const parentPath = segments.slice(0, index + 1);
    crumbs.push({ label: folderLabel(group, parentPath), url: folderUrl(group, parentPath) });
  }
  page(folder ? folderUrl(group, segments) : topic(group), 'topic', title, {
    active: 'categories', topic_description: folder ? folderMetadata(group, segments)?.description ?? '' : group.description,
    folder_crumbs: crumbs, folders: folderCards,
    sections: [...pinnedSection(items), section('articles', '全部文章', list)],
  });
}

for (const group of categories) {
  const children = childrenOf(group);
  const items = ordered.filter(entry => inCategory(entry, group) || children.some(child => inCategory(entry, child)));
  renderTopic(group, items);
}
const algorithms = groupById.get('algorithms');
page('/topics/cnblogs/', 'redirect', 'PDF 博文', { target: topic(algorithms) + '#cnblogs', link_label: '查看算法竞赛 PDF' });
const urls = new Set(entries.map(entry => entry.url));
function redirectPost(url, entry) {
  if (urls.has(url)) return;
  urls.add(url);
  page(url, 'redirect', entry.title, { target: entry.url, link_label: '阅读' + entry.title });
}
for (const entry of pdfs) {
  if (entry.group === algorithms && !entry.relative.slice(algorithms.folder.length + 1).includes('/') &&
      entry.relative.endsWith(legacySuffix + '.pdf')) {
    redirectPost(entry.url.replace('/posts/algorithms/', '/posts/cnblogs/'), entry);
  }
}
const entriesByPdf = new Map(entries.filter(entry => entry.pdf).map(entry => [decodeURIComponent(entry.pdf).slice(7), entry]));
for (const merge of merges) {
  const target = entriesByPdf.get(merge.output);
  if (!target) throw new Error('找不到合并 PDF，请先导入原稿：' + merge.output);
  for (const file of merge.inputs) {
    const slash = file.indexOf('/');
    const group = sourceGroup(file);
    const stem = file.slice(slash + 1, -4);
    redirectPost(postUrl(group, stem), target);
    if (group === algorithms && !stem.includes('/')) {
      redirectPost(postUrl({ id: 'cnblogs' }, stem), target);
    }
  }
}

const entriesByUrl = new Map(entries.map(entry => [entry.url, entry]));
for (const [oldPath, newPath] of Object.entries(settings.postRedirects || {})) {
  const entry = entriesByUrl.get(encode(newPath));
  if (!entry) throw new Error('文章跳转的目标不存在：' + newPath);
  redirectPost(encode(oldPath), entry);
}

for (const entry of entries) {
  const category = entry.category;
  const parent = groupById.get(category.parent);
  const crumbs = [];
  if (parent) crumbs.push({ url: topic(parent), label: parent.label });
  if (category.label) crumbs.push({ url: groupLocation(category), label: category.label });
  const folders = foldersFor(entry, category);
  for (const [index] of folders.entries()) {
    const path = folders.slice(0, index + 1);
    crumbs.push({ url: folderUrl(category, path), label: folderLabel(category, path) });
  }
  if (entry.section?.split('/')[0] === '套题练习' && !folders.length) crumbs.push({ label: '套题练习' });
  page(entry.url, 'article', entry.title, {
    post: entry, crumbs, math: !entry.is_pdf, description: entry.summary,
    article_display_url: origin + decodeURIComponent(entry.url),
  });
}
page('/404.html', 'error', '页面未找到');
renderPages(pages);

fs.writeFileSync('ink/search-index.json', JSON.stringify(entries.map(entry => ({
  title: entry.title, url: entry.url, source: entry.relative, category: [...new Set(entry.categories.flatMap(group =>
    [groupById.get(group.parent)?.label, group.label]).filter(Boolean))].join(' · '), summary: entry.summary,
  headings: [
    entry.category.sectionsFromFolders && entry.section ? entry.section.split('/').map(
      (_, index, segments) => folderLabel(entry.category, segments.slice(0, index + 1)),
    ).join('/') : entry.section,
    ...entry.headings.map(heading => heading.text),
  ].filter(Boolean).join(' '),
  body: entry.body
}))) + '\n');
fs.mkdirSync('ink/vendor', { recursive: true });
fs.copyFileSync('node_modules/fuse.js/dist/fuse.mjs', 'ink/vendor/fuse.mjs');
fs.copyFileSync('node_modules/fuse.js/LICENSE', 'ink/vendor/Fuse-LICENSE');
fs.copyFileSync('node_modules/katex/dist/katex.min.css', 'ink/katex.min.css');
const fonts = fs.readFileSync('ink/katex.min.css', 'utf8').replace(/,url\(fonts\/[^)]+\.(?:woff|ttf)\) format\("[^"]+"\)/g, '');
fs.writeFileSync('ink/katex.min.css', fonts);
fs.mkdirSync('ink/fonts', { recursive: true });
for (const font of fs.readdirSync('node_modules/katex/dist/fonts').filter(name => name.endsWith('.woff2'))) {
  fs.copyFileSync('node_modules/katex/dist/fonts/' + font, 'ink/fonts/' + font);
}
fs.copyFileSync('node_modules/katex/LICENSE', 'ink/KaTeX-LICENSE');
console.log('Built ' + entries.length + ' entries');
}
await build();
