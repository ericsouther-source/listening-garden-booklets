(() => {
  const player = document.querySelector('.seed-player');
  if (!player || !Array.isArray(window.SEED_WAVES)) return;
  const audio = player.querySelector('audio');
  const links = [...player.querySelectorAll('[data-album-track]')];
  const shape = player.querySelector('#seed-wave-shape');
  const heard = player.querySelector('#seed-heard rect');
  const played = player.querySelector('.seed-wave-played');
  let index = -1;
  function updateProgress() {
    const duration = Number.isFinite(audio.duration) ? audio.duration : Number(links[index]?.dataset.duration);
    const fraction = duration > 0 ? Math.max(0, Math.min(1, audio.currentTime / duration)) : 0;
    heard.setAttribute('width', String(480 * fraction));
  }
  function draw() {
    const next = links.findIndex(a => a.getAttribute('aria-current') === 'true');
    if (next === index) return;
    index = next;
    const waveform = window.SEED_WAVES[index] || [];
    const step = 480 / waveform.length;
    const drawPath = waveform.map((level, i) => {
      const x = (i + .17) * step;
      const height = Math.max(.6, level ** 1.35 * 76);
      return `M${x.toFixed(1)} ${(45-height/2).toFixed(1)}h${(step*.65).toFixed(1)}v${height.toFixed(1)}h-${(step*.65).toFixed(1)}z`;
    }).join('');
    shape.setAttribute('d', drawPath);
    played.setAttribute('d', drawPath);
    updateProgress();
  }
  new MutationObserver(draw).observe(player.querySelector('.album-tracks'), {subtree:true,attributes:true,attributeFilter:['aria-current']});
  for (const event of ['timeupdate','seeking','loadedmetadata','emptied']) audio.addEventListener(event, updateProgress);
  draw();
})();
