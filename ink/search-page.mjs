import { makeSearch } from './search-engine.mjs';

const field = document.querySelector('#article-query');
const status = document.querySelector('#search-status');
const list = document.querySelector('#search-results');
const initial = new URLSearchParams(location.search).get('q')?.slice(0, field.maxLength) || '';
field.value = initial;
if (initial.trim()) status.textContent = '正在载入文章索引…';

function element(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  if (text) node.textContent = text;
  return node;
}

try {
  const response = await fetch('/ink/search-index.json');
  if (!response.ok) throw new Error('Search index unavailable');
  const search = makeSearch(await response.json());
  function render() {
    const query = field.value.trim();
    const matches = search(query);
    status.textContent = !query ? '输入文章标题、正文片段或分类关键词。'
      : matches.length ? '找到 ' + matches.length + ' 篇文章' : '未找到匹配文章。可以缩短关键词，或使用 Bing 搜索。';
    list.hidden = !matches.length;
    list.replaceChildren(...matches.map(({ entry, excerpt }) => {
      const row = element('li', 'entry');
      const link = element('a', '');
      link.href = entry.url;
      const copy = element('div', '');
      copy.append(element('strong', '', entry.title));
      if (excerpt) copy.append(element('span', 'summary', excerpt));
      link.append(copy, element('span', 'entry-type', entry.category));
      row.append(link);
      return row;
    }));
  }
  field.addEventListener('input', event => { if (!event.isComposing) render(); });
  field.addEventListener('compositionend', render);
  render();
} catch {
  status.textContent = '站内索引暂时无法加载。可以通过分类浏览文章，或使用 Bing 搜索。';
}
