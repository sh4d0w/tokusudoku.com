/**
 * Optical Cinema Motion & Scroll Choreography Controller
 * Zero dependencies · Zero layout reflows during scroll · Full cleanup via destroy()
 */
export function initMotionEffects(userConfig = {}) {
  const config = {
    root: document,
    dialStep: 158,            // Must match CSS --ds-dial-step
    veilMaxOpacity: 0.86,     // Lower to ~0.22 for Light Mode design systems
    recedeScale: 0.06,        // Receding slide scales 1 -> (1 - recedeScale)
    recedeY: 26,              // Receding slide drifts upward in px
    heroPresets: null,        // Optional { [key]: { deg?: number, telemetry?: string } }
    defaultPreset: null,      // Optional initial preset key
    scrambleText: null,       // Defaults to textContent of [data-sha-hash]
    scrambleCharset: '0123456789abcdef',
    beamStatusFormatter: null,// Optional (pct: number) => string
    rulerRange: {
      min: 215,
      span: 60,
      format: (v) => `${v}° ${v < 203 ? 'S' : v < 248 ? 'SW' : 'W'}(T)`,
    },
    ...userConfig,
  };

  const doc = config.root;
  const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = window.matchMedia('(pointer: fine)').matches;
  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
  const cleanups = [];
  const on = (el, type, fn, opts) => {
    if (!el) return;
    el.addEventListener(type, fn, opts);
    cleanups.push(() => el.removeEventListener(type, fn, opts));
  };

  /* ------------------------------------------------------------------------
     1. Hero Mode Switcher + Iris Flash + 3D Metallic Specular Tilt
     ------------------------------------------------------------------------ */
  const heroDevice = doc.querySelector('[data-hero-device]');
  const tiltStage = doc.querySelector('[data-tilt-stage]');
  const ptFlash = doc.querySelector('[data-pt-flash]');
  const lsPhotos = [...doc.querySelectorAll('[data-ls-photo]')];
  const presetBtns = [...doc.querySelectorAll('[data-preset-btn]')];
  const heroTelemetry = doc.querySelector('[data-hero-telemetry]');
  const teleNeedle = doc.querySelector('[data-tele-needle]');

  function fireIris() {
    if (!ptFlash || prefersReduced) return;
    ptFlash.classList.remove('is-firing');
    void ptFlash.offsetWidth;
    ptFlash.classList.add('is-firing');
  }

  function renderHeroPreset(key, flash = true) {
    if (!heroDevice || !key) return;
    if (flash && !prefersReduced) fireIris();
    lsPhotos.forEach((img) => {
      const current = img.dataset.lsPhoto === key;
      img.classList.toggle('is-active', current);
      img.setAttribute('aria-hidden', String(!current));
    });
    const main = lsPhotos.find((img) => img.dataset.lsPhoto === key);
    const coach = lsPhotos[0];
    for (const wing of doc.querySelectorAll('.is-wing img')) {
      wing.dataset.original ??= wing.getAttribute('src');
      const path = wing.dataset.original === main?.getAttribute('src')
        ? coach.getAttribute('src') : wing.dataset.original;
      if (path !== wing.getAttribute('src')) wing.setAttribute('src', path);
    }
    presetBtns.forEach((b) => {
      b.classList.toggle('is-active', b.dataset.presetBtn === key);
      b.setAttribute('aria-pressed', String(b.dataset.presetBtn === key));
    });
    const meta = config.heroPresets?.[key];
    if (meta) {
      if (heroTelemetry && meta.telemetry != null) heroTelemetry.textContent = meta.telemetry;
      if (teleNeedle && meta.deg != null) teleNeedle.style.transform = `rotate(${meta.deg}deg)`;
    }
  }

  if (heroDevice && presetBtns.length) {
    const initialKey = config.defaultPreset || presetBtns[0].dataset.presetBtn;
    renderHeroPreset(initialKey, false);
    presetBtns.forEach((btn) => {
      on(btn, 'click', () => renderHeroPreset(btn.dataset.presetBtn, true));
    });

    if (tiltStage && !prefersReduced && finePointer) {
      on(tiltStage, 'pointermove', (e) => {
        const r = heroDevice.getBoundingClientRect();
        const nx = clamp((e.clientX - r.left) / r.width, 0, 1);
        const ny = clamp((e.clientY - r.top) / r.height, 0, 1);
        heroDevice.style.setProperty('--gx', `${(nx * 100).toFixed(1)}%`);
        heroDevice.style.setProperty('--gy', `${(ny * 100).toFixed(1)}%`);
        heroDevice.style.transform = `rotateX(${(-(ny - 0.5) * 6).toFixed(2)}deg) rotateY(${((nx - 0.5) * 7).toFixed(2)}deg)`;
      });
      on(tiltStage, 'pointerleave', () => {
        heroDevice.style.transform = 'rotateX(0deg) rotateY(0deg)';
      });
    }
  }

  /* ------------------------------------------------------------------------
     2. Interactive Showcase Card Inspector (3-Column Spec Bar)
     ------------------------------------------------------------------------ */
  const cartridges = [...doc.querySelectorAll('[data-cart-info]')];
  const ciName = doc.querySelector('[data-ci-name]');
  const ciFields = doc.querySelector('[data-ci-fields]');
  const ciUse = doc.querySelector('[data-ci-use]');

  cartridges.forEach((btn) => {
    const activate = () => {
      cartridges.forEach((c) => {
        c.classList.remove('is-selected');
        c.setAttribute('aria-pressed', String(c === btn));
      });
      btn.classList.add('is-selected');
      const raw = btn.dataset.cartInfo || '';
      const [title, desc] = raw.split(' — ');
      const topRight = btn.querySelector('.cart-top span:last-child')?.textContent || '';
      const footLeft = btn.querySelector('.cart-foot span:first-child')?.textContent || '';
      if (ciName) ciName.textContent = title.replace(' (', ' · ').replace(')', '');
      if (ciFields) ciFields.textContent = [topRight, footLeft].filter(Boolean).join(' · ');
      if (ciUse) ciUse.textContent = desc || raw;
    };
    on(btn, 'click', activate);
    on(btn, 'focus', activate);
    if (finePointer) on(btn, 'mouseenter', activate);
  });

  /* ------------------------------------------------------------------------
     3. Bulletproof Reveal Observer (Backed by Static-Top Scroll Fallback)
     ------------------------------------------------------------------------ */
  const reveals = [...doc.querySelectorAll('.s-reveal')];
  if (prefersReduced) {
    reveals.forEach((el) => el.classList.add('is-in'));
  } else if (reveals.length) {
    const revObs = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) {
            e.target.classList.add('is-in');
            revObs.unobserve(e.target);
          }
        }
      },
      { threshold: 0.01, rootMargin: '0px 0px 40px 0px' }
    );
    reveals.forEach((el) => revObs.observe(el));
    cleanups.push(() => revObs.disconnect());
  }

  /* ------------------------------------------------------------------------
     4. Interactive Diagonal Laser Beam Comparator
     ------------------------------------------------------------------------ */
  const slideFrame = doc.querySelector('[data-slide-frame]');
  const slideRange = doc.querySelector('[data-slide-range]');
  const slideStatus = doc.querySelector('[data-slide-status]');
  let beamUserControlled = false;
  let currentBeam = 54;

  function setBeam(pct) {
    const v = clamp(pct, 12, 88);
    currentBeam = v;
    if (slideFrame) {
      const w = metrics.slide?.width || 680;
      slideFrame.style.setProperty('--beam-x', `${v.toFixed(1)}%`);
      slideFrame.style.setProperty('--beam-px', `${((v / 100) * w).toFixed(1)}px`);
    }
    if (slideRange) slideRange.value = String(Math.round(v));
    if (slideStatus && config.beamStatusFormatter) {
      const nextStatus = config.beamStatusFormatter(v);
      if (slideStatus.textContent !== nextStatus) slideStatus.textContent = nextStatus;
    }
  }

  if (slideRange && slideFrame) {
    on(slideRange, 'input', (e) => {
      beamUserControlled = true;
      setBeam(Number(e.target.value));
    });
  }

  /* ------------------------------------------------------------------------
     5. Character-Lock Scramble + SVG Stroke-Draw Animation (+ Click Replay)
     ------------------------------------------------------------------------ */
  const shaEl = doc.querySelector('[data-sha-hash]');
  const liveSig = doc.querySelector('[data-live-sig]');
  const resignBtn = doc.querySelector('[data-resign-btn]');
  const finalScramble = config.scrambleText || shaEl?.textContent?.trim() || '';
  let shaTriggered = false;
  let shaInterval = null;

  if (liveSig) {
    // Auto-compute exact SVG stroke length so any custom path draws 0% -> 100%
    if (typeof liveSig.getTotalLength === 'function') {
      const len = Math.ceil(liveSig.getTotalLength());
      if (len > 0) liveSig.style.setProperty('--sig-len', String(len));
    }
    if (!prefersReduced) liveSig.classList.add('is-armed');
  }

  function triggerVerificationEffects(force = false) {
    if (shaTriggered && !force) return;
    shaTriggered = true;

    if (liveSig) {
      if (force && !prefersReduced) {
        liveSig.classList.remove('is-drawn');
        void liveSig.getBoundingClientRect();
      }
      liveSig.classList.add('is-drawn');
    }
    if (!shaEl || !finalScramble || prefersReduced) return;

    window.clearInterval(shaInterval);
    const chars = config.scrambleCharset;
    let frame = 0;
    const total = 18;
    shaInterval = window.setInterval(() => {
      frame += 1;
      const locked = Math.floor((frame / total) * finalScramble.length);
      let out = '';
      for (let i = 0; i < finalScramble.length; i++) {
        const ch = finalScramble[i];
        if (ch === '…' || ch === ' ' || ch === '-' || i < locked) {
          out += ch;
        } else {
          out += chars[Math.floor(Math.random() * chars.length)];
        }
      }
      shaEl.textContent = out;
      if (frame >= total) {
        shaEl.textContent = finalScramble;
        window.clearInterval(shaInterval);
      }
    }, 34);
  }

  cleanups.push(() => window.clearInterval(shaInterval));
  if (resignBtn) on(resignBtn, 'click', () => triggerVerificationEffects(true));

  /* ------------------------------------------------------------------------
     6. Volumetric Climax 3D Object Pointer Tilt
     ------------------------------------------------------------------------ */
  const unboxTilt = doc.querySelector('[data-unbox-tilt]');
  const unboxImg = doc.querySelector('[data-unbox-img]');
  if (unboxTilt && unboxImg && !prefersReduced && finePointer) {
    on(unboxTilt, 'pointermove', (e) => {
      const r = unboxTilt.getBoundingClientRect();
      const nx = (e.clientX - r.left) / r.width - 0.5;
      const ny = (e.clientY - r.top) / r.height - 0.5;
      unboxImg.style.transform = `translateY(-6px) rotateX(${(-ny * 14).toFixed(1)}deg) rotateY(${(nx * 14).toFixed(1)}deg)`;
    });
    on(unboxTilt, 'pointerleave', () => {
      unboxImg.style.transform = 'translateY(0) rotateX(0deg) rotateY(0deg)';
    });
  }

  /* ------------------------------------------------------------------------
     7. Zero-Reflow Stacking-Curtain Engine & Continuous Chapter Focus Dial
     ------------------------------------------------------------------------ */
  const stackDeck = doc.querySelector('.stack-deck');
  const stackSlides = [...doc.querySelectorAll('[data-stack-slide]')];
  const stackInners = stackSlides.map((s) => s.querySelector('[data-stack-inner]'));
  const stackVeils = stackSlides.map((s) => s.querySelector('[data-stack-veil]'));
  const heroWingLeft = doc.querySelector('[data-hero-wing-left]');
  const heroWingRight = doc.querySelector('[data-hero-wing-right]');
  const progressHud = doc.querySelector('[data-progress-hud]');
  const tickerTrack = doc.querySelector('[data-ticker-track]');
  const tickerItems = [...doc.querySelectorAll('[data-ticker-target]')];
  const chapterSections = tickerItems
    .map((a) => doc.querySelector(a.dataset.tickerTarget))
    .filter(Boolean);
  const words = [...doc.querySelectorAll('[data-word]')];
  const instantHead = words[0]?.closest('.instant-head') || null;
  const rowTop = doc.querySelector('[data-row="top"]');
  const rowBottom = doc.querySelector('[data-row="bottom"]');
  const canistersStage = doc.querySelector('[data-canisters-stage]');
  const fanStage = doc.querySelector('[data-fan-stage]');
  const fanLeft = doc.querySelector('[data-fan-left]');
  const fanRight = doc.querySelector('[data-fan-right]');
  const compassStage = doc.querySelector('[data-compass-stage]');
  const compassTrack = doc.querySelector('[data-compass-track]');
  const compassLubber = doc.querySelector('[data-compass-lubber]');
  const twinLeft = doc.querySelector('[data-twin-left]');
  const twinRight = doc.querySelector('[data-twin-right]');
  const twinWrap = doc.querySelector('[data-twin-wrap]');
  const slideInStage = doc.querySelector('[data-slide-in]');
  const museumDrift = doc.querySelector('[data-museum-drift]');

  const metrics = {
    vh: window.innerHeight || 900,
    vw: window.innerWidth || 1440,
    slides: [],
    slideById: new Map(),
    chapterTops: [],
    revealTops: [],
    instantHead: null,
    slide: null,
    canisters: null,
    fan: null,
    compass: null,
    twin: null,
    slideIn: null,
  };

  function staticTopOf(el) {
    if (!el) return null;
    const hostSlide = el.closest('[data-stack-slide]');
    const slideIdx = hostSlide ? stackSlides.indexOf(hostSlide) : -1;
    const slideInfo = slideIdx >= 0 ? metrics.slides[slideIdx] : null;
    if (!hostSlide || !slideInfo) {
      const r = el.getBoundingClientRect();
      return { top: r.top + window.scrollY, height: r.height, width: r.width };
    }
    const er = el.getBoundingClientRect();
    const sr = hostSlide.getBoundingClientRect();
    return {
      top: slideInfo.startY + (er.top - sr.top),
      height: er.height,
      width: er.width,
    };
  }

  function measureMetrics() {
    metrics.vh = window.innerHeight || 900;
    metrics.vw = window.innerWidth || 1440;
    metrics.slides = [];
    metrics.slideById.clear();

    let cursorY = 0;
    for (let i = 0; i < stackSlides.length; i++) {
      const s = stackSlides[i];
      const prevVis = s.style.visibility;
      s.style.visibility = 'visible';
      s.style.zIndex = String(i + 1); // Dynamic z-index for any slide count
      const h = s.getBoundingClientRect().height;
      metrics.slides[i] = { startY: cursorY, height: h };

      if (s.id) metrics.slideById.set(`#${s.id}`, cursorY);
      const innerIdEl = s.querySelector('section[id]');
      if (innerIdEl) metrics.slideById.set(`#${innerIdEl.id}`, cursorY);

      // Tall slides scroll cleanly to their bottom before pinning
      if (i < stackSlides.length - 1) {
        s.style.top = h > metrics.vh ? `${Math.round(metrics.vh - h)}px` : '0px';
      }
      s.style.visibility = prevVis;
      cursorY += h;
    }

    metrics.chapterTops = chapterSections.map((sec) => {
      const id = `#${sec.id}`;
      return metrics.slideById.has(id) ? metrics.slideById.get(id) : 0;
    });
    metrics.revealTops = reveals.map((el) => staticTopOf(el)?.top ?? 0);
    metrics.instantHead = staticTopOf(instantHead);
    metrics.slide = staticTopOf(slideFrame);
    metrics.canisters = staticTopOf(canistersStage);
    metrics.fan = staticTopOf(fanStage);
    metrics.compass = staticTopOf(compassStage);
    metrics.twin = staticTopOf(twinWrap);
    metrics.slideIn = staticTopOf(slideInStage);
    setBeam(currentBeam);
  }

  // Pixel-perfect anchor jumps across sticky slides
  doc.querySelectorAll('a[href^="#"]').forEach((link) => {
    on(link, 'click', (e) => {
      const href = link.getAttribute('href');
      if (!href || href === '#') return;
      if (metrics.slideById.has(href)) {
        e.preventDefault();
        const target = doc.querySelector(href);
        target?.setAttribute('tabindex', '-1');
        // A buried section is invisible until the scroll reaches it.
        if (target) target.style.visibility = 'visible';
        target?.focus({preventScroll: true});
        history.replaceState(null, '', href);
        window.scrollTo({
          top: metrics.slideById.get(href),
          behavior: prefersReduced ? 'auto' : 'smooth',
        });
      }
    });
  });

  let lastActiveIdx = -1;
  let lastLitCount = -1;
  let lastBeamVal = -1;
  let lastRulerVal = null;
  let rafId = null;

  function updateScrollChoreography() {
    rafId = null;
    const { vh, vw, slides } = metrics;
    const sy = window.scrollY;

    // Fallback reveal check using cached static tops (0 reflows)
    for (let i = 0; i < reveals.length; i++) {
      const el = reveals[i];
      if (!el.classList.contains('is-in') && metrics.revealTops[i] - sy < vh * 0.96) {
        el.classList.add('is-in');
      }
    }

    // A. Stacking Slide Depth Recede + Veil + Buried Layer Culling
    for (let i = 0; i < stackSlides.length - 1; i++) {
      const nextStartY = slides[i + 1]?.startY;
      if (nextStartY == null) continue;
      const slideEl = stackSlides[i];
      const innerEl = stackInners[i];
      const veilEl = stackVeils[i];

      if (sy >= nextStartY + 12) {
        if (slideEl.style.visibility !== 'hidden') slideEl.style.visibility = 'hidden';
        continue;
      }
      if (slideEl.style.visibility === 'hidden') slideEl.style.visibility = 'visible';

      const coverProg = clamp((sy - (nextStartY - vh)) / vh, 0, 1);
      if (!prefersReduced) {
        if (coverProg > 0) {
          if (innerEl) {
            const sc = 1 - coverProg * config.recedeScale;
            const ty = -coverProg * config.recedeY;
            innerEl.style.transform = `translate3d(0, ${ty.toFixed(1)}px, 0) scale(${sc.toFixed(4)})`;
          }
          if (veilEl) veilEl.style.opacity = (coverProg * config.veilMaxOpacity).toFixed(3);
          if (i === 0 && heroWingLeft && heroWingRight && vw > 960) {
            const spread = 86 + coverProg * 22;
            const rot = 6 + coverProg * 4;
            heroWingLeft.style.transform = `translate3d(${(-spread).toFixed(1)}%, 0, 0) scale(0.92) rotate(${(-rot).toFixed(2)}deg)`;
            heroWingRight.style.transform = `translate3d(${spread.toFixed(1)}%, 0, 0) scale(0.92) rotate(${rot.toFixed(2)}deg)`;
          }
        } else {
          if (innerEl && innerEl.style.transform) innerEl.style.transform = '';
          if (veilEl && veilEl.style.opacity !== '0') veilEl.style.opacity = '0';
          if (i === 0 && heroWingLeft && heroWingRight && vw > 960) {
            heroWingLeft.style.transform = 'translate3d(-86%, 0, 0) scale(0.92) rotate(-6deg)';
            heroWingRight.style.transform = 'translate3d(86%, 0, 0) scale(0.92) rotate(6deg)';
          }
        }
      }
    }

    // B. Bottom Rotating Chapter Focus Dial
    if (!prefersReduced && progressHud && tickerTrack && metrics.chapterTops.length) {
      const riseP = clamp((sy - 140) / 420, 0, 1);
      const riseEase = 1 - Math.pow(1 - riseP, 3);
      progressHud.style.transform = `translate3d(0, ${((1 - riseEase) * 100).toFixed(2)}%, 0)`;

      const tops = metrics.chapterTops;
      const anchorY = sy + vh * 0.35;
      let floatIdx = 0;
      if (anchorY <= tops[0]) {
        floatIdx = 0;
      } else if (anchorY >= tops[tops.length - 1]) {
        floatIdx = tops.length - 1;
      } else {
        for (let i = 0; i < tops.length - 1; i++) {
          if (anchorY >= tops[i] && anchorY <= tops[i + 1]) {
            const segSpan = Math.max(1, tops[i + 1] - tops[i]);
            floatIdx = i + (anchorY - tops[i]) / segSpan;
            break;
          }
        }
      }

      const dialX = -(floatIdx * config.dialStep);
      tickerTrack.style.transform = `translate3d(${dialX.toFixed(1)}px, 0, 0)`;

      const activeIdx = Math.round(floatIdx);
      if (activeIdx !== lastActiveIdx) {
        lastActiveIdx = activeIdx;
        tickerItems.forEach((item, idx) => item.classList.toggle('is-active', idx === activeIdx));
      }
    }

    // C. Word-by-Word Illumination
    if (words.length && metrics.instantHead) {
      const top = metrics.instantHead.top - sy;
      if (top < vh && top + metrics.instantHead.height > -vh * 0.5) {
        const prog = prefersReduced ? 1 : clamp((vh * 0.84 - top) / (vh * 0.42), 0, 1);
        const litCount = Math.round(prog * words.length);
        if (litCount !== lastLitCount) {
          lastLitCount = litCount;
          words.forEach((w, idx) => w.classList.toggle('is-lit', idx < litCount));
        }
      }
    }

    // D. Diagonal Laser Beam Scroll Auto-Sweep
    if (slideFrame && metrics.slide && !beamUserControlled) {
      if (prefersReduced) {
        if (lastBeamVal !== 28) {
          lastBeamVal = 28;
          setBeam(28);
        }
      } else {
        const top = metrics.slide.top - sy;
        if (top < vh && top + metrics.slide.height > 0) {
          const prog = clamp((vh * 0.92 - top) / (vh * 0.72), 0, 1);
          const next = Math.round((74 - prog * 46) * 2) / 2;
          if (next !== lastBeamVal) {
            lastBeamVal = next;
            setBeam(next);
          }
        }
      }
    }

    // E. Counter-Scrolling Showcase Rows
    if (metrics.canisters && rowTop && rowBottom && !prefersReduced) {
      const top = metrics.canisters.top - sy;
      if (top < vh && top + metrics.canisters.height > 0) {
        const prog = clamp((vh - top) / (vh + metrics.canisters.height), 0, 1);
        const shift = (prog - 0.5) * 220;
        rowTop.style.transform = `translate3d(${shift.toFixed(1)}px, 0, 0)`;
        rowBottom.style.transform = `translate3d(${(-shift).toFixed(1)}px, 0, 0)`;
      }
    }

    // F. Scroll-Fanned 3D Hardware Trio (Desktop)
    if (metrics.fan && fanLeft && fanRight && !prefersReduced && vw > 960) {
      const top = metrics.fan.top - sy;
      if (top < vh && top + metrics.fan.height > 0) {
        const prog = clamp((vh * 0.92 - top) / (vh * 0.58), 0, 1);
        const eased = 1 - Math.pow(1 - prog, 3);
        const tuck = (1 - eased) * 26;
        const scale = 0.92 + eased * 0.08;
        const rot = (1 - eased) * 4;
        fanLeft.style.transform = `translate3d(${tuck.toFixed(1)}%, 0, 0) scale(${scale.toFixed(3)}) rotate(${(-rot).toFixed(2)}deg)`;
        fanRight.style.transform = `translate3d(${(-tuck).toFixed(1)}%, 0, 0) scale(${scale.toFixed(3)}) rotate(${rot.toFixed(2)}deg)`;
      }
    }

    // F2. Scroll-Panned Live Metric Ruler Tape
    if (metrics.compass && compassTrack && !prefersReduced) {
      const top = metrics.compass.top - sy;
      if (top < vh && top + metrics.compass.height > 0) {
        const prog = clamp((vh - top) / (vh + metrics.compass.height), 0, 1);
        const shift = (0.5 - prog) * 180;
        compassTrack.style.transform = `translate3d(${shift.toFixed(1)}px, 0, 0)`;
        if (compassLubber && config.rulerRange) {
          const val = Math.round(config.rulerRange.min + prog * config.rulerRange.span);
          if (val !== lastRulerVal) {
            lastRulerVal = val;
            compassLubber.textContent = config.rulerRange.format(val);
          }
        }
      }
    }

    // G. Twin Devices Opposite Depth Parallax
    if (metrics.twin && twinLeft && twinRight && !prefersReduced) {
      const top = metrics.twin.top - sy;
      if (top < vh && top + metrics.twin.height > 0) {
        const prog = clamp((vh - top) / (vh + metrics.twin.height), 0, 1);
        twinLeft.style.transform = `translate3d(6%, ${(48 - prog * 34).toFixed(1)}px, 0)`;
        twinRight.style.transform = `translate3d(-6%, ${(-12 + prog * 20).toFixed(1)}px, 0)`;
      }
    }

    // H. Horizontal Slide-In Stage + Parallax Artifact + Verification Trigger
    if (metrics.slideIn && slideInStage) {
      const top = metrics.slideIn.top - sy;
      if (top < vh * 0.72) triggerVerificationEffects();
      if (!prefersReduced && top < vh && top + metrics.slideIn.height > 0) {
        const prog = clamp((vh * 0.95 - top) / (vh * 0.58), 0, 1);
        const eased = 1 - Math.pow(1 - prog, 3);
        slideInStage.style.transform = `translate3d(${((1 - eased) * 32).toFixed(2)}%, 0, 0)`;
        if (museumDrift) {
          const drift = (prog - 0.5) * -28;
          museumDrift.style.transform = `translate3d(0, ${drift.toFixed(1)}px, 0) rotate(4.5deg)`;
        }
      }
    }
  }

  function scheduleTick() {
    if (!rafId) rafId = window.requestAnimationFrame(updateScrollChoreography);
  }

  let resizeTimer = null;
  function scheduleRemeasure() {
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => {
      measureMetrics();
      lastActiveIdx = -1;
      scheduleTick();
    }, 120);
  }

  on(window, 'scroll', scheduleTick, { passive: true });
  on(window, 'resize', scheduleRemeasure, { passive: true });
  on(window, 'load', () => {
    measureMetrics();
    scheduleTick();
  });

  if (typeof ResizeObserver !== 'undefined' && stackDeck) {
    const ro = new ResizeObserver(scheduleRemeasure);
    ro.observe(stackDeck);
    cleanups.push(() => ro.disconnect());
  }

  if (document.fonts?.ready) {
    document.fonts.ready.then(() => {
      measureMetrics();
      scheduleTick();
    });
  }

  /* ------------------------------------------------------------------------
     8. One-Click Copy Micro-Feedback
     ------------------------------------------------------------------------ */
  doc.querySelectorAll('[data-copy-email]').forEach((copyBtn) => {
    const orig = copyBtn.textContent;
    let timer = null;
    on(copyBtn, 'click', async () => {
      const value = copyBtn.dataset.copyEmail;
      try {
        await navigator.clipboard.writeText(value);
        copyBtn.textContent = `✓ Copied ${value}`;
      } catch {
        copyBtn.textContent = value;
      }
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        copyBtn.textContent = orig;
      }, 2200);
    });
    cleanups.push(() => window.clearTimeout(timer));
  });

  measureMetrics();
  if (metrics.slideById.has(location.hash)) {
    window.scrollTo({top: metrics.slideById.get(location.hash), behavior: 'instant'});
  }
  scheduleTick();

  return {
    remeasure() {
      measureMetrics();
      scheduleTick();
    },
    destroy() {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.clearTimeout(resizeTimer);
      cleanups.forEach((fn) => fn());
    },
  };
}
