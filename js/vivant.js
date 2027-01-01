/* Ce qui vit autour de la roche : ciel, oiseaux, fossiles enfouis, lampe. */
(function () {
  'use strict';
  const T = window.Terrain, calme = T.calme, SVG = 'http://www.w3.org/2000/svg';
  const el = (nom, props = {}) => { const e = document.createElementNS(SVG, nom); for (const k in props) e.setAttribute(k, props[k]); return e; };
  const souris = { x: -999, y: -999, la: false };
  addEventListener('pointermove', (e) => { souris.x = e.clientX; souris.y = e.clientY; souris.la = e.pointerType === 'mouse'; }, { passive: true });
  document.documentElement.addEventListener('pointerleave', () => { souris.la = false; souris.x = souris.y = -999; });

  /* ================= Ciel : on tire le soleil, l'heure change ================= */
  const CIELS = [
    [0, '#0f1033', '#2a2a5e'], [5, '#171742', '#4a3a72'], [6.3, '#4a4f96', '#f08a86'], [7.5, '#9cc6e6', '#ffd0a8'],
    [10, '#bfe2ee', '#d9ecf2'], [16, '#bfe2ee', '#d9ecf2'], [18, '#9db4de', '#ffc07f'], [19.6, '#4b3f8c', '#f2735a'],
    [21, '#1b1a4a', '#5a3374'], [22.5, '#0f1033', '#2a2a5e'], [24, '#0f1033', '#2a2a5e'],
  ];
  const rvb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const mele = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
  const css = (c) => `rgb(${c.map(Math.round).join(' ')})`;
  const lum = (c) => c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
  const encre = (c) => (lum(c) > 0.2 ? '#1d1a33' : '#fbfdfd');

  const maintenant = new Date();
  let heure = maintenant.getHours() + maintenant.getMinutes() / 60;
  let scene = null;

  function ciel(surface) {
    const toile = document.createElement('canvas');
    toile.className = 'astres'; toile.setAttribute('aria-hidden', 'true');
    const astre = document.createElement('button');
    astre.type = 'button'; astre.className = 'astre';
    astre.setAttribute('role', 'slider'); astre.setAttribute('aria-label', 'Heure du ciel');
    astre.setAttribute('aria-valuemin', 0); astre.setAttribute('aria-valuemax', 24);
    const dessin = el('svg', { viewBox: '-50 -50 100 100' });
    let rayons = '';
    for (let i = 0; i < 28; i++) { const a = (i / 28) * 6.283, r = i % 2 ? 34 : 48; rayons += `${i ? 'L' : 'M'}${(Math.cos(a) * r).toFixed(1)} ${(Math.sin(a) * r).toFixed(1)}`; }
    dessin.append(el('path', { class: 'soleil', d: rayons + 'Z' }), el('path', { class: 'lune', d: 'M12 -40A41 41 0 1 0 36 24A34 34 0 0 1 12 -40Z' }));
    astre.append(dessin);
    surface.prepend(toile, astre);
    scene = { surface, toile, astre };

    let tenu = null;
    astre.onpointerdown = (e) => { tenu = e.clientX; astre.setPointerCapture(e.pointerId); astre.classList.add('tenu'); };
    astre.onpointermove = (e) => { if (tenu === null) return; heure = (heure + ((e.clientX - tenu) / surface.clientWidth) * 18 + 24) % 24; tenu = e.clientX; poser(); };
    astre.onpointerup = astre.onpointercancel = () => { tenu = null; astre.classList.remove('tenu'); };
    astre.onkeydown = (e) => {
      const pas = { ArrowRight: 0.5, ArrowUp: 0.5, ArrowLeft: -0.5, ArrowDown: -0.5 }[e.key];
      if (pas) { e.preventDefault(); heure = (heure + pas + 24) % 24; poser(); }
    };
    new IntersectionObserver(([x], o) => {
      if (!surface.contains(toile)) return o.disconnect();
      scene.visible = x.isIntersecting; if (x.isIntersecting) voler();
    }).observe(surface);
    poser();
  }

  function poser() {
    const { surface, astre } = scene;
    let i = CIELS.findIndex((c) => c[0] > heure); if (i < 1) i = CIELS.length - 1;
    const a = CIELS[i - 1], b = CIELS[i], k = (heure - a[0]) / (b[0] - a[0]);
    const haut = mele(rvb(a[1]), rvb(b[1]), k), bas = mele(rvb(a[2]), rvb(b[2]), k);
    const s = surface.style;
    s.setProperty('--haut', css(haut)); s.setProperty('--bas', css(bas));
    const texte = encre(mele(haut, bas, 0.3));
    s.setProperty('--encre-haut', texte); s.setProperty('--encre-nom', encre(mele(haut, bas, 0.85)));
    surface.classList.toggle('nuit', texte !== '#1d1a33');
    const jour = heure >= 6 && heure < 20;
    const p = jour ? (heure - 6) / 14 : ((heure + 4) % 24) / 10;
    astre.classList.toggle('de-nuit', !jour);
    s.setProperty('--ax', p.toFixed(4)); s.setProperty('--ay', Math.sin(p * Math.PI).toFixed(4));
    const h = Math.floor(heure), m = Math.floor((heure % 1) * 60);
    astre.setAttribute('aria-valuenow', heure.toFixed(1)); astre.setAttribute('aria-valuetext', `${h} h ${String(m).padStart(2, '0')}`);
    scene.nuit = Math.max(0, Math.min(1, 1 - lum(haut) / 0.16));
    window.Bloc?.lumiere({ p, nuit: scene.nuit, haut: css(haut), bas: css(bas), encre: encre(mele(haut, bas, 0.6)) });
    if (calme.matches) voler();
  }

  const etoiles = Array.from({ length: 130 }, () => ({ x: Math.random(), y: Math.random() ** 1.4 * 0.85, r: 0.6 + Math.random() * 1.5, p: Math.random() * 6.3 }));
  const oiseaux = Array.from({ length: 17 }, (_, i) => ({ x: -60 - i * 16, y: 120 + Math.random() * 120, vx: 1.6, vy: 0, a: Math.random() * 6 }));
  let volBoucle = 0, filante = null;

  function voler() { if (!volBoucle) volBoucle = requestAnimationFrame(vol); }
  function vol(t) {
    volBoucle = 0;
    if (!scene || !scene.visible) return;
    const { toile, surface, nuit } = scene, w = surface.clientWidth, h = surface.clientHeight, g = toile.getContext('2d');
    if (toile.width !== w || toile.height !== h) { toile.width = w; toile.height = h; }
    g.clearRect(0, 0, w, h);
    const r = surface.getBoundingClientRect(), mx = souris.x - r.left, my = souris.y - r.top;
    if (nuit > 0) {
      g.fillStyle = '#fbfdfd';
      const proches = [];
      for (const s of etoiles) {
        const x = s.x * w, y = s.y * h;
        g.globalAlpha = nuit * (0.55 + 0.45 * Math.sin(t / 700 + s.p));
        g.beginPath(); g.arc(x, y, s.r, 0, 6.3); g.fill();
        if (Math.hypot(x - mx, y - my) < 130) proches.push([x, y]);
      }
      // La souris relie les étoiles proches en constellation.
      g.strokeStyle = '#fbfdfd'; g.lineWidth = 1; g.globalAlpha = nuit * 0.55; g.beginPath();
      proches.forEach((a, i) => proches.slice(i + 1).forEach((b) => { if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 120) { g.moveTo(...a); g.lineTo(...b); } }));
      g.stroke();
      if (!filante && Math.random() < 0.004) filante = { x: w * (0.2 + Math.random() * 0.7), y: 10, v: 0 };
      if (filante) {
        filante.v++; const x = filante.x - filante.v * 13, y = filante.y + filante.v * 6;
        g.globalAlpha = nuit * Math.max(0, 1 - filante.v / 34); g.lineWidth = 2; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 90, y - 42); g.stroke();
        if (filante.v > 34) filante = null;
      }
    }
    if (nuit < 1 && !calme.matches) {
      g.globalAlpha = 1 - nuit; g.strokeStyle = '#1d1a33'; g.lineWidth = 2; g.lineCap = 'round';
      let cx = 0, cy = 0; for (const o of oiseaux) { cx += o.x / oiseaux.length; cy += o.y / oiseaux.length; }
      const but = { x: w * (0.5 + 0.42 * Math.cos(t / 5200)), y: h * (0.3 + 0.16 * Math.sin(t / 2900)) };
      for (const o of oiseaux) {
        let ax = (cx - o.x) * 0.0009 + (but.x - o.x) * 0.00022, ay = (cy - o.y) * 0.0012 + (but.y - o.y) * 0.0005;
        for (const q of oiseaux) { const dx = o.x - q.x, dy = o.y - q.y, d = dx * dx + dy * dy; if (q !== o && d < 900) { ax += (dx / (d + 20)) * 0.8; ay += (dy / (d + 20)) * 0.8; } }
        const dx = o.x - mx, dy = o.y - my, d = Math.hypot(dx, dy);
        if (d < 130) { ax += (dx / d) * 0.9; ay += (dy / d) * 0.9; }
        o.vx += ax; o.vy += ay;
        const v = Math.hypot(o.vx, o.vy) || 1, c = Math.max(1.3, Math.min(5, v * 0.985)); o.vx *= c / v; o.vy *= c / v;
        o.x += o.vx; o.y += o.vy; o.a += 0.12 + c * 0.05;
        const e = 7, aile = Math.sin(o.a) * 5;
        g.beginPath(); g.moveTo(o.x - e, o.y - aile); g.quadraticCurveTo(o.x - 3, o.y - 2, o.x, o.y); g.quadraticCurveTo(o.x + 3, o.y - 2, o.x + e, o.y - aile); g.stroke();
      }
    }
    g.globalAlpha = 1;
    if (!calme.matches) voler();
  }

  /* ================= Fossiles : une ammonite par module, une loge par document ================= */
  function ammonite(docs) {
    const liste = docs.slice(0, 60), B = 0.125, PAS = 0.46, C = 13.2, fin = C + liste.length * PAS, k = 96 / Math.exp(B * fin);
    const r = (a) => k * Math.exp(B * a), pt = (a, ray) => `${(Math.cos(a) * ray).toFixed(2)} ${(Math.sin(a) * ray).toFixed(2)}`;
    const dedans = (a) => (a > 6.283 ? r(a - 6.283) : 0);
    // Cadre calculé sur la coquille réelle, pour que le fossile soit toujours centré.
    let x0 = 0, x1 = 0, y0 = 0, y1 = 0;
    for (let a = fin - 6.3; a <= fin; a += 0.1) { const x = Math.cos(a) * r(a), y = Math.sin(a) * r(a); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const cote = Math.max(x1 - x0, y1 - y0) + 24, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    const svg = el('svg', { viewBox: `${cx - cote / 2} ${cy - cote / 2} ${cote} ${cote}`, 'data-pivot': `${cx.toFixed(1)} ${cy.toFixed(1)}`, class: 'ammonite', 'aria-hidden': 'true' }), tourne = el('g', { class: 'tourne' });
    let d = 'M0 0'; for (let a = 0; a <= C + 0.01; a += 0.2) d += 'L' + pt(a, r(a)); for (let a = C; a >= 6.283; a -= 0.2) d += 'L' + pt(a, dedans(a));
    tourne.append(el('path', { d: d + 'Z', class: 'coeur' }));
    let n = ''; for (let a = 2; a <= C; a += 0.15) n += (n ? 'L' : 'M') + pt(a, r(a));
    for (let a = 4; a < C; a += 0.34) n += `M${pt(a, dedans(a) + 1)}Q${pt(a + 0.13, (r(a) + dedans(a)) / 2)} ${pt(a, r(a))}`;
    tourne.append(el('path', { d: n, class: 'nervure' }));
    liste.forEach((doc, i) => {
      const a = C + i * PAS, b = a + PAS, m = (x) => (r(x) + dedans(x)) / 2;
      let p = 'M' + pt(a, dedans(a)) + `Q${pt(a + 0.16, m(a))} ${pt(a, r(a))}`;
      for (let j = 1; j <= 5; j++) p += 'L' + pt(a + (PAS * j) / 5, r(a + (PAS * j) / 5));
      p += `Q${pt(b + 0.16, m(b))} ${pt(b, dedans(b))}`;
      for (let j = 4; j >= 0; j--) p += 'L' + pt(a + (PAS * j) / 5, dedans(a + (PAS * j) / 5));
      const loge = el('g', { class: 'loge', 'data-doc': doc.id });
      loge.style.setProperty('--dx', (Math.cos(a + 0.23) * 9).toFixed(1) + 'px'); loge.style.setProperty('--dy', (Math.sin(a + 0.23) * 9).toFixed(1) + 'px'); loge.style.setProperty('--i', i);
      loge.append(el('path', { d: p + 'Z', class: 'paroi' }), el('path', { d: p + 'Z', fill: `url(#m-${doc.type})`, class: 'grain' }));
      tourne.append(loge);
    });
    svg.append(tourne);
    return svg;
  }

  /* Fossiles enfouis dans une bande, visibles sous la lampe. */
  function enfouir(modules) {
    const pleins = modules.filter((m) => m.docs.length), hote = document.createElement('div');
    hote.className = 'fossiles'; hote.setAttribute('aria-hidden', 'true');
    pleins.forEach((m, i) => {
      const r = T.hasard(m.id + 'x'), a = ammonite(m.docs), t = 120 + Math.min(14, m.docs.length) * 9;
      a.style.cssText = `width:${t}px;left:${46 + r() * 30}%;top:${((i + 0.55) / pleins.length) * 100}%;rotate:${Math.round(r() * 360)}deg`;
      hote.append(a);
    });
    return hote;
  }

  /* Grand fossile de la cavité : on le fait tourner, chaque loge ouvre son document. */
  function exposer(docs, ouvrir) {
    if (window.Fossile3D) return window.Fossile3D.creer(docs, ouvrir); // sinon, version dessinée
    const svg = ammonite(docs), tourne = svg.firstChild;
    svg.classList.add('expose');
    let angle = -60, v = calme.matches ? 0 : 5, tenu = null, chemin = 0, raf = 0;
    const poserAngle = () => tourne.setAttribute('transform', `rotate(${angle.toFixed(2)} ${svg.dataset.pivot})`);
    const roule = () => { raf = 0; if (tenu === null) { angle += v; v *= 0.96; } poserAngle(); if (Math.abs(v) > 0.03 && tenu === null && svg.isConnected) raf = requestAnimationFrame(roule); };
    const cap = (e) => { const r = svg.getBoundingClientRect(); return (Math.atan2(e.clientY - r.top - r.height / 2, e.clientX - r.left - r.width / 2) * 180) / Math.PI; };
    let sous = null;
    svg.onpointerdown = (e) => { tenu = cap(e); chemin = 0; v = 0; sous = e.target.closest('.loge'); svg.setPointerCapture(e.pointerId); };
    svg.onpointermove = (e) => {
      if (tenu !== null) { const c = cap(e); let d = c - tenu; if (d > 180) d -= 360; if (d < -180) d += 360; tenu = c; angle += d; v = v * 0.5 + d * 0.5; chemin += Math.abs(d); poserAngle(); return; }
      viser(svg, e.target.closest('.loge')?.dataset.doc);
    };
    svg.onpointerup = () => { tenu = null; if (chemin < 2 && sous) ouvrir(sous.dataset.doc); else if (!calme.matches) raf ||= requestAnimationFrame(roule); };
    svg.onpointercancel = () => { tenu = null; };
    svg.onpointerleave = () => viser(svg, null);
    poserAngle(); raf = requestAnimationFrame(roule);
    return svg;
  }
  function viser(svg, id) {
    if (svg._viser) return svg._viser(id);
    if (svg.dataset.vise === String(id)) return;
    svg.dataset.vise = String(id);
    svg.querySelectorAll('.loge').forEach((l) => l.classList.toggle('vise', l.dataset.doc === id));
    svg.closest('.cavite')?.querySelectorAll('.doc').forEach((d) => d.classList.toggle('vise', d.id === 'd-' + id));
  }

  /* Lampe : suit la souris, ou la sonde sur un écran tactile. */
  let lampePrete = 0;
  function lampe() {
    lampePrete = 0;
    const sonde = document.getElementById('sonde').getBoundingClientRect();
    const x = souris.la ? souris.x : innerWidth * (0.58 + 0.2 * Math.sin(scrollY / 170)), y = souris.la ? souris.y : sonde.top + 20;
    for (const f of document.querySelectorAll('.fossiles')) {
      const r = f.getBoundingClientRect();
      if (r.bottom < -50 || r.top > innerHeight + 50) continue;
      f.style.setProperty('--lx', x - r.left + 'px'); f.style.setProperty('--ly', y - r.top + 'px');
    }
  }
  const eclairer = () => { if (!lampePrete) lampePrete = requestAnimationFrame(lampe); };
  addEventListener('pointermove', eclairer, { passive: true });
  addEventListener('scroll', eclairer, { passive: true });

  /* Carotte d'un module : les tranches se soulèvent sous la souris, comme un clavier. */
  document.addEventListener('pointermove', (e) => {
    if (calme.matches || e.pointerType !== 'mouse') return;
    const veine = e.target.closest?.('.veine');
    if (clavier.la && clavier.la !== veine) { clavier.la.querySelectorAll('.echantillon g').forEach((g) => (g.style.transform = '')); clavier.la = null; }
    const svg = veine?.querySelector('.echantillon');
    if (!svg) return;
    clavier.la = veine;
    const r = svg.getBoundingClientRect();
    svg.querySelectorAll('g').forEach((g, i, tous) => {
      const d = (e.clientX - r.left - ((i + 0.5) * r.width) / tous.length) / 42;
      g.style.transform = `translateY(${(-15 * Math.exp(-d * d)).toFixed(1)}px)`;
    });
  }, { passive: true });
  const clavier = { la: null };

  window.Vivant = { ciel, enfouir, exposer, viser, eclairer };
})();
