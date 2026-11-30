import fs from 'node:fs';
import path from 'node:path';
import MarkdownIt from 'markdown-it';
import { cjkFriendly } from '@mdit/plugin-cjk-friendly';
import { searchablePdf } from './pdf-search.mjs';
import { katex } from '@mdit/plugin-katex';
import hljs from 'highlight.js';
import { load } from 'cheerio';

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

const search = `<div class="site-search">
<form class="search" action="/archives/" role="search"><input type="search" name="q" maxlength="100" aria-label="搜索文章" aria-controls="search-panel" autocomplete="off" placeholder="搜索文章"><button type="submit" aria-label="打开搜索结果" aria-controls="search-panel" aria-expanded="false">⌕</button></form>
<div id="search-panel" class="search-panel" aria-label="搜索结果" role="region" hidden>
<a id="search-bing" class="search-bing" target="_blank" rel="noopener noreferrer" aria-disabled="true"><span class="search-bing-mark" aria-hidden="true">b</span><span class="search-bing-copy"><strong>在 Bing 搜索</strong><span class="search-bing-query">输入关键词后在网页中搜索</span></span></a>
<p id="search-status" role="status"></p><ul id="search-results" hidden></ul>
</div></div>`;
const playlist = new URL('https://music.163.com/playlist');
if (!/^\d+$/.test(settings.music.playlistId)) throw new Error('网易云歌单 ID 必须为数字');
playlist.searchParams.set('id', settings.music.playlistId);
const player = new URL('https://music.163.com/outchain/player');
player.search = new URLSearchParams({ type: '0', id: settings.music.playlistId, auto: '0', height: '240' });
const track = settings.music.track;
if (!/^\d+$/.test(track.id)) throw new Error('网易云歌曲 ID 必须为数字');
const trackPage = 'https://music.163.com/song?id=' + track.id;
const audioUrl = 'https://music.163.com/song/media/outer/url?id=' + track.id + '.mp3';
const music = label => `<details id="site-music" class="music"><summary>♫ ${label}</summary>
<div class="music-panel">
<div class="music-track"><img src="${esc(track.cover)}" alt="" width="52" height="52" loading="lazy"><div><a href="${trackPage}">${esc(track.title)}</a><span>${esc(track.artist)}</span></div></div>
<audio controls preload="none" loop aria-label="${esc(track.title)}" src="${audioUrl}"></audio>
<details class="music-collection" data-embed="${esc(player.href)}"><summary>更多歌曲</summary><div class="music-embed"></div><a href="${esc(playlist.href)}" target="_blank" rel="noopener noreferrer">在网易云音乐打开歌单</a></details>
</div></details>`;
const navigation = [
  ['home', '/', '首页'], ['categories', '/archives/', '分类'],
  ['friends', '/friends/', '友链'],
];
function frame(title, main, options = {}) {
  const description = options.description || 'White Ink 的算法竞赛、计算机学习与技术笔记。';
  return `<!doctype html>
<html lang="zh-CN"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title === 'White Ink' ? title : title + ' · White Ink')}</title>
<meta name="description" content="${esc(description)}">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description)}">
<meta property="og:image" content="${origin}/ink/cover.webp">
<link rel="icon" type="image/x-icon" href="/favicon.ico?v=avatar">
<script>try{const t=localStorage.getItem('white-ink-theme');if(t)document.documentElement.dataset.theme=t}catch{}</script>
<link rel="stylesheet" href="/ink/style.css?v=search-dropdown">${options.active === 'about' ? '\n<link rel="stylesheet" href="/ink/about.css?v=profile-links">' : ''}
${options.article ? '<link rel="stylesheet" href="/ink/katex.min.css">' : ''}
<script src="/ink/site.js" defer></script>
<script src="/ink/effects.js" defer></script>
<script src="/ink/cursor-trail.js" defer></script>
<script type="module" src="/ink/search-dropdown.mjs"></script>
</head><body>
<a class="skip" href="#main">跳到正文</a>
<header class="site-header"><div class="wrap header-inner">
<a class="brand" href="/about/" aria-label="White Ink · 关于我"${options.active === 'about' ? ' aria-current="page"' : ''}><img class="brand-avatar" src="/ink/avatar.jpg" alt="" width="34" height="34">White Ink</a>
<nav aria-label="主导航">${navigation.map(([id, href, label]) => '<a href="' + href + '"' + (options.active === id ? ' aria-current="page"' : '') + '>' + label + '</a>').join('')}</nav>
<div class="header-tools">${search}<button class="theme" type="button" aria-label="切换明暗主题" title="切换明暗主题">◐</button></div>
</div></header>
<main id="main" tabindex="-1">${main}</main>
<footer class="site-footer"><div class="wrap"><a class="brand" href="/">White Ink</a><a href="${github}">GitHub 仓库</a></div></footer>
${music(options.active === 'home' ? '听歌🎧' : '网易云音乐')}
</body></html>`;
}
function rows(items) {
  return items.map(entry => `<li class="entry"><a href="${entry.url}"><div><strong>${esc(entry.title)}</strong>${entry.summary ? `<span class="summary">${esc(entry.summary)}</span>` : ''}</div><span class="entry-type">${entry.group.pdf ? 'PDF' : (entry.modified ? formatDate.format(new Date(entry.modified)) : '文章')}</span></a></li>`).join('\n');
}
function listSection(id, title, items, heading = 2) {
  return `<section class="listing" id="${id}"><div class="section-head"><h${heading}>${esc(title)}</h${heading}><span>${items.length} 篇</span></div><ul class="entries">${rows(items)}</ul></section>`;
}
function write(url, html) {
  const pathname = decodeURIComponent(url);
  const filename = pathname.endsWith('/') ? '.' + pathname + 'index.html' : '.' + pathname;
  fs.mkdirSync(path.dirname(filename), { recursive: true });
  fs.writeFileSync(filename, html + '\n');
}

const entriesIn = group => entries.filter(entry => entry.group === group);
const childrenOf = group => groups.filter(child => child.parent === group.id);
const childSections = (group, heading = 2) => childrenOf(group).map(child =>
  listSection(child.id, child.label, entriesIn(child), heading)
).join('');
const cards = primaryGroups.filter(group => group.folder).map(group => `<a class="topic-card ${group.id}" href="${topic(group)}"><span class="glyph" aria-hidden="true">${group.glyph}</span><h3>${group.label}</h3><p>${group.description}</p><span class="card-count">${entriesIn(group).length + entries.filter(entry => entry.group.parent === group.id).length} 篇</span></a>`).join('');

const latest = entries.filter(entry => !entry.group.pdf)
  .sort((a, b) => (Date.parse(b.modified) || 0) - (Date.parse(a.modified) || 0) || sortText(a.title, b.title))
  .slice(0, 5);
const hero = settings.hero;
if (!hero.images.length || !Number.isSafeInteger(hero.intervalMs) || hero.intervalMs < 3000) {
  throw new Error('首页轮播至少需要一张图，切换间隔至少为 3000 毫秒');
}
const slides = hero.images.map(({src, position = '50% 50%'}, index) => {
  if (!src.startsWith('/ink/') || !fs.statSync('.' + src, { throwIfNoEntry: false })?.isFile()) {
    throw new Error('找不到首页封面：' + src);
  }
  if (!/^\d{1,3}% \d{1,3}%$/.test(position)) throw new Error('封面裁切位置应为两个百分比');
  const url = '/' + encode(src.slice(1));
  return `<img class="hero-slide${index === 0 ? ' is-current' : ''}" ${index === 0 ? 'src' : 'data-src'}="${url}" style="object-position:${position}" alt="" decoding="async">`;
}).join('');
const motes = Array.from({ length: 12 }, (_, index) => `<i style="--x:${38 + index * 5}%;--y:${12 + (index * 17) % 79}%;--delay:-${index * 1.7}s;--duration:${9 + index % 6}s"></i>`).join('');
const heroControls = '<div class="hero-controls" role="group" aria-label="封面轮播" hidden><button type="button" data-slide="previous" aria-label="上一张封面">‹</button><button type="button" data-slide="toggle" aria-label="暂停自动轮播">Ⅱ</button><button type="button" data-slide="next" aria-label="下一张封面">›</button></div>';
write('/', frame('White Ink', `
<section class="hero wrap" data-interval="${hero.intervalMs}"><div class="hero-gallery" aria-hidden="true">${slides}</div><div class="hero-motes" aria-hidden="true">${motes}</div><div class="hero-copy"><p class="hero-kicker">白墨阁</p><h1>White Ink<span>.</span></h1><p>远方盛大。</p></div>${heroControls}</section>
<div class="wrap section">${listSection('latest', '最新笔记', latest)}</div>`, { active: 'home', description: 'White_ink 的博客。' }));

const archive = `<div class="wrap page">
<div class="page-title"><h1>文章分类</h1><p>共 ${entries.length} 篇文章</p></div>
<section class="category-box" id="topics"><div class="section-head"><h2>选择分类</h2><a href="#all-articles">全部文章</a></div><div class="topic-grid">${cards}</div></section>
<div id="all-articles"><div class="section-head"><h2>全部文章</h2></div>${primaryGroups.map(group => listSection(group.id, group.label, entriesIn(group)) + childSections(group, 3)).join('')}</div>
</div>`;
write('/archives/', frame('文章分类', archive, { active: 'categories' }));

write('/search/', `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><title>白墨阁</title><link rel="canonical" href="${origin}/">
<script>location.replace('/'+location.search)</script></head>
<body><a href="/">前往白墨阁首页搜索</a></body></html>`);

const aboutMarkdown = fs.readFileSync('site/about.md', 'utf8');
const about = load(md.render(aboutMarkdown), null, false);
const identity = about('h1').first();
const tagline = identity.next('p');
const name = identity.text().trim();
const taglineHtml = tagline.html() || '';
identity.remove();
tagline.remove();
about('h3').filter((_, heading) => about(heading).text() === '平台账号').next('ul').addClass('about-platforms');
const contactLinks = [
  ['GitHub', about('a[href^="https://github.com/"]').first().attr('href')],
  ['BiliBili', 'https://space.bilibili.com/95964272'],
].filter(([, href]) => href);
const aboutDescription = about('blockquote').first().text().trim();
write('/about/', frame('关于我', `<div class="wrap about-layout">
<aside class="about-profile" aria-label="博主资料">
<img class="about-profile-avatar" src="/ink/avatar.jpg" alt="" width="90" height="90">
<h2>${esc(name)}</h2>
${taglineHtml ? '<p class="about-profile-tagline">' + taglineHtml + '</p>' : ''}
<div class="about-stats"><a href="/archives/#all-articles"><strong>${entries.length}</strong>文章</a><a href="/archives/#topics"><strong>${primaryGroups.length}</strong>分类</a></div>
${contactLinks.length ? '<div class="about-profile-links">' + contactLinks.map(([label, href]) => '<a href="' + esc(href) + '">' + label + '</a>').join('') + '</div>' : ''}
</aside>
<article class="about-content" aria-label="关于我"><div class="prose about-prose">${about.html()}</div></article>
</div>`, { active: 'about', article: true, description: aboutDescription }));

const friends = settings.friendLinks.map(link => {
  const url = new URL(link.url);
  if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new Error('友链必须是 HTTP 或 HTTPS 地址');
  return `<li class="topic-card"><a href="${esc(url.href)}">${esc(link.name)}</a>${link.description ? '<p>' + esc(link.description) + '</p>' : ''}</li>`;
}).join('');
write('/friends/', frame('友链', `<div class="wrap page">
<div class="page-title"><h1>友链</h1></div>
${friends ? '<ul class="friend-grid">' + friends + '</ul>' : '<p class="category-box">暂无友链。</p>'}</div>`, { active: 'friends' }));

for (const group of groups) {
  if (group.parent) {
    const target = groupLocation(group);
    write(topic(group), `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><title>${esc(group.label)}</title>
<link rel="canonical" href="${origin + target}"><meta http-equiv="refresh" content="0;url=${target}">
</head><body><a href="${target}">打开${esc(group.label)}</a></body></html>`);
    continue;
  }
  const matches = entriesIn(group);
  const sections = new Map();
  for (const entry of matches) {
    const section = entry.subgroup?.split('/')[0] === '套题练习' ? '套题练习' : group.label;
    if (!sections.has(section)) sections.set(section, []);
    sections.get(section).push(entry);
  }
  const content = [...sections].map(([title, items], index) => listSection('list-' + index, title, items)).join('');
  write(topic(group), frame(group.label, `<div class="wrap page"><div class="page-title"><a href="/archives/#topics">全部分类</a><h1>${group.label}</h1><p>${group.description}</p></div>${content}${childSections(group)}</div>`, { active: 'categories' }));
}

for (const entry of entries) {
  const toc = entry.headings.length ? `<aside class="toc"><details open><summary>本文目录</summary><ol>${entry.headings.map(item => `<li class="level-${item.level}"><a href="#${encodeURIComponent(item.id)}">${esc(item.text)}</a></li>`).join('')}</ol></details></aside>` : '';
  const pdf = entry.pdf ? `<div class="file-actions"><a class="primary" href="${entry.pdf}">打开 PDF</a><a href="${entry.pdf}" download>下载 PDF</a></div>` : '';
  const parent = groupById.get(entry.group.parent);
  const parentCrumb = parent ? `<a href="${topic(parent)}">${esc(parent.label)}</a> <span aria-hidden="true">/</span> ` : '';
  const article = `<div class="wrap page">
<div class="breadcrumbs"><a href="/">首页</a> <span aria-hidden="true">/</span> ${parentCrumb}<a href="${groupLocation(entry.group)}">${esc(entry.group.label)}</a>${entry.subgroup?.split('/')[0] === '套题练习' ? ' <span aria-hidden="true">/</span> 套题练习' : ''}</div>
<div class="reading${toc ? ' with-toc' : ''}"><article class="article">
<header class="article-head"><h1>${esc(entry.title)}</h1>${entry.date ? `<time datetime="${entry.date}">${entry.date}</time>` : ''}</header>
${pdf}
${entry.group.pdf ? `<iframe class="pdf-frame" title="${esc(entry.title)} PDF" src="${entry.pdf}" loading="lazy"></iframe>` : `<div class="prose">${entry.html}</div>`}
</article>${toc}</div></div>`;
  write(entry.url, frame(entry.title, article, { article: !entry.group.pdf, description: entry.summary }));
}
write('/404.html', frame('页面未找到', '<div class="wrap page"><div class="page-title"><h1>页面未找到</h1><a href="/archives/">浏览文章分类</a></div></div>'));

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
