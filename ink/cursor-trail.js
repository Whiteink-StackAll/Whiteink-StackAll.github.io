(() => {
  const finePointer = matchMedia('(any-hover: hover) and (any-pointer: fine)');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  if (!finePointer.matches) return;

  const canvas = document.createElement('canvas');
  canvas.className = 'cursor-trail';
  canvas.setAttribute('aria-hidden', 'true');
  const context = canvas.getContext('2d');
  if (!context) return;
  document.body.append(canvas);

  const lifetime = 330;
  const dots = [];
  let frame = 0;
  let width, height;

  function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    const scale = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    context.setTransform(scale, 0, 0, scale, 0, 0);
    dots.length = 0;
  }

  function paint(now) {
    while (dots.length && now - dots[0].time >= lifetime) dots.shift();
    context.clearRect(0, 0, width, height);
    for (let index = 0; index < dots.length; index++) {
      const dot = dots[index];
      const strength = Math.min(1, (lifetime - now + dot.time) / lifetime);
      const previous = dots[index - 1];
      context.lineCap = 'round';
      if (previous && dot.time - previous.time < 100 && Math.hypot(dot.x - previous.x, dot.y - previous.y) < 70) {
        context.beginPath();
        context.moveTo(previous.x, previous.y);
        context.lineTo(dot.x, dot.y);
        context.lineWidth = 2.6 * strength;
        context.strokeStyle = 'rgba(125, 115, 226, ' + (strength * .65) + ')';
        context.stroke();
      }
      context.beginPath();
      context.arc(dot.x, dot.y, 1.2 + strength * 1.8, 0, Math.PI * 2);
      context.fillStyle = 'rgba(123, 187, 247, ' + (strength * .9) + ')';
      context.fill();
    }
    frame = dots.length ? requestAnimationFrame(paint) : 0;
  }

  function clear() {
    cancelAnimationFrame(frame);
    frame = 0;
    dots.length = 0;
    context.clearRect(0, 0, width, height);
  }

  window.addEventListener('pointermove', event => {
    if (reducedMotion.matches || !finePointer.matches || event.pointerType !== 'mouse') return;
    const samples = event.getCoalescedEvents?.();
    const batch = samples?.length ? samples : [event];
    for (const sample of batch) {
      const x = sample.clientX;
      const y = sample.clientY;
      const previous = dots.at(-1);
      if (previous && Math.hypot(x - previous.x, y - previous.y) < 3) continue;
      dots.push({ x, y, time: performance.now() });
      if (dots.length > 36) dots.shift();
    }
    if (!frame && dots.length) frame = requestAnimationFrame(paint);
  }, { passive: true });
  window.addEventListener('resize', resize);
  window.addEventListener('blur', clear);
  document.addEventListener('visibilitychange', clear);
  reducedMotion.addEventListener('change', clear);
  finePointer.addEventListener('change', clear);
  resize();
})();
