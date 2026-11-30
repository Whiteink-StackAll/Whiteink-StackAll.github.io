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

const music = document.querySelector('.music-collection');
music?.addEventListener('toggle', () => {
  if (!music.open || music.querySelector('iframe')) return;
  const player = document.createElement('iframe');
  player.title = '网易云音乐播放器';
  player.src = music.dataset.embed;
  music.querySelector('.music-embed').append(player);
});

if (location.pathname === '/archives/' || location.pathname === '/archives/index.html') {
  const query = new URLSearchParams(location.search).get('q');
  if (query?.trim()) location.replace('/search/?' + new URLSearchParams({ q: query }));
}
