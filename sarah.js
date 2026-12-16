// Background squares: only one background can be on at a time.
document.querySelectorAll('.bg-toggle').forEach(box => box.addEventListener('change', () => {
  if (box.checked) document.querySelectorAll('.bg-toggle').forEach(other => { if (other !== box) other.checked = false; });
}));

// Background squares: tell the CSS how far down the page we are, so the
// pictures can slide behind their windows.
(() => {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const root = document.documentElement;
  let queued = false;
  const update = () => {
    queued = false;
    const range = root.scrollHeight - window.innerHeight;
    const progress = range > 0 ? Math.min(Math.max(window.scrollY / range, 0), 1) : 0;
    root.style.setProperty('--scroll-progress', progress.toFixed(4));
  };
  const queue = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(update);
  };
  addEventListener('scroll', queue, { passive: true });
  addEventListener('resize', queue);
  // When the page changes height (a section opening or closing), the pictures
  // jump to a new spot: ease them there instead. Scrolling stays instant.
  let easing;
  new ResizeObserver(() => {
    root.classList.add('mask-ease');
    clearTimeout(easing);
    easing = setTimeout(() => root.classList.remove('mask-ease'), 600);
    queue();
  }).observe(document.body);
  update();
})();

// The current season (northern hemisphere): Dec–Feb winter, Mar–May spring, and so on.
const season = ['winter', 'spring', 'summer', 'autumn'][Math.floor(((new Date().getMonth() + 1) % 12) / 3)];

// Seasons: outline the corner square for the current season.
document.querySelector(`label[for="bg-${season}"]`)?.classList.add('current');

// Seasons: each square shows one picture or video from its season's folder,
// picked afresh on every page load. New files in images/seasons/ need adding here.
const seasonMedia = {
  spring: ['kyoto.jpeg', 'hudson.jpeg', 'storm.jpeg', 'vannes.jpeg'],
  summer: ['sea.jpeg', 'sea.mp4', 'lake.jpeg', 'calais.jpeg'],
  autumn: ['leaves.jpeg', 'riverside.jpeg', 'trees.mp4', 'hackney.jpeg'],
  winter: ['fog.jpeg', 'snow.jpeg', 'water.mp4', 'leigh.jpeg', 'riverside.jpeg'],
};
// What each square is showing: a picture's path, or its corner <video>
const picked = {};
// Put one file in a season's square (and behind the page, when it's on)
const showInSquare = (name, file) => {
  const label = document.querySelector(`label[for="bg-${name}"]`);
  if (!label) return;
  const src = `images/seasons/${name}/${file}`;
  // Clear out whatever the square had before
  label.querySelector('.bg-video')?.remove();
  if (label.nextElementSibling?.classList.contains('bg-video-full')) label.nextElementSibling.remove();
  label.style.removeProperty('--img');
  document.documentElement.style.removeProperty(`--bg-${name}`);
  label.dataset.file = file;
  if (src.endsWith('.mp4')) {
    // One copy in the corner square, one right after it to fill the page
    const video = `<video class="bg-video" src="${src}" autoplay muted loop playsinline aria-hidden="true"></video>`;
    label.insertAdjacentHTML('beforeend', video);
    label.insertAdjacentHTML('afterend', video.replace('bg-video', 'bg-video bg-video-full'));
    picked[`bg-${name}`] = label.querySelector('video');
  } else {
    label.style.setProperty('--img', `url(${src})`);
    document.documentElement.style.setProperty(`--bg-${name}`, `url(${src})`);
    picked[`bg-${name}`] = src;
  }
  document.dispatchEvent(new Event('seasonmedia'));
};
Object.entries(seasonMedia).forEach(([name, files]) => showInSquare(name, files[Math.floor(Math.random() * files.length)]));

// Favicon: a crop of a corner square — the picked background's, or the
// current season's when none is picked. It follows the picture as it slides
// behind the square on scroll, updating at most 10 times a second.
(() => {
  // Which way each picture slides as you scroll (matches --mask-shift in the CSS)
  const direction = { 'bg-spring': -1, 'bg-summer': -1, 'bg-autumn': 1, 'bg-winter': 1 };
  if (!document.querySelector('.bg-square')) return;

  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const link = document.createElement('link');
  link.rel = 'icon';
  const images = {};

  const currentId = () => document.querySelector('.bg-toggle:checked')?.id || `bg-${season}`;

  // The picture for a square, with its natural size, or null if not ready yet
  const sourceFor = id => {
    const pick = picked[id];
    if (!pick) return null;
    if (pick instanceof HTMLVideoElement) {
      return pick.readyState >= 2 ? [pick, pick.videoWidth, pick.videoHeight] : null;
    }
    const img = images[pick] ||= Object.assign(new Image(), { src: pick, onload: draw });
    return img.complete && img.naturalWidth ? [img, img.naturalWidth, img.naturalHeight] : null;
  };

  function draw() {
    const id = currentId();
    const label = document.querySelector(`label[for="${id}"]`);
    const found = label && sourceFor(id);
    if (!found) return;
    const [source, sw, sh] = found;
    const vw = window.innerWidth, vh = window.innerHeight;
    const r = label.getBoundingClientRect();
    // How far the picture slides: same sum as --mask-travel in the CSS. The
    // favicon keeps sliding even while this picture is the page background.
    const progress = parseFloat(document.documentElement.style.getPropertyValue('--scroll-progress')) || 0;
    const gap = Math.min(r.top, vh - r.bottom);
    const shift = direction[id] * progress * (vh - r.height - 2 * gap);
    const scale = Math.max(vw / sw, vh / sh);
    const offX = (vw - sw * scale) / 2, offY = (vh - sh * scale) / 2 + shift;
    ctx.drawImage(source,
      (r.left - offX) / scale, (r.top - offY) / scale, r.width / scale, r.height / scale,
      0, 0, 64, 64);
    link.href = canvas.toDataURL('image/png');
    if (!link.isConnected) document.head.append(link);
  }

  let last = 0, trailing;
  const queue = () => {
    clearTimeout(trailing);
    const now = performance.now();
    if (now - last >= 100) { last = now; requestAnimationFrame(draw); }
    trailing = setTimeout(() => requestAnimationFrame(draw), 150);
  };

  // With reduced motion the pictures don't slide, so neither does the favicon
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    addEventListener('scroll', queue, { passive: true });
  }
  addEventListener('resize', queue);
  document.querySelectorAll('.bg-toggle').forEach(box => box.addEventListener('change', () => requestAnimationFrame(draw)));
  const watchVideos = () => Object.values(picked).forEach(pick => pick instanceof HTMLVideoElement && pick.addEventListener('loadeddata', draw, { once: true }));
  // A crop click can swap what a square shows
  document.addEventListener('seasonmedia', () => { watchVideos(); requestAnimationFrame(draw); });
  watchVideos();
  draw();
})();

// Title: same letters share a colour. Every 4s the a's, e's and h's (and their
// flowers) swap to a new arrangement of the three colours.
(() => {
  if (!document.querySelector('.title-a')) return;
  const colors = ['#005c8a', '#8e44ad', '#3d9970'];
  const root = document.documentElement.style;
  let current = colors.join();
  setInterval(() => {
    let next;
    do { next = [...colors].sort(() => Math.random() - 0.5); } while (next.join() === current);
    current = next.join();
    ['a', 'e', 'h'].forEach((k, i) => root.setProperty('--title-' + k, next[i]));
  }, 4000);
})();

// Elsewhere: step through the projects one at a time.
document.querySelectorAll('.elsewhere').forEach(box => {
  const items = [...box.querySelectorAll('.elsewhere-item')];
  let i = 0;
  const go = step => {
    items[i].hidden = true;
    i = (i + step + items.length) % items.length;
    items[i].hidden = false;
  };
  box.querySelector('.prev').addEventListener('click', () => go(-1));
  box.querySelector('.next').addEventListener('click', () => go(1));
});

// Contact card: drag it around; double-click puts it back.
(() => {
  const card = document.querySelector('.card');
  if (!card) return;
  let x = 0, y = 0, start = null;
  card.addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    if (e.target.closest('button')) return;
    start = { px: e.clientX, py: e.clientY, x, y };
    card.setPointerCapture(e.pointerId);
    card.classList.add('dragging');
    e.preventDefault();
  });
  card.addEventListener('pointermove', e => {
    if (!start) return;
    x = start.x + e.clientX - start.px;
    y = start.y + e.clientY - start.py;
    card.style.transform = `translate(${x}px, ${y}px)`;
    card.parentElement.classList.toggle('empty', x !== 0 || y !== 0);
  });
  const drop = () => { start = null; card.classList.remove('dragging'); };
  card.addEventListener('pointerup', drop);
  card.addEventListener('pointercancel', drop);
  card.addEventListener('dblclick', e => {
    if (e.target.closest('button')) return;
    x = y = 0;
    card.style.transform = '';
    card.parentElement.classList.remove('empty');
  });

  // Contact button in the Bio bar: put the card in the middle of the
  // screen, as if it had been dragged there. Click again to send it home.
  const buttons = document.querySelectorAll('.contact-jump');
  let shown = false;
  const label = text => buttons.forEach(b => { b.querySelector('.contact-label').textContent = text; });
  const fly = () => {
    card.style.transform = x || y ? `translate(${x}px, ${y}px)` : '';
    card.parentElement.classList.toggle('empty', x !== 0 || y !== 0);
  };
  buttons.forEach(a => a.addEventListener('click', e => {
    e.preventDefault();
    if (shown) {
      shown = false;
      x = y = 0;
      fly();
      label('Contact');
      return;
    }
    const section = card.closest('details');
    if (section) section.open = true;
    const r = card.getBoundingClientRect();
    x += window.innerWidth / 2 - (r.left + r.width / 2);
    y += window.innerHeight / 2 - (r.top + r.height / 2);
    fly();
    shown = true;
    label('Hide contact');
  }));
  card.addEventListener('dblclick', () => { shown = false; label('Contact'); });
})();

// Copy email button on the contact card. The address is assembled here so it
// never appears whole in the page source.
document.querySelectorAll('.copy-email').forEach(button => button.addEventListener('click', async () => {
  const address = ['s.meiklejohn', ['ucl', 'ac', 'uk'].join('.')].join('@');
  try {
    await navigator.clipboard.writeText(address);
    button.textContent = 'Copied';
  } catch {
    button.textContent = address;
  }
  setTimeout(() => { button.textContent = 'Copy email'; }, 1500);
}));

// Paper tickers (content warnings, awards). The strip loops by sliding two
// equal halves left by 50%, so each half must be at least as wide as the strip.
// Short text is repeated until it fills, and the duration follows the length
// so every ticker moves at the same speed.
(() => {
  const tickers = document.querySelectorAll('.paper-ticker');
  if (!tickers.length || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const SPEED = 1.2; // em per second

  const fill = ticker => {
    const track = ticker.firstElementChild;
    const first = track.firstElementChild;
    for (const extra of [...track.children].slice(1)) extra.remove();
    const copies = Math.max(1, Math.ceil(ticker.clientWidth / first.offsetWidth));
    for (let i = 1; i < copies * 2; i++) {
      const copy = first.cloneNode(true);
      copy.setAttribute('aria-hidden', 'true');
      track.append(copy);
    }
    const em = parseFloat(getComputedStyle(ticker).fontSize);
    track.style.animationDuration = `${(first.offsetWidth * copies) / (SPEED * em)}s`;
  };

  const observer = new ResizeObserver(entries => entries.forEach(e => fill(e.target)));
  tickers.forEach(t => observer.observe(t));
  document.fonts?.ready.then(() => tickers.forEach(fill));
})();
