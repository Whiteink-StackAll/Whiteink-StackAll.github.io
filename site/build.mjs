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
const groups = settings.categories;
const primaryGroups = groups.filter(group => !group.parent);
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
const groupLocation = group => group.parent ? topic(groupById.get(group.parent)) + '#' + group.id : topic(group);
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

const entries = [];
for (const group of groups.filter(group => group.folder)) {
  const source = (group.pdf ? 'media/' : 'site/content/') + group.folder;
  if (!fs.existsSync(source)) continue;
  for (const file of list(source).filter(file => file.endsWith(group.pdf ? '.pdf' : '.md'))) {
    const relative = file.slice(source.length + 1);
    const stem = relative.slice(0, -path.extname(file).length);
    const attachment = group.folder + '/' + stem + '.pdf';
    const entry = {
      group, relative: group.folder + '/' + relative,
      subgroup: path.posix.dirname(stem) === '.' ? '' : path.posix.dirname(stem),
      title: path.posix.basename(stem).replace(/ - White_ink - 博客园$/, ''),
      url: '/posts/' + group.id + '/' + encode(stem.replace(/ - White_ink - 博客园$/, '')) + '/',
      pdf: fs.existsSync('media/' + attachment) ? media(attachment) : '',
    };
    if (group.pdf) {
      entry.pdfFile = file;
    } else {
      entry.modified = dates[entry.relative] || '';
      entry.markdown = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
      const titleHeading = /^#\s+(.+?)\s*\r?\n/.exec(entry.markdown);
      if (titleHeading) {
        entry.title = titleHeading[1].trim();
        entry.markdown = entry.markdown.slice(titleHeading[0].length);
      }
    }
    entries.push(entry);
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
  if (entry.pdfFile) {
    try {
      entry.body = await searchablePdf(entry.pdfFile);
    } catch {
      console.warn('PDF 正文无法提取：' + entry.relative);
      entry.body = '';
    }
  } else {
    const $ = load(entry.html, null, false);
    $('.katex, .katex-error').remove();
    entry.body = $.root().text();
  }
  entry.body = entry.body.replace(/\s+/g, ' ').trim();
}
if (unresolved.length) throw new Error('无法解析文章中的本地资源：\n' + unresolved.join('\n'));
const unique = new Set(entries.map(entry => entry.url));
if (unique.size !== entries.length) throw new Error('文章路径冲突');

const playlist = new URL('https://music.163.com/playlist');
const player = new URL('https://music.163.com/outchain/player');
const track = settings.music.track;
if (!/^\d+$/.test(settings.music.playlistId) || !/^\d+$/.test(track.id)) {
  throw new Error('网易云歌曲与歌单 ID 应为数字');
}
function imagePath(source) {
  if (!source.startsWith('/ink/') || !fs.statSync('.' + source, { throwIfNoEntry: false })?.isFile()) {
    throw new Error('找不到图片：' + source);
  }
  return '/' + encode(source.slice(1));
}
playlist.searchParams.set('id', settings.music.playlistId);
player.search = new URLSearchParams({ type: '0', id: settings.music.playlistId, auto: '0', height: '240' });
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
  playlist_link: playlist.href,
  playlist_embed: player.href,
};
const siteCopy = settings.copy || {};
const pages = [];
function page(url, template, title, options = {}) {
  const active = options.active || '';
  pages.push({ path: decodeURIComponent(url), template: template + '.html', context: {
    ...shared, title, active,
    page_title: title === 'White Ink' ? title : title + ' · White Ink',
    description: options.description || siteCopy.description || 'White Ink 的算法竞赛、计算机学习与技术笔记。',
    music_label: active === 'home' ? '听歌🎧' : '网易云音乐',
    is_about: active === 'about',
    ...options
  } });
}

for (const entry of entries) {
  entry.is_pdf = Boolean(entry.group.pdf);
  entry.display_date = entry.is_pdf ? 'PDF' : entry.modified ? formatDate.format(new Date(entry.modified)) : '文章';
  for (const heading of entry.headings) heading.anchor = encodeURIComponent(heading.id);
}
const section = (id, title, items, subheading = false) => ({ id, title, items, subheading });
const entriesIn = group => entries.filter(entry => entry.group === group);
const childrenOf = group => groups.filter(child => child.parent === group.id);
const childSections = (group, subheading = false) => childrenOf(group).map(child =>
  section(child.id, child.label, entriesIn(child), subheading)
);
const cards = primaryGroups.filter(group => group.folder).map(group => ({
  ...group, url: topic(group),
  count: entriesIn(group).length + entries.filter(entry => entry.group.parent === group.id).length,
}));
const latest = entries.filter(entry => !entry.is_pdf)
  .sort((a, b) => (Date.parse(b.modified) || 0) - (Date.parse(a.modified) || 0) || sortText(a.title, b.title))
  .slice(0, 5);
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
  sections: [section('latest', '最新笔记', latest)],
});

page('/archives/', 'archive', '文章分类', {
  active: 'categories', cards, total: entries.length,
  sections: primaryGroups.flatMap(group => [
    section(group.id, group.label, entriesIn(group)), ...childSections(group, true),
  ]),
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
  return { ...link, url: url.href };
});
page('/friends/', 'friends', '友链', { active: 'friends', friends });

for (const group of groups) {
  if (group.parent) {
    page(topic(group), 'redirect', group.label, { target: groupLocation(group), link_label: '打开' + group.label });
    continue;
  }
  const headings = new Map();
  for (const entry of entriesIn(group)) {
    const label = entry.subgroup?.split('/')[0] === '套题练习' ? '套题练习' : group.label;
    if (!headings.has(label)) headings.set(label, []);
    headings.get(label).push(entry);
  }
  page(topic(group), 'topic', group.label, {
    active: 'categories', topic_description: group.description,
    sections: [...Array.from(headings, ([title, items], i) => section('list-' + i, title, items)), ...childSections(group)],
  });
}

for (const entry of entries) {
  const parent = groupById.get(entry.group.parent);
  const crumbs = [];
  if (parent) crumbs.push({ url: topic(parent), label: parent.label });
  crumbs.push({ url: groupLocation(entry.group), label: entry.group.label });
  if (entry.subgroup?.split('/')[0] === '套题练习') crumbs.push({ label: '套题练习' });
  page(entry.url, 'article', entry.title, { post: entry, crumbs, math: !entry.is_pdf, description: entry.summary });
}
page('/404.html', 'error', '页面未找到');
renderPages(pages);

fs.writeFileSync('ink/search-index.json', JSON.stringify(entries.map(entry => ({
  title: entry.title, url: entry.url, category: [groupById.get(entry.group.parent)?.label, entry.group.label].filter(Boolean).join(' · '), summary: entry.summary,
  headings: [entry.subgroup, ...entry.headings.map(heading => heading.text)].filter(Boolean).join(' '),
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
