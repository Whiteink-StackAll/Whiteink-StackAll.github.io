import { makeSearch } from './search-engine.mjs';

const widget = document.querySelector('.site-search');
const form = widget.querySelector('form');
const field = form.querySelector('input');
const toggle = form.querySelector('button');
const panel = widget.querySelector('#search-panel');
const status = widget.querySelector('#search-status');
const list = widget.querySelector('#search-results');
const bing = widget.querySelector('#search-bing');
const bingQuery = bing.querySelector('.search-bing-query');

let searchPromise;
let currentQuery;
let request = 0;

function loadSearch() {
  searchPromise ??= fetch('/ink/search-index.json').then(response => {
    if (!response.ok) throw new Error('Search index unavailable');
    return response.json();
  }).then(makeSearch).catch(error => {
    searchPromise = undefined;
    throw error;
  });
  return searchPromise;
}

function setOpen(open) {
  panel.hidden = !open;
  toggle.setAttribute('aria-expanded', String(open));
}

function element(tag, className, text = '') {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

function resultRow({ entry, excerpt }) {
  const row = element('li', 'search-result');
  const link = element('a', 'search-result-link');
  link.href = entry.url;
  const heading = element('span', 'search-result-heading');
  heading.append(element('strong', '', entry.title), element('span', 'search-result-category', entry.category));
  link.append(heading);
  if (excerpt) link.append(element('span', 'search-result-excerpt', excerpt));
  row.append(link);
  return row;
}

async function render() {
  const query = field.value.trim();
  setOpen(true);
  if (query === currentQuery) return;
  currentQuery = query;
  const id = ++request;
  list.replaceChildren();
  list.hidden = true;
  bingQuery.textContent = query || '输入关键词后在网页中搜索';
  if (query) {
    bing.href = 'https://www.bing.com/search?' + new URLSearchParams({ q: query });
    bing.removeAttribute('aria-disabled');
  } else {
    bing.removeAttribute('href');
    bing.setAttribute('aria-disabled', 'true');
    status.textContent = '输入标题、正文片段或分类关键词';
    return;
  }
  status.textContent = '正在载入站内结果…';
  try {
    const search = await loadSearch();
    if (id !== request) return;
    const matches = search(query);
    list.replaceChildren(...matches.map(resultRow));
    list.hidden = matches.length === 0;
    status.textContent = matches.length ? '站内结果 · ' + matches.length + ' 篇' : '没有匹配的文章';
  } catch {
    if (id !== request) return;
    currentQuery = undefined;
    status.textContent = '站内搜索暂不可用，可继续使用 Bing';
  }
}

field.addEventListener('focus', render);
field.addEventListener('click', render);
field.addEventListener('input', event => { if (!event.isComposing) render(); });
field.addEventListener('compositionend', render);
form.addEventListener('submit', event => {
  event.preventDefault();
  render();
});

widget.addEventListener('keydown', event => {
  if (event.isComposing) return;
  if (event.key === 'Escape' && !panel.hidden) {
    event.preventDefault();
    field.focus();
    setOpen(false);
    return;
  }
  const target = event.target;
  if (panel.hidden || (target !== field && !panel.contains(target))) return;
  if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
  const links = [...panel.querySelectorAll('a[href]')];
  const index = links.indexOf(target);
  if (target === field && event.key === 'ArrowUp') return;
  event.preventDefault();
  const next = index + (event.key === 'ArrowDown' ? 1 : -1);
  (links[next] ?? field).focus();
});
widget.addEventListener('focusout', event => {
  if (event.relatedTarget && !widget.contains(event.relatedTarget)) setOpen(false);
});
document.addEventListener('pointerdown', event => {
  if (!widget.contains(event.target)) setOpen(false);
});

const initial = new URLSearchParams(location.search).get('q')?.slice(0, field.maxLength);
if (initial?.trim()) {
  field.value = initial;
  render();
}
