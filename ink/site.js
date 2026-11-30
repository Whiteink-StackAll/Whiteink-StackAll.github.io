const theme = document.querySelector('.theme');
theme?.addEventListener('click', () => {
  const root = document.documentElement;
  const current = root.dataset.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  const next = current === 'dark' ? 'light' : 'dark';
  root.dataset.theme = next;
  try { localStorage.setItem('white-ink-theme', next); } catch {}
});

const results = document.querySelector('#archive-results');
if (results) {
  const field = document.querySelector('.search input');
  const status = document.querySelector('.search-status');
  const query = new URLSearchParams(location.search).get('q')?.trim() || '';
  field.value = query;
  const normalize = text => text.normalize('NFKC').toLocaleLowerCase();
  function filter(raw) {
    const text = raw.trim();
    const terms = normalize(text).split(/\s+/).filter(Boolean);
    let count = 0;
    for (const group of results.querySelectorAll('.listing')) {
      let matches = 0;
      for (const entry of group.querySelectorAll('.entry')) {
        const haystack = normalize(entry.dataset.search);
        entry.hidden = !terms.every(term => haystack.includes(term));
        if (!entry.hidden) matches++;
      }
      group.hidden = matches === 0;
      group.querySelector('.section-head > span').textContent = matches + ' 篇';
      count += matches;
    }
    status.hidden = !text;
    status.textContent = count ? '找到 ' + count + ' 篇匹配文章' : '没有找到匹配文章。';
  }
  filter(query);
  field.addEventListener('input', () => filter(field.value));
}
