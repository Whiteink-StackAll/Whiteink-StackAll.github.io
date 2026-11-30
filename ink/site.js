const theme = document.querySelector('.theme');
theme?.addEventListener('click', () => {
  const root = document.documentElement;
  const current = root.dataset.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  const next = current === 'dark' ? 'light' : 'dark';
  root.dataset.theme = next;
  try { localStorage.setItem('white-ink-theme', next); } catch {}
});

const track = document.querySelector('#site-music audio');
if (track) track.volume = 0.2;
