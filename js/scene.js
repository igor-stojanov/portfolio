/* Particle scene for the redesign.
   Every [data-stage] section owns one particle shape. Scrolling between two
   sections morphs the particles from one shape, through a loose cloud, into the next.
   A classic script (not a module) so the page also works when opened from disk;
   Three.js is pulled in with a dynamic import. */
(function () {
  'use strict';

  const THREE_URL = 'https://cdn.jsdelivr.net/npm/three@0.187.0/build/three.module.min.js';
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const wideQuery = window.matchMedia('(min-width: 1100px)');

  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;

  const stages = [...document.querySelectorAll('[data-stage]')];
  const chapterLinks = [...document.querySelectorAll('[data-chapter]')];

  /* ---------- Interface (works without WebGL) ---------- */

  document.querySelectorAll('[data-open]').forEach((button) => {
    const dialog = document.getElementById(button.dataset.open);
    button.addEventListener('click', () => dialog.showModal());
  });
  document.querySelectorAll('dialog [data-close]').forEach((button) => {
    button.addEventListener('click', () => button.closest('dialog').close());
  });

  const GLYPHS = 'ABCDEFGHJKLMNPQRSTUVWXYZ0123456789/_';
  // Plays once per visit. Screen readers get the real text, not the scramble.
  function decode(el) {
    if (el.dataset.decoded) return;
    el.dataset.decoded = '1';
    const text = el.textContent;
    el.textContent = '';
    el.appendChild(document.createElement('span')).className = 'sr-only';
    el.firstChild.textContent = text;
    const visual = el.appendChild(document.createElement('span'));
    visual.setAttribute('aria-hidden', 'true');
    const start = performance.now();
    (function frame(now) {
      const t = clamp((now - start) / 700);
      const solved = Math.floor(t * text.length);
      visual.textContent = [...text]
        .map((c, i) => (i < solved || c === ' ' ? c : GLYPHS[Math.floor(Math.random() * GLYPHS.length)]))
        .join('');
      if (t < 1) requestAnimationFrame(frame);
      else el.textContent = text;
    })(start);
  }

  // Scroll position -> stage number. A stage is fully formed while its section
  // fills the screen; between sections the number runs from one stage to the next.
  let keys = [];
  function measure() {
    const vh = window.innerHeight;
    keys = [];
    stages.forEach((el, i) => {
      const start = i === 0 ? 0 : el.offsetTop - vh * 0.25;
      const end = Math.max(start, el.offsetTop + el.offsetHeight - vh * 0.75);
      keys.push([start, i], [end, i]);
    });
  }
  function stageAt(y) {
    if (!keys.length || y <= keys[0][0]) return 0;
    for (let i = 1; i < keys.length; i++) {
      const [s1, m1] = keys[i];
      if (y <= s1) {
        const [s0, m0] = keys[i - 1];
        return s1 === s0 ? m1 : m0 + ((m1 - m0) * (y - s0)) / (s1 - s0);
      }
    }
    return keys[keys.length - 1][1];
  }

  const LOOP = [0, 1, 2, 0, 1, 2, 0, 1, 2, 3]; // think, search, observe ... answer

  const huds = stages
    .map((el, i) => {
      const hud = el.querySelector('.hud');
      if (!hud) return null;
      const list = el.querySelector('[data-steps]');
      // Keyboard focus on a faded interface brings its section into view.
      hud.addEventListener('focusin', () => {
        if (parseFloat(hud.style.opacity || '1') < 0.5) window.scrollTo({ top: el.offsetTop, behavior: 'instant' });
      });
      return {
        el,
        i,
        hud,
        shown: false,
        mode: list ? list.dataset.steps : null,
        steps: list ? [...list.children] : [],
        counter: el.querySelector('[data-iteration]')
      };
    })
    .filter(Boolean);

  function updateSteps(h, inside) {
    if (h.mode === 'pipeline') {
      const current = Math.min(h.steps.length - 1, Math.floor(inside * h.steps.length));
      h.steps.forEach((li, i) => {
        li.classList.toggle('is-done', i < current);
        li.classList.toggle('is-current', i === current);
      });
    } else if (h.mode === 'loop') {
      const index = Math.min(LOOP.length - 1, Math.floor(inside * LOOP.length));
      h.steps.forEach((li, i) => li.classList.toggle('is-current', i === LOOP[index]));
      if (h.counter) h.counter.textContent = Math.min(3, Math.floor(index / 3) + 1);
    }
  }

  // In reading sections, the item nearest the reading line is the one its
  // shape highlights (data-focus = index of the node in that shape).
  const focusGroups = stages.map((el) => [...el.querySelectorAll('[data-focus]')]);
  const focusByStage = stages.map(() => -1);
  function updateFocus() {
    const line = window.innerHeight * 0.42;
    focusGroups.forEach((items, i) => {
      if (!items.length) return;
      let best = null;
      let bestDistance = Infinity;
      if (Math.abs(target - i) < 0.6) {
        items.forEach((item) => {
          const r = item.getBoundingClientRect();
          const distance = r.top > line ? r.top - line : r.bottom < line ? line - r.bottom : 0;
          if (distance < bestDistance) {
            bestDistance = distance;
            best = item;
          }
        });
      }
      items.forEach((item) => item.classList.toggle('is-focus', item === best));
      focusByStage[i] = best ? Number(best.dataset.focus) : -1;
    });
  }

  let target = 0;
  function onScroll() {
    const y = window.scrollY;
    const vh = window.innerHeight;
    target = stageAt(y);

    huds.forEach((h) => {
      const shown = clamp(1 - Math.abs(target - h.i) * 3.2);
      h.hud.style.opacity = shown;
      if (shown > 0.35 && !h.shown) {
        h.shown = true;
        if (!reduceMotion) h.hud.querySelectorAll('[data-decode]').forEach(decode);
      }
      if (h.mode) updateSteps(h, clamp((y - h.el.offsetTop) / (h.el.offsetHeight - vh)));
    });

    updateFocus();

    const current = Math.round(target);
    chapterLinks.forEach((a) => {
      if (Number(a.dataset.chapter) === current) a.setAttribute('aria-current', 'location');
      else a.removeAttribute('aria-current');
    });
  }

  function relayout() {
    measure();
    onScroll();
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', relayout);
  new ResizeObserver(relayout).observe(document.body);
  relayout();

  /* ---------- Shape helpers ---------- */

  function seeded(seed) {
    return function () {
      seed |= 0;
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function onSphere(rand, radius) {
    const z = rand() * 2 - 1;
    const a = rand() * Math.PI * 2;
    const s = Math.sqrt(1 - z * z);
    return [Math.cos(a) * s * radius, Math.sin(a) * s * radius, z * radius];
  }

  const gauss = (rand) => Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand());
  const add = (a, b) => a.map((v, d) => v + b[d]);

  // A hollow sphere of particles with a few bright ones inside.
  function ball(rand, center, r, innerShare = 0.22) {
    const inner = rand() < innerShare;
    const radius = r * (inner ? Math.cbrt(rand()) * 0.55 : 0.88 + rand() * 0.14);
    return { p: add(center, onSphere(rand, radius)), inner };
  }

  function along(rand, a, b, jitter) {
    const f = rand();
    const j = onSphere(rand, rand() * jitter);
    return [0, 1, 2].map((d) => a[d] + (b[d] - a[d]) * f + j[d]);
  }

  const ambient = (rand) => [(rand() - 0.5) * 18, (rand() - 0.5) * 11, (rand() - 0.5) * 8 - 1];

  function pickBy(rand, list, weight) {
    let x = rand() * list.reduce((sum, item) => sum + weight(item), 0);
    for (const item of list) {
      x -= weight(item);
      if (x <= 0) return item;
    }
    return list[list.length - 1];
  }

  // tone: 0 = ink, 1 = white, 0.7 = pale haze
  function emptyShape(count) {
    return { pos: new Float32Array(count * 3), tone: new Float32Array(count), labels: [], glows: [], lines: [], paths: [] };
  }

  /* ---------- 0. Agent graph ---------- */

  const NODES = [
    { name: 'query', p: [-4.5, 0.3, 0.4], r: 0.34 },
    { name: 'planner', p: [-2.4, 1.7, -0.6], r: 0.52, href: '#researchagent' },
    { name: 'LLM', p: [0.0, 0.1, 0.2], r: 1.15 },
    { name: 'retriever', p: [-2.1, -1.5, 0.8], r: 0.5, href: '#docchat' },
    { name: 'vector store', p: [0.5, -2.5, -0.7], r: 0.56, href: '#docchat' },
    { name: 'tools', p: [2.5, 1.7, 0.3], r: 0.5, href: '#researchagent' },
    { name: 'memory', p: [0.5, 2.5, -1.2], r: 0.4 },
    { name: 'guardrails', p: [2.6, -1.4, 0.9], r: 0.42 },
    { name: 'answer', p: [4.5, -0.1, -0.2], r: 0.34 }
  ];
  const EDGES = [[0, 1], [0, 3], [1, 2], [1, 6], [1, 5], [3, 4], [3, 2], [4, 2], [6, 2], [5, 2], [2, 7], [7, 8], [5, 8]];

  // On tall screens the graph turns so that it flows from top to bottom.
  const orient = (p, portrait) => (portrait ? [p[1] * 0.82, -p[0], p[2]] : p);

  function buildNet(count, portrait) {
    const rand = seeded(7);
    const s = emptyShape(count);
    const nodes = NODES.map((n) => ({ ...n, p: orient(n.p, portrait) }));
    for (let i = 0; i < count; i++) {
      const where = rand();
      let p;
      let t;
      if (where < 0.62) {
        const n = pickBy(rand, nodes, (x) => x.r * x.r);
        const b = ball(rand, n.p, n.r);
        p = b.p;
        t = b.inner ? 1 : rand() < 0.12 ? 0.8 : 0;
      } else if (where < 0.9) {
        const [a, c] = EDGES[Math.floor(rand() * EDGES.length)];
        p = along(rand, nodes[a].p, nodes[c].p, 0.14 * rand());
        t = rand() < 0.2 ? 1 : 0.1;
      } else {
        p = ambient(rand);
        t = 0.7;
      }
      s.pos.set(p, i * 3);
      s.tone[i] = t;
    }
    s.labels = nodes.map((n) => ({ text: n.name, p: n.p, dx: n.r * 1.12, href: n.href }));
    s.glows = nodes.map((n, i) => ({ p: n.p, s: n.r * 4.2, o: i === 2 ? 0.95 : 0.6 }));
    s.lines = EDGES.map(([a, b]) => [nodes[a].p, nodes[b].p]);
    s.paths = s.lines.map((pts) => ({ pts, n: 2 }));
    return s;
  }

  /* ---------- 1. Page stack with one cited page ---------- */

  function buildDoc(count, portrait) {
    const rand = seeded(11);
    const s = emptyShape(count);
    const PAGES = 9;
    const CITED = 6;
    const W = 3.2;
    const H = 4.4;
    const yaw = -0.98;
    const pitch = 0.2;

    // The cited page slides out of the stack, towards the reader.
    function place(page, u, v) {
      let x = u * W;
      let y = v * H;
      let z = (page - (PAGES - 1) / 2) * 0.6;
      if (page === CITED) {
        z += 1.5;
        if (portrait) y += 0.5;
        else x += 0.5;
      }
      const px = x * Math.cos(yaw) + z * Math.sin(yaw);
      const pz = -x * Math.sin(yaw) + z * Math.cos(yaw);
      return [px, y * Math.cos(pitch) - pz * Math.sin(pitch), y * Math.sin(pitch) + pz * Math.cos(pitch)];
    }

    // Line lengths are fixed per page so rows of dots read as text.
    const lineEnds = Array.from({ length: PAGES }, () =>
      Array.from({ length: 17 }, (_, i) => (i % 6 === 5 ? -0.05 + rand() * 0.2 : 0.22 + rand() * 0.17)));

    for (let i = 0; i < count; i++) {
      let p;
      let t;
      if (rand() < 0.93) {
        const page = rand() < 0.07 ? CITED : Math.floor(rand() * PAGES);
        let u;
        let v;
        t = page === CITED ? 0 : 0.3;
        if (rand() < 0.34) {
          // page outline
          const side = rand() * 2 * (W + H);
          if (side < W) { u = side / W - 0.5; v = 0.5; }
          else if (side < 2 * W) { u = (side - W) / W - 0.5; v = -0.5; }
          else if (side < 2 * W + H) { u = -0.5; v = (side - 2 * W) / H - 0.5; }
          else { u = 0.5; v = (side - 2 * W - H) / H - 0.5; }
        } else {
          const row = Math.floor(rand() * 17);
          const end = lineEnds[page][row];
          u = -0.39 + rand() * (end + 0.39);
          v = 0.39 - row * 0.047 + (rand() - 0.5) * 0.007;
          if (page === CITED && row >= 6 && row <= 8) {
            t = 1; // the cited passage
            v += (rand() - 0.5) * 0.016;
          }
        }
        p = place(page, u, v);
      } else {
        p = [(rand() - 0.5) * 16, (rand() - 0.5) * 10, (rand() - 0.5) * 7 - 2];
        t = 0.7;
      }
      s.pos.set(p, i * 3);
      s.tone[i] = t;
    }

    s.labels = [{ text: 'cited: p. 7', p: place(CITED, 0.5, 0.06), dx: 0 }];
    s.glows = [{ p: place(CITED, -0.05, 0.06), s: 3, o: 0.75 }];
    return s;
  }

  /* ---------- 2. ReAct loop ---------- */

  function buildLoop(count, portrait) {
    const rand = seeded(21);
    const s = emptyShape(count);
    const R = 2.7;
    const TUBE = 0.16;
    const tilt = -1.1;
    const roll = -0.15;

    const place = (x, y, z) => {
      const y1 = y * Math.cos(tilt) - z * Math.sin(tilt);
      const z1 = y * Math.sin(tilt) + z * Math.cos(tilt);
      return [x * Math.cos(roll) - y1 * Math.sin(roll), x * Math.sin(roll) + y1 * Math.cos(roll), z1];
    };
    const ring = (a, rr = 0, ta = 0) =>
      place((R + rr * Math.cos(ta)) * Math.cos(a), (R + rr * Math.cos(ta)) * Math.sin(a), rr * Math.sin(ta));

    const A0 = Math.PI / 2;
    const stations = ['think', 'search', 'observe'].map((name, i) => ({
      name,
      p: ring(A0 + (i * 2 * Math.PI) / 3),
      r: i === 0 ? 0.62 : 0.5
    }));
    const search = stations[1];
    const observe = stations[2];
    const answer = { name: 'answer', p: add(observe.p, portrait ? [0.2, -1.8, 0.3] : [2.0, -0.3, 0.4]), r: 0.4 };
    const results = (portrait
      ? [[-0.3, -1.3, 0.3], [-1.0, -1.6, 0.5], [0.45, -1.75, 0.6], [-0.4, -2.3, 0.8]]
      : [[-1.5, 0.7, 0.2], [-1.8, -0.25, 0.5], [-1.4, -1.05, 0.8], [-0.6, -1.55, 1.0]]
    ).map((o) => add(search.p, o));

    for (let i = 0; i < count; i++) {
      const r = rand();
      let p;
      let t;
      if (r < 0.46) {
        const surface = rand() < 0.7;
        p = ring(rand() * Math.PI * 2, TUBE * (surface ? 1 : Math.sqrt(rand())), rand() * Math.PI * 2);
        t = rand() < 0.1 ? 1 : 0;
      } else if (r < 0.74) {
        const n = pickBy(rand, stations, (x) => x.r * x.r);
        const c = ball(rand, n.p, n.r);
        p = c.p;
        t = c.inner ? 1 : rand() < 0.12 ? 0.8 : 0;
      } else if (r < 0.8) {
        const b = ball(rand, answer.p, answer.r);
        p = b.p;
        t = b.inner ? 1 : 0;
      } else if (r < 0.88) {
        const hit = results[Math.floor(rand() * results.length)];
        if (rand() < 0.6) {
          const b = ball(rand, hit, 0.17, 0.4);
          p = b.p;
          t = b.inner ? 1 : 0.1;
        } else {
          p = along(rand, search.p, hit, 0.03);
          t = 0.1;
        }
      } else {
        p = ambient(rand);
        t = 0.7;
      }
      s.pos.set(p, i * 3);
      s.tone[i] = t;
    }

    const ringPath = Array.from({ length: 73 }, (_, j) => ring(A0 + (j / 72) * Math.PI * 2));
    s.paths = [{ pts: ringPath, n: 3 }, { pts: [observe.p, answer.p], n: 1 }];
    s.lines = [[observe.p, answer.p], ...results.map((p) => [search.p, p])];
    s.labels = [...stations, answer]
      .map((n) => ({ text: n.name, p: n.p, dx: n.r * 1.12 }))
      .concat([{ text: 'web results', p: results[portrait ? 3 : 0], dx: 0.25 }]);
    s.glows = [...stations, answer].map((n, i) => ({ p: n.p, s: n.r * 4.2, o: i === 0 ? 0.85 : 0.62 }));
    return s;
  }

  /* ---------- 3. Sealed cube with three cores ---------- */

  function buildVault(count) {
    const rand = seeded(31);
    const s = emptyShape(count);
    const H = 1.7;
    const ry = 0.72;
    const rx = 0.42;
    const place = ([x, y, z]) => {
      const x1 = x * Math.cos(ry) + z * Math.sin(ry);
      const z1 = -x * Math.sin(ry) + z * Math.cos(ry);
      return [x1, y * Math.cos(rx) - z1 * Math.sin(rx), y * Math.sin(rx) + z1 * Math.cos(rx)];
    };

    const corners = [];
    for (const x of [-H, H]) for (const y of [-H, H]) for (const z of [-H, H]) corners.push([x, y, z]);
    const edges = [];
    for (let a = 0; a < 8; a++) {
      for (let b = a + 1; b < 8; b++) {
        const differ = [0, 1, 2].filter((d) => corners[a][d] !== corners[b][d]).length;
        if (differ === 1) edges.push([place(corners[a]), place(corners[b])]);
      }
    }
    const cores = [
      { text: 'agentic RAG', p: place([-0.7, 0.5, -0.3]), r: 0.48 },
      { text: 'refine message', p: place([0.7, -0.6, 0.3]), r: 0.38 },
      { text: 'recommender', p: place([0.45, 0.75, 0.75]), r: 0.38 }
    ];
    const cell = () => -H + ((Math.floor(rand() * 8) + 0.5) * 2 * H) / 8 + (rand() - 0.5) * 0.04;

    for (let i = 0; i < count; i++) {
      const r = rand();
      let p;
      let t;
      if (r < 0.36) {
        const [a, b] = edges[Math.floor(rand() * edges.length)];
        p = along(rand, a, b, 0.05);
        t = rand() < 0.08 ? 1 : 0;
      } else if (r < 0.6) {
        const q = [cell(), cell(), cell()];
        q[Math.floor(rand() * 3)] = rand() < 0.5 ? -H : H;
        p = place(q);
        t = 0.35;
      } else if (r < 0.86) {
        const c = pickBy(rand, cores, (x) => x.r * x.r);
        const b = ball(rand, c.p, c.r, 0.3);
        p = b.p;
        t = b.inner ? 1 : 0;
      } else {
        p = ambient(rand);
        t = 0.7;
      }
      s.pos.set(p, i * 3);
      s.tone[i] = t;
    }

    s.lines = [[0, 1], [1, 2], [2, 0]].map(([a, b]) => [cores[a].p, cores[b].p]);
    s.paths = s.lines.map((pts) => ({ pts, n: 1 }));
    s.labels = cores
      .map((c) => ({ text: c.text, p: c.p, dx: c.r * 1.15 }))
      .concat([{ text: 'confidential', p: place([H, H, -H]), dx: 0.2 }]);
    s.glows = cores.map((c) => ({ p: c.p, s: c.r * 4, o: 0.75 }));
    return s;
  }

  /* ---------- 4. Career helix ---------- */

  // Months since Jul 2021 out of 65 (to Dec 2026), with recent years stretched
  // so the last three roles, ten months apart, do not pile up.
  const when = (months) => 1 - Math.pow(1 - months / 65, 0.6);
  const ROLES = [
    { text: 'SAP intern', u: when(0), r: 0.24 },
    { text: 'SAP basis', u: when(6), r: 0.27 },
    { text: 'frontend', u: when(24), r: 0.3 },
    { text: 'backend + web3', u: when(51), r: 0.33 },
    { text: 'digital solutions', u: when(57), r: 0.36 },
    { text: 'AI engineer', u: when(61), r: 0.5 }
  ];

  function buildTimeline(count) {
    const rand = seeded(41);
    const s = emptyShape(count);
    const R = 2.0;
    const HEIGHT = 5.2;
    const TURNS = 2.2 * Math.PI;
    const LAST = ROLES[ROLES.length - 1].u;
    const helix = (u) => {
      const a = Math.PI / 2 + (u - LAST) * TURNS;
      return [R * Math.cos(a), -HEIGHT / 2 + HEIGHT * u, R * Math.sin(a)];
    };
    const marks = ROLES.map((role) => ({ ...role, p: helix(role.u) }));

    for (let i = 0; i < count; i++) {
      const r = rand();
      let p;
      let t;
      if (r < 0.5) {
        const u = rand();
        p = add(helix(u), onSphere(rand, rand() * 0.09));
        t = rand() < 0.04 + 0.2 * u ? 1 : 0;
      } else if (r < 0.82) {
        const m = pickBy(rand, marks, (x) => x.r * x.r + 0.05);
        const b = ball(rand, m.p, m.r);
        p = b.p;
        t = b.inner ? 1 : 0;
      } else {
        p = ambient(rand);
        t = 0.7;
      }
      s.pos.set(p, i * 3);
      s.tone[i] = t;
    }

    s.paths = [{ pts: Array.from({ length: 121 }, (_, j) => helix(j / 120)), n: 3 }];
    s.labels = marks.map((m) => ({ text: m.text, p: m.p, dx: m.r * 1.15 }));
    s.glows = marks.map((m, i) => ({ p: m.p, s: m.r * 4, o: i === marks.length - 1 ? 0.9 : 0.45 }));
    return s;
  }

  /* ---------- 5. Skills as an embedding space ---------- */

  const GROUPS = [
    { text: 'AI & LLM', n: 9, p: [0.2, 0.9, 0.4], r: 0.62 },
    { text: 'cloud & devops', n: 10, p: [-1.9, -0.6, -0.3], r: 0.6 },
    { text: 'languages', n: 5, p: [1.9, -0.9, 0.3], r: 0.45 },
    { text: 'web', n: 4, p: [-1.5, 1.7, -0.5], r: 0.4 },
    { text: 'databases', n: 2, p: [0.6, -2.1, -0.4], r: 0.32 },
    { text: 'enterprise tools', n: 2, p: [2.3, 1.6, -0.7], r: 0.32 }
  ];

  function buildEmbedding(count) {
    const rand = seeded(51);
    const s = emptyShape(count);
    // one bright point per tool listed in the section
    const groups = GROUPS.map((g) => ({
      ...g,
      items: Array.from({ length: g.n }, () => g.p.map((v) => v + gauss(rand) * g.r * 0.45))
    }));

    for (let i = 0; i < count; i++) {
      let p;
      let t;
      if (rand() < 0.85) {
        const g = pickBy(rand, groups, (x) => x.n + 2);
        if (rand() < 0.35) {
          const c = g.items[Math.floor(rand() * g.items.length)];
          p = c.map((v) => v + gauss(rand) * 0.06);
          t = 0.9;
        } else {
          p = g.p.map((v) => v + gauss(rand) * g.r * 0.55);
          t = rand() < 0.1 ? 1 : 0;
        }
      } else {
        p = [gauss(rand) * 3, gauss(rand) * 2.2, gauss(rand) * 1.5 - 0.5];
        t = 0.7;
      }
      s.pos.set(p, i * 3);
      s.tone[i] = t;
    }

    s.labels = groups.map((g) => ({ text: g.text, p: g.p, dx: g.r * 1.25 }));
    s.glows = groups.map((g) => ({ p: g.p, s: g.r * 3.6, o: 0.45 }));
    return s;
  }

  /* ---------- 6. Two nodes, connected ---------- */

  function buildBridge(count) {
    const rand = seeded(61);
    const s = emptyShape(count);
    const A = [-2.4, -0.25, 0];
    const B = [2.4, 0.25, 0];
    const R = 0.7;
    const STRANDS = [1.0, 0.25, -0.55];
    const strand = (h, f) => [
      A[0] + (B[0] - A[0]) * f,
      A[1] + (B[1] - A[1]) * f + Math.sin(Math.PI * f) * h,
      Math.sin(Math.PI * f) * h * 0.4
    ];

    for (let i = 0; i < count; i++) {
      const r = rand();
      let p;
      let t;
      if (r < 0.46) {
        const b = ball(rand, rand() < 0.5 ? A : B, R);
        p = b.p;
        t = b.inner ? 1 : rand() < 0.12 ? 0.8 : 0;
      } else if (r < 0.8) {
        p = add(strand(STRANDS[Math.floor(rand() * STRANDS.length)], rand()), onSphere(rand, rand() * 0.08));
        t = rand() < 0.15 ? 1 : 0.05;
      } else {
        p = ambient(rand);
        t = 0.7;
      }
      s.pos.set(p, i * 3);
      s.tone[i] = t;
    }

    s.paths = STRANDS.flatMap((h) => {
      const pts = Array.from({ length: 41 }, (_, j) => strand(h, j / 40));
      return [{ pts, n: 1 }, { pts: pts.slice().reverse(), n: 1 }];
    });
    // "you" hangs below its node: to its right the strands begin
    s.labels = [{ text: 'you', p: [A[0] + 0.1, A[1] - R * 1.3, 0], dx: 0 }, { text: 'igor', p: B, dx: R * 1.12 }];
    s.glows = [{ p: A, s: R * 4, o: 0.8 }, { p: B, s: R * 4, o: 0.8 }];
    return s;
  }

  function buildCloud(count) {
    const rand = seeded(3);
    const pos = new Float32Array(count * 3);
    const tone = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const c = onSphere(rand, 2 + Math.pow(rand(), 0.6) * 6.5);
      pos.set([c[0] * 1.35, c[1] * 0.85, c[2] * 0.8], i * 3);
      tone[i] = rand() < 0.35 ? 1 : 0.15;
    }
    return { pos, tone };
  }

  // drift: how loose the particles float. flow: a reading stage, shape sits beside the text.
  const STAGES = [
    { build: buildNet, drift: 1, portraitScale: 0.85, portraitY: 1.55, narrowY: 0.35, wideY: 0.55 },
    { build: buildDoc, drift: 0.35, portraitScale: 0.7 },
    { build: buildLoop, drift: 0.8, portraitScale: 0.74, portraitY: 0.3 },
    { build: buildVault, drift: 0.5, flow: true },
    { build: buildTimeline, drift: 0.7, flow: true },
    { build: buildEmbedding, drift: 0.6, flow: true },
    { build: buildBridge, drift: 0.8, flow: true }
  ].slice(0, stages.length);

  /* ---------- Rendering ---------- */

  const VERTEX = `
    attribute vec3 aTo;
    attribute vec3 aCloud;
    attribute vec3 aTone; // from, to, cloud
    attribute float aSeed;
    uniform float uT, uIntro, uTime, uSize, uRatio, uAspect, uDrift;
    uniform vec2 uMouse;
    varying float vTone;
    varying float vFade;

    float arrive(float t) {
      t = clamp((t - aSeed * 0.35) / 0.65, 0.0, 1.0);
      return t * t * (3.0 - 2.0 * t);
    }

    void main() {
      // first half of a transition scatters into the cloud, second half gathers into the next shape
      float scatter = arrive(clamp(uT * 2.0, 0.0, 1.0));
      float gather = arrive(clamp(uT * 2.0 - 1.0, 0.0, 1.0));
      float intro = arrive(uIntro);

      vec3 p = mix(mix(position, aCloud, scatter), aTo, gather);
      p = mix(aCloud, p, intro);
      float tone = mix(mix(aTone.x, aTone.z, scatter), aTone.y, gather);
      vTone = mix(aTone.z, tone, intro);

      p += uDrift * 0.04 * vec3(
        sin(uTime * 0.7 + aSeed * 40.0),
        cos(uTime * 0.6 + aSeed * 71.0),
        sin(uTime * 0.5 + aSeed * 23.0));

      vec4 view = modelViewMatrix * vec4(p, 1.0);
      vec4 clip = projectionMatrix * view;

      // particles step aside around the cursor
      vec2 away = clip.xy / clip.w - uMouse;
      away.x *= uAspect;
      float dist = length(away);
      vec2 dir = away / max(dist, 0.0001);
      dir.x /= uAspect;
      clip.xy += dir * smoothstep(0.3, 0.0, dist) * 0.07 * clip.w;

      gl_Position = clip;
      gl_PointSize = uSize * uRatio * (0.65 + aSeed * 0.7 + vTone * 0.45) * (13.0 / -view.z);
      vFade = clamp((-view.z - 11.0) / 8.0, 0.0, 1.0);
    }
  `;

  const FRAGMENT = `
    uniform vec3 uInk, uWhite, uFog;
    uniform float uDim;
    varying float vTone;
    varying float vFade;
    void main() {
      float r = length(gl_PointCoord - 0.5);
      float alpha = smoothstep(0.5, 0.25, r);
      if (alpha < 0.02) discard;
      vec3 color = mix(mix(uInk, uWhite, vTone), uFog, vFade * 0.7 + uDim * 0.55);
      gl_FragColor = vec4(color, alpha * (0.9 - vFade * 0.35) * (1.0 - uDim * 0.45));
    }
  `;

  function glowTexture(THREE) {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.35, 'rgba(255,255,255,0.5)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
    const texture = new THREE.CanvasTexture(c);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }

  function measurePath(pts) {
    const lens = [0];
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1];
      const b = pts[i];
      lens.push(lens[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]));
    }
    return { pts, lens, length: lens[lens.length - 1] || 1 };
  }

  function pointOn(track, f, out, k) {
    const d = f * track.length;
    let j = 1;
    while (j < track.lens.length - 1 && track.lens[j] < d) j++;
    const a = track.pts[j - 1];
    const b = track.pts[j];
    const t = (d - track.lens[j - 1]) / (track.lens[j] - track.lens[j - 1] || 1);
    out[k] = a[0] + (b[0] - a[0]) * t;
    out[k + 1] = a[1] + (b[1] - a[1]) * t;
    out[k + 2] = a[2] + (b[2] - a[2]) * t;
  }

  async function start() {
    if (STAGES.length < 2) return;
    const canvas = document.getElementById('scene');
    const THREE = await import(THREE_URL);
    const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false });

    const small = Math.min(window.innerWidth, window.innerHeight) < 600;
    const count = small ? 9000 : 22000;
    const ratio = Math.min(window.devicePixelRatio || 1, small ? 1.5 : 2);
    renderer.setPixelRatio(ratio);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 60);
    camera.position.z = 13;
    const world = new THREE.Group();
    scene.add(world);
    const decor = new THREE.Group();
    world.add(decor);

    const rgb = (r, g, b) => new THREE.Vector3(r / 255, g / 255, b / 255);
    const uniforms = {
      uT: { value: 0 },
      uIntro: { value: reduceMotion ? 1 : 0 },
      uTime: { value: 0 },
      uSize: { value: small ? 2.3 : 2.6 },
      uRatio: { value: ratio },
      uAspect: { value: 1 },
      uDrift: { value: reduceMotion ? 0 : 1 },
      uDim: { value: 0 },
      uMouse: { value: new THREE.Vector2(9, 9) },
      uInk: { value: rgb(25, 32, 49) },
      uWhite: { value: rgb(255, 255, 255) },
      uFog: { value: rgb(185, 190, 201) }
    };

    const geometry = new THREE.BufferGeometry();
    const attribute = (size) => {
      const a = new THREE.BufferAttribute(new Float32Array(count * size), size);
      a.setUsage(THREE.DynamicDrawUsage);
      return a;
    };
    const fromAttr = attribute(3);
    const toAttr = attribute(3);
    const toneAttr = attribute(3);
    const cloud = buildCloud(count);
    const seeds = new Float32Array(count);
    const seedRand = seeded(99);
    for (let i = 0; i < count; i++) {
      seeds[i] = seedRand();
      toneAttr.array[i * 3 + 2] = cloud.tone[i];
    }
    geometry.setAttribute('position', fromAttr);
    geometry.setAttribute('aTo', toAttr);
    geometry.setAttribute('aTone', toneAttr);
    geometry.setAttribute('aCloud', new THREE.BufferAttribute(cloud.pos, 3));
    geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));

    const points = new THREE.Points(geometry, new THREE.ShaderMaterial({
      uniforms,
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: true,
      depthWrite: false
    }));
    points.frustumCulled = false;
    world.add(points);

    const glowMap = glowTexture(THREE);
    const labelRoot = document.getElementById('nodeLabels');

    let shapes = [];
    let decorations = [];
    let segment = -1;
    let portrait = null;
    let visW = 1;

    // Glows, connecting lines, travelling pulses and labels for every stage.
    function build() {
      shapes = STAGES.map((st) => st.build(count, portrait));
      segment = -1;
      decor.children.slice().forEach((o) => {
        o.geometry?.dispose();
        o.material?.dispose();
        decor.remove(o);
      });
      labelRoot.textContent = '';

      decorations = shapes.map((sh) => {
        const glows = sh.glows.map((g) => {
          const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowMap, transparent: true, depthWrite: false, opacity: 0 }));
          sprite.position.set(...g.p);
          sprite.scale.setScalar(g.s);
          sprite.renderOrder = -1;
          decor.add(sprite);
          return { sprite, o: g.o, s: g.s, level: 0 };
        });

        let lines = null;
        if (sh.lines.length) {
          const geo = new THREE.BufferGeometry();
          geo.setAttribute('position', new THREE.Float32BufferAttribute(sh.lines.flat(2), 3));
          lines = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0x192031, transparent: true, opacity: 0 }));
          decor.add(lines);
        }

        let pulses = null;
        if (sh.paths.length) {
          const tracks = sh.paths.map(({ pts, n }) => ({ ...measurePath(pts), n }));
          const positions = new Float32Array(tracks.reduce((sum, tr) => sum + tr.n, 0) * 3);
          const geo = new THREE.BufferGeometry();
          geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
          const obj = new THREE.Points(geo, new THREE.PointsMaterial({ map: glowMap, size: 0.34, transparent: true, depthWrite: false, opacity: 0 }));
          obj.frustumCulled = false;
          decor.add(obj);
          pulses = { obj, tracks, positions };
        }

        const labels = sh.labels.map((l) => {
          const el = document.createElement('span');
          el.className = 'node-label';
          const plate = el.appendChild(document.createElement(l.href ? 'a' : 'span'));
          plate.textContent = l.text;
          if (l.href) {
            plate.href = l.href;
            plate.tabIndex = -1; // a pointer shortcut; keyboard users have the section menu
          }
          labelRoot.appendChild(el);
          return { el, p: l.p, dx: l.dx || 0 };
        });

        return { glows, lines, pulses, labels };
      });
    }

    function setSegment(k) {
      if (k === segment) return;
      segment = k;
      const from = shapes[k];
      const to = shapes[k + 1];
      fromAttr.array.set(from.pos);
      toAttr.array.set(to.pos);
      const tones = toneAttr.array;
      for (let i = 0; i < count; i++) {
        tones[i * 3] = from.tone[i];
        tones[i * 3 + 1] = to.tone[i];
      }
      fromAttr.needsUpdate = true;
      toAttr.needsUpdate = true;
      toneAttr.needsUpdate = true;
    }

    function resize() {
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      uniforms.uAspect.value = camera.aspect;
      const visH = 2 * camera.position.z * Math.tan((camera.fov * Math.PI) / 360);
      visW = visH * camera.aspect;
      const tall = camera.aspect < 0.85;
      if (tall !== portrait) {
        portrait = tall;
        build();
      }
    }
    window.addEventListener('resize', resize);
    resize();

    // Where and how large each stage's shape sits on this screen.
    function framing(i) {
      const st = STAGES[i];
      if (st.flow) {
        if (wideQuery.matches && !portrait) return { x: 0.27 * visW, y: 0, s: 0.85 * Math.min(1, visW / 17), dim: 0 };
        return { x: 0, y: portrait ? 0.4 : 0, s: Math.min(0.9, visW / 7.5), dim: 0.78 };
      }
      if (portrait) return { x: 0, y: st.portraitY || 0, s: Math.min(0.8, visW / 7) * (st.portraitScale || 1), dim: 0 };
      // tablets and small laptops: leave room for the interface in the corners
      if (!wideQuery.matches) return { x: 0, y: st.narrowY || 0, s: Math.min(1, visW / 13) * 0.82, dim: 0 };
      return { x: 0, y: st.wideY || 0, s: Math.min(1, visW / 13), dim: 0 };
    }

    const mouse = { x: 9, y: 9 };
    window.addEventListener('pointermove', (e) => {
      if (reduceMotion || e.pointerType === 'touch') return;
      mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
      mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;
    });
    document.documentElement.addEventListener('pointerleave', () => { mouse.x = mouse.y = 9; });

    const v = new THREE.Vector3();
    function placeLabel(el, point, offset, opacity) {
      el.style.opacity = opacity;
      el.classList.toggle('is-live', opacity > 0.5);
      if (opacity <= 0) return;
      v.set(point[0] + offset, point[1], point[2]).applyMatrix4(world.matrixWorld).project(camera);
      const x = (v.x * 0.5 + 0.5) * canvas.clientWidth;
      const y = (-v.y * 0.5 + 0.5) * canvas.clientHeight;
      el.style.transform = `translate(${x}px, ${y}px) translateY(-50%)`;
    }

    const last = STAGES.length - 1;
    let morph = target;
    let began = null;
    let previous = null;

    renderer.setAnimationLoop((now) => {
      began ??= now;
      const delta = Math.min(0.05, (now - (previous ?? now)) / 1000);
      previous = now;
      const time = (now - began) / 1000;

      const ease = reduceMotion ? 1 : 1 - Math.exp(-delta * 7);
      morph += (target - morph) * ease;
      const m = clamp(morph, 0, last);
      const k = Math.min(last - 1, Math.floor(m));
      const t = m - k;
      setSegment(k);
      uniforms.uT.value = t;

      const a = framing(k);
      const b = framing(k + 1);
      const f = t * t * (3 - 2 * t);
      const dim = lerp(a.dim, b.dim, f);
      world.position.set(lerp(a.x, b.x, f), lerp(a.y, b.y, f), 0);
      world.scale.setScalar(lerp(a.s, b.s, f));
      uniforms.uDim.value = dim;
      uniforms.uDrift.value = reduceMotion ? 0 : lerp(STAGES[k].drift, STAGES[k + 1].drift, f);
      uniforms.uTime.value = reduceMotion ? 0 : time;
      if (!reduceMotion) uniforms.uIntro.value = clamp(time / 2.6);

      if (!reduceMotion) {
        const mu = uniforms.uMouse.value;
        const active = mouse.x < 5;
        if (active) mu.lerp(v.set(mouse.x, mouse.y, 0), ease);
        else mu.set(9, 9);
        camera.position.x += ((active ? mouse.x * 0.7 : 0) - camera.position.x) * ease * 0.4;
        camera.position.y += ((active ? mouse.y * 0.45 : 0) - camera.position.y) * ease * 0.4;
        world.rotation.y = Math.sin(time * 0.22) * 0.2 * uniforms.uDrift.value;
      }
      camera.lookAt(0, 0, 0);
      camera.updateMatrixWorld();
      world.updateMatrixWorld();

      const introGate = clamp((uniforms.uIntro.value - 0.65) / 0.35);
      if (introGate >= 1) document.documentElement.classList.add('scene-ready');
      const labelFade = clamp(1 - dim * 1.7);
      decorations.forEach((d, i) => {
        let w = clamp(1 - Math.abs(m - i) * 2.5);
        if (i === 0) w *= introGate;
        const focus = focusByStage[i];
        d.glows.forEach((g, j) => {
          // the node matching the text being read swells and brightens, the rest step back
          const goal = focus < 0 ? 0 : focus === j ? 1 : -1;
          g.level += (goal - g.level) * ease;
          const up = Math.max(g.level, 0);
          const down = Math.max(-g.level, 0);
          g.sprite.material.opacity = w * g.o * (1 + up * 0.6 - down * 0.55) * (1 - dim * 0.6);
          g.sprite.scale.setScalar(g.s * (1 + up * 0.4));
        });
        if (d.lines) d.lines.material.opacity = w * 0.28 * (1 - dim);
        if (d.pulses) {
          d.pulses.obj.material.opacity = reduceMotion ? 0 : w * (1 - dim * 0.6);
          if (w > 0 && !reduceMotion) {
            let o = 0;
            d.pulses.tracks.forEach((tr, e) => {
              for (let j = 0; j < tr.n; j++) {
                pointOn(tr, ((time * 0.8) / tr.length + j / tr.n + e * 0.13) % 1, d.pulses.positions, o);
                o += 3;
              }
            });
            d.pulses.obj.geometry.attributes.position.needsUpdate = true;
          }
        }
        d.labels.forEach((l, j) => {
          l.el.classList.toggle('is-focus', focus === j);
          placeLabel(l.el, l.p, l.dx, w * labelFade * (focus >= 0 && focus !== j ? 0.55 : 1));
        });
      });

      renderer.render(scene, camera);
    });
  }

  // If the scene is slow to arrive, the text does not wait for it.
  setTimeout(() => document.documentElement.classList.add('scene-ready'), 5000);

  start().catch((error) => {
    console.error('3D scene unavailable:', error);
    document.documentElement.classList.add('no-webgl');
  });
})();
