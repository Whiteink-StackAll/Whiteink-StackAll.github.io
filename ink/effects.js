const motion = matchMedia('(prefers-reduced-motion: reduce)');
const hero = document.querySelector('.hero[data-interval]');
if (hero) {
  const images = [...hero.querySelectorAll('.hero-slide')];
  const controls = hero.querySelector('.hero-controls');
  const toggle = controls.querySelector('[data-slide="toggle"]');
  let current = 0;
  let requested = 0;
  let timer;
  let idleTimer;
  let paused = motion.matches;

  function reveal() {
    clearTimeout(idleTimer);
    hero.classList.remove('is-quiet');
    if (motion.matches || hero.querySelector(':focus-visible')) return;
    idleTimer = setTimeout(() => hero.classList.add('is-quiet'), 4200);
  }

  function schedule() {
    clearTimeout(timer);
    if (!paused && !document.hidden && images.length > 1) {
      timer = setTimeout(() => show(1), Number(hero.dataset.interval));
    }
  }

  async function show(step) {
    clearTimeout(timer);
    const index = (current + step + images.length) % images.length;
    const image = images[index];
    const request = ++requested;
    if (image.dataset.src) {
      image.src = image.dataset.src;
      delete image.dataset.src;
    }
    try {
      await image.decode();
      if (request !== requested) return;
      images[current].classList.remove('is-current');
      image.classList.add('is-current');
      current = index;
    } catch {
      // Preserve the visible cover if the next image cannot be loaded.
    }
    if (request === requested) schedule();
  }

  function updateToggle() {
    toggle.textContent = paused ? '▶' : 'Ⅱ';
    toggle.setAttribute('aria-label', paused ? '开始自动轮播' : '暂停自动轮播');
    schedule();
  }

  controls.hidden = images.length < 2;
  controls.addEventListener('click', event => {
    const action = event.target.closest('button')?.dataset.slide;
    if (action === 'toggle') {
      paused = !paused;
      updateToggle();
    } else if (action) {
      show(action === 'previous' ? -1 : 1);
    }
  });
  hero.addEventListener('pointerenter', reveal);
  hero.addEventListener('pointermove', reveal, { passive: true });
  hero.addEventListener('pointerdown', reveal, { passive: true });
  hero.addEventListener('focusin', reveal);
  hero.addEventListener('focusout', () => queueMicrotask(reveal));
  motion.addEventListener('change', event => {
    paused = event.matches;
    reveal();
    updateToggle();
  });
  document.addEventListener('visibilitychange', schedule);
  updateToggle();
  reveal();
}

const words = ['QAQ', 'QWQ', 'QVQ'];
let clickCount = 0;
document.addEventListener('click', event => {
  if (motion.matches || !event.detail || !(event.target instanceof Element)
      || event.target.closest('a, button, summary, input, select, textarea, audio, .music, [contenteditable]')) return;
  const burst = document.createElement('span');
  burst.className = 'click-burst';
  burst.setAttribute('aria-hidden', 'true');
  burst.style.left = event.clientX + 'px';
  burst.style.top = event.clientY + 'px';
  const phrase = document.createElement('b');
  phrase.textContent = words[clickCount++ % words.length] + ' ♥';
  burst.append(phrase);
  for (const [index, angle] of [18, 77, 142, 205, 265, 325].entries()) {
    const spark = document.createElement('i');
    spark.style.setProperty('--angle', angle + 'deg');
    spark.style.setProperty('--distance', (24 + (index % 3) * 6) + 'px');
    burst.append(spark);
  }
  document.body.append(burst);
  setTimeout(() => burst.remove(), 850);
});
