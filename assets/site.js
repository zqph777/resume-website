(() => {
  const root = document.documentElement;
  const body = document.body;
  const stage = document.querySelector('#stage');
  const menu = document.querySelector('.site-menu');
  const intro = document.querySelector('.intro');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const soundToggle = document.querySelector('.sound-toggle');
  let ambient;

  function setSound(on) {
    if (!soundToggle) return;
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (on && !Audio) return;

    if (on && !ambient) {
      const context = new Audio();
      const volume = context.createGain();
      const filter = context.createBiquadFilter();
      volume.gain.value = 0;
      filter.type = 'lowpass';
      filter.frequency.value = 300;
      filter.connect(volume).connect(context.destination);
      const tones = [1, 1.5, 2.01].map((multiple, index) => {
        const voice = context.createOscillator();
        const gain = context.createGain();
        voice.type = index === 1 ? 'triangle' : 'sine';
        voice.frequency.value = 55 * multiple;
        gain.gain.value = [.45, .18, .11][index];
        voice.connect(gain).connect(filter);
        voice.start();
        return voice;
      });
      ambient = { context, volume, tones };
    }

    if (ambient) {
      if (on) ambient.context.resume().catch(() => {});
      ambient.volume.gain.setTargetAtTime(on ? .084 : 0, ambient.context.currentTime, .22);
    }
    soundToggle.setAttribute('aria-pressed', String(on));
    soundToggle.setAttribute('aria-label', on ? '关闭声音' : '开启声音');
  }

  soundToggle?.addEventListener('click', () => setSound(soundToggle.getAttribute('aria-pressed') !== 'true'));

  function introStars(dialog) {
    const canvas = dialog.querySelector('.intro-dust');
    const ctx = canvas?.getContext('2d');
    if (!ctx) return;
    let seed = 13891;
    const rand = () => {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const points = Array.from({ length: 970 }, (_, i) => {
      const distance = i < 710 ? Math.pow(rand(), 1.63) * .45 : -1;
      return [distance, rand() * 6.28 + distance * 14, rand(), rand(), .34 + rand() * .74, rand()];
    });
    let width;
    let height;
    let frame;

    function size() {
      width = dialog.clientWidth;
      height = dialog.clientHeight;
      const ratio = Math.min(devicePixelRatio || 1, 1.5);
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    }

    function paint(now) {
      const xCenter = width * .5;
      const yCenter = height * .43;
      const spread = Math.min(width * .97, height * 1.52);
      const fog = ctx.createRadialGradient(xCenter, yCenter, 2, xCenter, yCenter, spread * .34);
      fog.addColorStop(0, 'rgba(136,141,131,.33)');
      fog.addColorStop(.24, 'rgba(93,116,123,.12)');
      fog.addColorStop(1, 'rgba(7,10,12,0)');
      ctx.clearRect(0, 0, width, height);
      ctx.fillStyle = fog;
      ctx.fillRect(0, 0, width, height);
      const spin = motion.matches ? 0 : now * .00012;
      for (const [distance, angle, px, py, radius, shade] of points) {
        const a = angle + spin / (.31 + Math.max(0, distance) * 3);
        const planeX = Math.cos(a) * distance * spread;
        const planeY = Math.sin(a) * distance * spread * .48;
        const x = distance < 0 ? px * width : xCenter + planeX * .92 + planeY * .39;
        const y = distance < 0 ? py * height : yCenter - planeX * .39 + planeY * .92;
        ctx.globalAlpha = (distance < 0 ? .08 : .18 + (1 - distance) * .24) * (.56 + shade * .44);
        ctx.fillStyle = distance > -.1 && distance < .09 ? '#dac9a9' : '#819ba6';
        ctx.fillRect(x, y, radius, radius);
      }
      ctx.globalAlpha = 1;
      if (dialog.open && !motion.matches) frame = requestAnimationFrame(paint);
    }

    size();
    frame = requestAnimationFrame(paint);
    window.addEventListener('resize', size);
    dialog.addEventListener('close', () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', size);
    }, { once: true });
  }

  if (intro?.open) {
    const label = intro.querySelector('.intro-progress');
    const count = label.querySelector('span');
    const form = intro.querySelector('form');
    const line = intro.querySelector('.intro-line');
    const start = performance.now();
    const minimum = motion.matches ? 0 : 1900;
    let loaded = document.readyState === 'complete';

    introStars(intro);
    window.addEventListener('load', () => { loaded = true; }, { once: true });

    function updateIntro(now) {
      if (!intro.open) return;
      const fraction = minimum ? Math.min(1, (now - start) / minimum) : 1;
      count.textContent = String(Math.floor(fraction * (loaded ? 100 : 91))).padStart(3, '0');
      if (loaded && fraction === 1) {
        label.hidden = true;
        line.hidden = false;
        form.hidden = false;
        form.querySelector('button').focus({ preventScroll: true });
      } else requestAnimationFrame(updateIntro);
    }

    requestAnimationFrame(updateIntro);
    form.addEventListener('submit', event => {
      setSound(true);
      if (motion.matches) return;
      event.preventDefault();
      if (intro.classList.contains('leaving')) return;
      intro.classList.add('leaving');
      setTimeout(() => { if (intro.open) intro.close(); }, 510);
    });
    intro.addEventListener('close', () => root.classList.remove('intro-open'), { once: true });
  }

  if (stage) {
    const age = document.querySelector('[data-birthdate]');
    const [year, month, day] = age.dataset.birthdate.split('-').map(Number);
    const today = new Date();
    const beforeBirthday = today.getMonth() + 1 < month ||
      (today.getMonth() + 1 === month && today.getDate() < day);
    age.textContent = (today.getFullYear() - year - Number(beforeBirthday)) + ' 岁';
    const frames = [...document.querySelectorAll('.frame[data-stop]')];
    const rail = [...document.querySelectorAll('.chapter-rail a')];
    const chapters = ['about', 'about', 'about', 'skills', 'works', 'awards', 'certificates', 'contact'];
    const shots = ['shore', 'spark', 'swarm', 'stone', 'forest', 'drop', 'surface', 'night'];
    const targets = new Map(frames.map(panel => ['#' + panel.id, Number(panel.dataset.stop)]));
    const scene = window.ResumeScene?.create(stage);
    let target = targets.get(location.hash) || 0;
    let position = target;
    let current = -1;
    let activePanel = -1;
    let tick;
    let last;
    let touchY;
    // The first four reading positions share one continuous camera track.
    const openingStops = [0, 1.04, 6.65, 13.45];
    const openingEnd = openingStops[3];
    let playback = 0;
    let touchStartedOpening = false;
    let crossing;

    function secondsAt(value) {
      const i = Math.min(2, Math.floor(value));
      return openingStops[i] + (openingStops[i + 1] - openingStops[i]) * (value - i);
    }

    function positionAt(seconds) {
      const i = seconds < openingStops[1] ? 0 : seconds < openingStops[2] ? 1 : 2;
      return i + (seconds - openingStops[i]) / (openingStops[i + 1] - openingStops[i]);
    }

    function present() {
      const seconds = position <= 3 ? secondsAt(position) : openingEnd;
      const index = Math.round(position);
      const simple = motion.matches || !scene;
      scene?.setProgress(simple ? index : position, simple && index < 3 ? openingStops[index] : seconds);
      const fold = motion.matches ? 0 : Math.min(1, Math.max(0, (seconds - 9.47) / .29));
      frames[1].style.setProperty('--fold', String(fold));
      if (position >= 3 || simple) {
        visibleStop(index, simple || Math.abs(position - index) < .24);
        return;
      }
      if (seconds < .28) visibleStop(0);
      else if (seconds < 3.85) visibleStop(1, seconds < 1.68);
      else if (seconds < 12.55) visibleStop(2, seconds >= 4.41 && seconds < 9.76);
      else visibleStop(3);
    }

    root.classList.add('scrubbing');

    function visibleStop(index, reveal = true) {
      const panelStop = reveal ? Math.max(1, index) : -1;
      if (activePanel !== panelStop) {
        activePanel = panelStop;
        frames.forEach(panel => {
          const shown = Number(panel.dataset.stop) === activePanel;
          panel.classList.toggle('on', shown);
          panel.inert = !shown;
          panel.setAttribute('aria-hidden', String(!shown));
        });
      }
      if (index === current) return;
      current = index;
      body.dataset.chapter = chapters[index];
      body.dataset.shot = shots[index];
      rail.forEach((link, railIndex) => {
        if (link.hash === '#' + chapters[index]) {
          link.setAttribute('aria-current', 'location');
          link.parentElement.style.setProperty('--rail-index', railIndex);
        }
        else link.removeAttribute('aria-current');
      });
      if (ambient) {
        const base = [55, 52, 49, 58.3, 65.4, 55, 61.7, 52][index];
        ambient.tones.forEach((voice, note) => {
          voice.frequency.setTargetAtTime(base * [1, 1.5, 2.01][note], ambient.context.currentTime, .58);
        });
      }
    }

    function draw(now) {
      const elapsed = Math.max(0, now - last);
      last = Math.max(now, last);
      if (playback && !motion.matches) {
        const end = secondsAt(target);
        const next = secondsAt(position) + playback * elapsed / 1000;
        if (playback > 0 ? next >= end : next <= end) {
          position = target;
          playback = 0;
        } else {
          position = positionAt(next);
        }
      } else if (crossing && !motion.matches) {
        crossing.elapsed += Math.min(120, elapsed);
        const t = Math.min(1, crossing.elapsed / crossing.duration);
        position = crossing.from + (target - crossing.from) * t * t * (3 - 2*t);
        if (t === 1) crossing = undefined;
      } else {
        playback = 0;
        position = motion.matches ? target : position + (target - position) * (1 - Math.exp(-elapsed / 185));
      }
      if (!playback && !crossing && Math.abs(target - position) < .001) position = target;
      present();
      tick = !playback && position === target ? undefined : requestAnimationFrame(draw);
    }

    function go(value, playFullLength = false) {
      playback = 0;
      target = Math.max(0, Math.min(shots.length - 1, value));
      crossing = undefined;
      const distance = Math.abs(target - position);
      if (scene && !motion.matches && position <= 3 && target <= 3 && distance > 0) {
        const remaining = secondsAt(target) - secondsAt(position);
        // Direct links traverse the same camera track, with a shorter trip to their stop.
        playback = Math.sign(remaining) * (playFullLength ? 1 : Math.max(1, Math.abs(remaining) / 2.8));
      } else if (scene && !motion.matches && Number.isInteger(target) && Math.min(position, target) >= 3 &&
          distance > .001 && distance <= 1) {
        const duration = Math.max(position,target) > 6 ? 3350 : 1450;
        crossing = { from: position, elapsed: 0, duration: duration * distance };
      }
      if (playback || tick === undefined) last = performance.now();
      if (tick === undefined) tick = requestAnimationFrame(draw);
    }

    function travel(direction) {
      if (!direction || motion.matches || !scene) return false;
      if (!playback && !(direction > 0 && position < 3 && target < 3) &&
          !(direction < 0 && position > 0 && position <= 3 && target <= 3)) return false;
      const destination = direction > 0 ? 3 : 0;
      if (playback !== direction || target !== destination) go(destination, true);
      return true;
    }

    document.addEventListener('visibilitychange', () => { last = performance.now(); });
    present();

    document.addEventListener('click', event => {
      const link = event.target.closest('a[href^="#"]');
      if (!link || !targets.has(link.hash) || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
      event.preventDefault();
      const shore = link.hasAttribute('data-shore');
      const destination = shore ? location.pathname + location.search : link.hash;
      if (shore ? location.hash : location.hash !== link.hash) history.pushState(null, '', destination);
      go(shore ? 0 : targets.get(link.hash));
    });

    window.addEventListener('hashchange', () => go(targets.get(location.hash) || 0));
    let lastWheel = -Infinity;
    let wheelDirection = 0;
    function scrollableGallery(target) {
      const gallery = target.closest?.('.work-links');
      return gallery && gallery.scrollHeight > gallery.clientHeight + 1 ? gallery : null;
    }
    window.addEventListener('wheel', event => {
      if (document.querySelector('dialog[open]') || menu?.open || event.ctrlKey || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
      const direction = Math.sign(event.deltaY);
      if (!direction) return;
      const now = performance.now();
      const newGesture = direction !== wheelDirection || now - lastWheel > 190;
      lastWheel = now;
      wheelDirection = direction;
      const gallery = scrollableGallery(event.target);
      if (gallery && (direction < 0 ? gallery.scrollTop > 1 : gallery.scrollTop + gallery.clientHeight < gallery.scrollHeight - 1)) return;
      event.preventDefault();
      if (!newGesture || travel(direction)) return;
      go(Math.round(target) + direction);
    }, { passive: false });

    window.addEventListener('touchstart', event => {
      touchStartedOpening = false;
      touchY = !document.querySelector('dialog[open]') && !menu?.open && !scrollableGallery(event.target) &&
        event.touches.length === 1 ? event.touches[0].clientY : undefined;
    }, { passive: true });
    window.addEventListener('touchmove', event => {
      if (touchY === undefined || event.touches.length !== 1) return;
      const nextY = event.touches[0].clientY;
      if (Math.abs(touchY - nextY) > 3) {
        event.preventDefault();
        const delta = touchY - nextY;
        if (travel(Math.sign(delta))) touchStartedOpening = true;
        else if (!touchStartedOpening) go(target + delta / 170);
        touchY = nextY;
      }
    }, { passive: false });
    window.addEventListener('touchend', () => {
      if (!touchStartedOpening && touchY !== undefined && Math.abs(target - Math.round(target)) > .001) go(Math.round(target));
      touchY = undefined;
    }, { passive: true });

    window.addEventListener('keydown', event => {
      if (document.querySelector('dialog[open]') || menu?.open || event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.target.closest?.('input, textarea, select, [contenteditable]')) return;
      if (scrollableGallery(event.target)) return;
      const options = { ArrowDown: Math.floor(target) + 1, ArrowUp: Math.ceil(target) - 1,
        PageDown: Math.floor(target) + 1, PageUp: Math.ceil(target) - 1,
        Home: 0, End: shots.length - 1 };
      if (event.key === ' ' && !event.target.closest?.('a, button, summary')) {
        options[' '] = Math.round(target) + (event.shiftKey ? -1 : 1);
      }
      if (!Object.hasOwn(options, event.key)) return;
      event.preventDefault();
      if (!['Home', 'End'].includes(event.key) && travel(options[event.key] > target ? 1 : -1)) return;
      go(options[event.key]);
    });

    window.addEventListener('pointermove', event => {
      if (event.pointerType !== 'mouse' || intro?.open) return;
      root.style.setProperty('--pointer-x', event.clientX + 'px');
      root.style.setProperty('--pointer-y', event.clientY + 'px');
      root.classList.add('pointer-visible');
      root.classList.toggle('pointer-link', !!event.target.closest?.('a, button, summary'));
    }, { passive: true });
    document.addEventListener('pointerleave', () => root.classList.remove('pointer-visible'));
  }

  for (const canvas of document.querySelectorAll('.detail-model[data-scene]')) {
    const group = window.ResumeScene?.create(canvas, { detail: true, start: Number(canvas.dataset.scene) });
    const container = canvas.parentElement;
    let start;
    if (!group || !container) continue;
    container.removeAttribute('aria-hidden');
    canvas.setAttribute('aria-hidden', 'true');
    canvas.addEventListener('pointerdown', event => {
      start = event.clientX;
      canvas.setPointerCapture(event.pointerId);
    });
    canvas.addEventListener('pointermove', event => {
      if (start === undefined) return;
      group.rotate((event.clientX - start) * .009);
      start = event.clientX;
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      canvas.addEventListener(type, () => { start = undefined; });
    }
  }

  if (menu) {
    const toggle = menu.querySelector('summary');

    menu.querySelector('nav').addEventListener('click', event => {
      if (event.target.closest('a')) {
        menu.open = false;
        toggle.focus({ preventScroll: true });
      }
    });

    document.addEventListener('pointerdown', event => {
      if (menu.open && !menu.contains(event.target)) menu.open = false;
    });

    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && menu.open) {
        menu.open = false;
        toggle.focus({ preventScroll: true });
      }
    });
  }

  const imageDialog = document.querySelector('.image-dialog');

  if (imageDialog?.showModal) {
    const image = imageDialog.querySelector('img');

    document.querySelectorAll('.image-link').forEach(link => {
      link.addEventListener('click', event => {
        if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        image.src = link.href;
        image.alt = link.querySelector('img').alt;
        imageDialog.showModal();
      });
    });

    imageDialog.addEventListener('click', event => {
      if (event.target !== imageDialog) return;
      const { left, top, right, bottom } = imageDialog.getBoundingClientRect();
      if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) imageDialog.close();
    });

    imageDialog.addEventListener('close', () => image.removeAttribute('src'));
  }
})();
