import fs from 'node:fs';
import path from 'node:path';
import MarkdownIt from 'markdown-it';
import { katex } from '@mdit/plugin-katex';
import hljs from 'highlight.js';
import { load } from 'cheerio';

function build() {
const groups = [
  { id: 'algorithms', folder: '算法竞赛', label: '算法竞赛', glyph: '⌘', description: '算法笔记、数据结构、竞赛题解与套题练习。' },
  { id: 'computing', folder: '计算机知识学习', label: '计算机知识', glyph: '⌗', description: '计算机基础、工程实践和开源学习随记。' },
  { id: 'navigation', folder: 'Navigation', label: 'Navigation', glyph: '◇', description: '导航框架、技术栈和相关资料。' },
  { id: 'cnblogs', folder: '旧博客PDF', label: '旧博客归档', glyph: '▤', description: '从博客园保存的原始 PDF，可在线阅读和下载。', pdf: true },
  { id: 'legacy', label: '建站记录', glyph: '✦', description: '本站最初发布的文章。' }
];
const github = 'https://github.com/Whiteink-StackAll/Whiteink-StackAll.github.io';
const origin = 'https://whiteink-stackall.github.io';
const esc = MarkdownIt().utils.escapeHtml;
const encode = value => value.split('/').map(encodeURIComponent).join('/');
const topic = group => '/topics/' + group.id + '/';
const media = relative => '/media/' + encode(relative);
const disk = value => value.replaceAll('\\', '/');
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
}).use(katex, { allowInlineWithSpace: true, strict: 'ignore', throwOnError: false });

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
    if (!group.pdf) {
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
for (const info of JSON.parse(fs.readFileSync('site/legacy.json', 'utf8'))) {
  entries.push({ ...info, group: groups.at(-1) });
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
if (unresolved.length) throw new Error('无法解析文章中的本地资源：\n' + unresolved.join('\n'));
const unique = new Set(entries.map(entry => entry.url));
if (unique.size !== entries.length) throw new Error('文章路径冲突');

const search = '<form class="search" action="/archives/" role="search"><input type="search" name="q" aria-label="搜索文章" placeholder="搜索文章"><button aria-label="提交搜索">⌕</button></form>';
function frame(title, main, options = {}) {
  const description = options.description || 'White Ink 的算法竞赛、计算机学习与技术笔记。';
  return `<!doctype html>
<html lang="zh-CN"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title === 'White Ink' ? title : title + ' · White Ink')}</title>
<meta name="description" content="${esc(description)}">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description)}">
<meta property="og:image" content="${origin}/ink/cover.webp">
<link rel="icon" type="image/png" href="/ink/mark.png">
<script>try{const t=localStorage.getItem('white-ink-theme');if(t)document.documentElement.dataset.theme=t}catch{}</script>
<link rel="stylesheet" href="/ink/style.css">
${options.article ? '<link rel="stylesheet" href="/ink/katex.min.css">' : ''}
<script src="/ink/site.js" defer></script>
</head><body>
<a class="skip" href="#main">跳到正文</a>
<header class="site-header"><div class="wrap header-inner">
<a class="brand" href="/"><img src="/ink/mark.png" alt="" width="34" height="34">White Ink</a>
<nav aria-label="主导航"><a href="/"${options.active === 'home' ? ' aria-current="page"' : ''}>首页</a><a href="/#topics">分类</a><a href="/archives/"${options.active === 'archive' ? ' aria-current="page"' : ''}>归档</a></nav>
<div class="header-tools">${search}<button class="theme" type="button" aria-label="切换明暗主题" title="切换明暗主题">◐</button></div>
</div></header>
<main id="main" tabindex="-1">${main}</main>
<footer class="site-footer"><div class="wrap"><a class="brand" href="/">White Ink</a><a href="${github}">GitHub 仓库</a></div></footer>
</body></html>`;
}
function rows(items) {
  return items.map(entry => `<li class="entry" data-search="${esc([entry.title, entry.summary, entry.group.label, entry.subgroup || ''].join(' '))}"><a href="${entry.url}"><div><strong>${esc(entry.title)}</strong>${entry.summary ? `<span class="summary">${esc(entry.summary)}</span>` : ''}</div><span class="entry-type">${entry.group.pdf ? 'PDF' : (entry.date || '文章')}</span></a></li>`).join('\n');
}
function listSection(id, title, items) {
  return `<section class="listing" id="${id}"><div class="section-head"><h2>${esc(title)}</h2><span>${items.length} 篇</span></div><ul class="entries">${rows(items)}</ul></section>`;
}
function write(url, html) {
  const pathname = decodeURIComponent(url);
  const filename = pathname.endsWith('/') ? '.' + pathname + 'index.html' : '.' + pathname;
  fs.mkdirSync(path.dirname(filename), { recursive: true });
  fs.writeFileSync(filename, html + '\n');
}

const cards = groups.filter(group => group.folder).map(group => `<a class="topic-card ${group.id}" href="${topic(group)}"><span class="glyph" aria-hidden="true">${group.glyph}</span><h3>${group.label}</h3><p>${group.description}</p><span class="card-count">${entries.filter(entry => entry.group === group).length} 篇</span></a>`).join('');
const featuredTitles = ['扫描线', '线段树', '开源学习随记', '导航框架与技术栈'];
const featured = featuredTitles.map(title => entries.find(entry => entry.relative?.split('/').at(-1) === title + '.md')).filter(Boolean);
write('/', frame('White Ink', `
<section class="hero wrap"><div class="hero-copy"><p class="hero-kicker">WHITE INK / 技术博客</p><h1>White Ink<span>.</span></h1><p>算法竞赛、计算机学习与技术笔记。</p><a class="primary" href="/archives/">浏览全部文章</a></div></section>
<section id="topics" class="wrap section"><div class="section-head"><h2>按主题浏览</h2></div><div class="topic-grid">${cards}</div></section>
<div class="wrap section">${listSection('selected', '精选笔记', featured)}</div>`, { active: 'home' }));

const archiveOrder = [groups[0], groups[1], groups[2], groups[3], groups[4]];
const archive = `<div class="wrap page">
<div class="page-title"><h1>文章归档</h1><p>共 ${entries.length} 篇文章</p></div>
<div class="chips">${archiveOrder.map(group => `<a href="${topic(group)}">${group.label}</a>`).join('')}</div>
<p class="search-status" role="status" hidden></p>
<div id="archive-results">${archiveOrder.map(group => listSection(group.id, group.label, entries.filter(entry => entry.group === group))).join('')}</div>
</div>`;
write('/archives/', frame('文章归档', archive, { active: 'archive' }));
for (const url of ['/archives/2025/', '/archives/2025/06/']) {
  write(url, frame('2025 年 6 月归档', '<div class="wrap page"><div class="page-title"><h1>2025 年 6 月归档</h1><a href="/archives/">全部归档</a></div>' + listSection('legacy', '建站记录', entries.filter(entry => entry.date)) + '</div>'));
}

for (const group of groups) {
  const matches = entries.filter(entry => entry.group === group);
  const sections = new Map();
  for (const entry of matches) {
    const section = entry.subgroup?.split('/')[0] === '套题练习' ? '套题练习' : group.label;
    if (!sections.has(section)) sections.set(section, []);
    sections.get(section).push(entry);
  }
  const content = [...sections].map(([title, items], index) => listSection('list-' + index, title, items)).join('');
  write(topic(group), frame(group.label, `<div class="wrap page"><div class="page-title"><a href="/#topics">全部分类</a><h1>${group.label}</h1><p>${group.description}</p></div>${content}</div>`));
}

for (const entry of entries) {
  const toc = entry.headings.length ? `<aside class="toc"><details open><summary>本文目录</summary><ol>${entry.headings.map(item => `<li class="level-${item.level}"><a href="#${encodeURIComponent(item.id)}">${esc(item.text)}</a></li>`).join('')}</ol></details></aside>` : '';
  const pdf = entry.pdf ? `<div class="file-actions"><a class="primary" href="${entry.pdf}">打开 PDF</a><a href="${entry.pdf}" download>下载 PDF</a></div>` : '';
  const article = `<div class="wrap page">
<div class="breadcrumbs"><a href="/">首页</a> <span aria-hidden="true">/</span> <a href="${topic(entry.group)}">${entry.group.label}</a>${entry.subgroup?.split('/')[0] === '套题练习' ? ' <span aria-hidden="true">/</span> 套题练习' : ''}</div>
<div class="reading${toc ? ' with-toc' : ''}"><article class="article">
<header class="article-head"><h1>${esc(entry.title)}</h1>${entry.date ? `<time datetime="${entry.date}">${entry.date}</time>` : ''}</header>
${pdf}
${entry.group.pdf ? `<iframe class="pdf-frame" title="${esc(entry.title)} PDF" src="${entry.pdf}" loading="lazy"></iframe>` : `<div class="prose">${entry.html}</div>`}
</article>${toc}</div></div>`;
  write(entry.url, frame(entry.title, article, { article: !entry.group.pdf, description: entry.summary }));
}
write('/404.html', frame('页面未找到', '<div class="wrap page"><div class="page-title"><h1>页面未找到</h1><a href="/archives/">前往文章归档</a></div></div>'));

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
build();
