/* Le terrain vivant : bords des couches, séismes, sonde, carotte, grains. */
(function () {
  'use strict';
  const calme = matchMedia('(prefers-reduced-motion: reduce)');
  const SVG = 'http://www.w3.org/2000/svg';
  const H = 120, BAS = H + 50; // place laissée au bord pour onduler vers le haut et vers le bas

  let bandes = [], titres = [], seismes = [], grains = [];
  let debut = Infinity, vitesse = 0, dernierY = scrollY, sondeY = 0, fond = 0, boucle = 0, avant = 0, tour = 0;
  const N = 96; // points d'une corde
  const $ = (id) => document.getElementById(id);

  function hasard(graine) {
    let n = 2166136261;
    for (const c of String(graine)) n = Math.imul(n ^ c.charCodeAt(0), 16777619);
    return () => {
      n = Math.imul(n ^ (n >>> 15), 2246822519); n ^= n >>> 13;
      return ((n >>> 0) % 10000) / 10000;
    };
  }

  /* Fond d'une bande : bord ondulé + masse, avec le motif par-dessus. */
  function fondSvg(graine, motif) {
    const svg = document.createElementNS(SVG, 'svg');
    svg.setAttribute('class', 'roche');
    svg.setAttribute('aria-hidden', 'true');
    svg.dataset.graine = graine;
    for (const classe of ['masse', 'motif']) {
      const p = document.createElementNS(SVG, 'path');
      p.setAttribute('class', classe + ' bord');
      const r = document.createElementNS(SVG, 'rect');
      r.setAttribute('class', classe);
      r.setAttribute('y', BAS - 0.5); r.setAttribute('width', '100%'); r.setAttribute('height', '100%');
      if (classe === 'motif') for (const e of [p, r]) e.setAttribute('fill', `url(#m-${motif})`);
      svg.append(p, r);
    }
    return svg;
  }

  function monter() {
    bandes = [...document.querySelectorAll('.roche')].map((svg) => {
      const r = hasard(svg.dataset.graine);
      return {
        svg, u: new Float32Array(N), v: new Float32Array(N), vif: false, bords: [...svg.querySelectorAll('.bord')],
        ondes: [[13, 0.6 + r(), r() * 6.3], [6, 1.7 + r() * 1.6, r() * 6.3], [2.2, 5 + r() * 4, r() * 6.3]],
      };
    });
    titres = [...document.querySelectorAll('.compact')].map((el) => ({ el }));
    mesurer();
  }

  function ajuster(t) {
    const parent = t.el.parentElement;
    const plafond = Number(t.el.dataset.plafond) * (innerWidth < 700 ? 0.55 : 1);
    t.el.style.fontVariationSettings = '"wdth" 150';
    t.el.style.fontSize = '100px';
    const l = t.el.getBoundingClientRect().width;
    const place = parent.clientWidth - parseFloat(getComputedStyle(parent).paddingLeft) - parseFloat(getComputedStyle(parent).paddingRight);
    t.el.style.fontSize = Math.max(34, Math.min(plafond, (place / l) * 100 * 0.98)) + 'px';
  }

  function mesurer() {
    const y0 = scrollY;
    for (const b of bandes) {
      const r = b.svg.getBoundingClientRect();
      b.haut = r.top + y0; b.bas = r.bottom + y0; b.large = r.width;
    }
    for (const t of titres) {
      if (t.l !== innerWidth) { t.l = innerWidth; ajuster(t); }
      t.y = t.el.getBoundingClientRect().top + y0;
    }
    const terrain = $('terrain').getBoundingClientRect();
    fond = terrain.height;
    for (const b of bandes) dessiner(b, performance.now());
    carotte();
    reveiller();
  }

  /* Chaque bord est une corde vibrante : la souris et les chocs la pincent. */
  const corde = (b, u) => {
    if (!b.vif) return 0;
    const p = u * (N - 1), i = Math.min(N - 2, Math.floor(p));
    return b.u[i] + (b.u[i + 1] - b.u[i]) * (p - i);
  };
  function vibrer(b) {
    let energie = 0;
    for (let n = 0; n < 2; n++) {
      for (let i = 0; i < N; i++) {
        const g = b.u[i ? i - 1 : 0], d = b.u[i < N - 1 ? i + 1 : i];
        b.v[i] = (b.v[i] + 0.22 * (g + d - 2 * b.u[i]) - 0.006 * b.u[i]) * 0.984;
      }
      for (let i = 0; i < N; i++) { b.u[i] = Math.max(-62, Math.min(46, b.u[i] + b.v[i])); energie = Math.max(energie, Math.abs(b.u[i]) + Math.abs(b.v[i]) * 4); }
    }
    if (energie < 0.25) { b.u.fill(0); b.v.fill(0); b.vif = false; return 'fini'; }
  }
  function pincer(x, n, force, largeur = 46) {
    const b = bandes[n];
    if (!b || calme.matches) return;
    for (let i = 0; i < N; i++) { const d = ((i / (N - 1)) * b.large - x) / largeur; if (Math.abs(d) < 3) b.v[i] += force * Math.exp(-d * d); }
    b.vif = true; reveiller();
  }
  let sx = 0, sy = 0;
  addEventListener('pointermove', (e) => {
    const y = e.clientY + scrollY, dy = e.clientY - sy, dx = e.clientX - sx;
    sx = e.clientX; sy = e.clientY;
    if (e.pointerType !== 'mouse' || Math.abs(dx) + Math.abs(dy) > 400) return;
    bandes.forEach((b, n) => {
      const loin = Math.abs(y - b.haut - 90);
      if (loin < 75) pincer(e.clientX, n, Math.max(-7, Math.min(7, dy * 0.16 + Math.sign(dy || 1) * Math.abs(dx) * 0.03)) * (1 - loin / 75));
    });
  }, { passive: true });

  function dessiner(b, t) {
    const flex = Math.max(-13, Math.min(13, vitesse * 0.35));
    const pas = Math.max(12, b.large / 110);
    let d = `M0 ${BAS + 1}`;
    for (let x = 0; ; x += pas) {
      if (x > b.large) x = b.large;
      const u = x / b.large;
      let y = 90 + corde(b, u) + flex * Math.sin(Math.PI * u);
      for (const [a, f, p] of b.ondes) y += a * Math.sin(u * f * 6.283 + p);
      for (const s of seismes) {
        const dist = Math.hypot(x - s.x, (b.haut + 90 - s.y) * 0.7);
        const tau = t - s.t - dist / 1.3;
        if (tau > 0) y += (s.force * Math.exp(-tau / 320) * Math.sin(tau / 36)) / (1 + dist / 700);
      }
      d += `L${x.toFixed(1)} ${Math.max(2, Math.min(BAS - 1, y)).toFixed(1)}`;
      if (x >= b.large) break;
    }
    d += `L${b.large} ${BAS + 1}Z`;
    for (const p of b.bords) p.setAttribute('d', d);
  }

  /* ---- Carotte : plan du site, une tranche par semestre ---- */
  function carotte() {
    const nav = $('carotte');
    const sections = [...document.querySelectorAll('[data-tranche]')];
    nav.hidden = sections.length < 2;
    const cle = sections.map((s) => s.id + s.dataset.tranche).join('|');
    if (nav.dataset.cle !== cle) {
      nav.dataset.cle = cle;
      nav.querySelectorAll('button').forEach((b) => b.remove());
      for (const s of sections) {
        const b = document.createElement('button');
        b.type = 'button';
        b.style.setProperty('--teinte', s.dataset.teinte);
        const nom = document.createElement('span');
        nom.textContent = s.dataset.tranche;
        b.append(nom);
        b.onclick = () => s.scrollIntoView({ behavior: calme.matches ? 'auto' : 'smooth' });
        nav.append(b);
      }
    }
    nav.querySelectorAll('button').forEach((b, i) => {
      b.style.flexGrow = sections[i].offsetHeight;
      sections[i]._y = sections[i].getBoundingClientRect().top + scrollY;
    });
    carotte.sections = sections;
  }

  /* ---- Grains ---- */
  function pluie(rect, couleur) {
    if (calme.matches) return;
    for (let i = 0; i < 260; i++) {
      grains.push({
        x: rect.left + Math.random() * rect.width, y: -Math.random() * 420 - 10,
        vx: (Math.random() - 0.5) * 0.5, vy: 3 + Math.random() * 4, r: 1.5 + Math.random() * 3.5,
        sol: rect.top + Math.random() * 14, vie: 1, couleur: i % 4 ? couleur : '#1d1a33',
      });
    }
    reveiller();
  }
  function eclats(x, y, couleur) {
    if (calme.matches) return;
    for (let i = 0; i < 34; i++) {
      const a = Math.PI * (1 + Math.random());
      const v = 2 + Math.random() * 7;
      grains.push({
        x: x + (Math.random() - 0.5) * 60, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: 1.5 + Math.random() * 5,
        sol: Infinity, vie: 1, couleur: i % 3 ? couleur : '#1d1a33',
      });
    }
    reveiller();
  }
  function peindreGrains(dt) {
    const c = $('grains'), g = c.getContext('2d');
    if (c.width !== innerWidth || c.height !== innerHeight) { c.width = innerWidth; c.height = innerHeight; }
    g.clearRect(0, 0, c.width, c.height);
    grains = grains.filter((p) => p.vie > 0 && p.y < innerHeight + 40);
    for (const p of grains) {
      if (p.y < p.sol) { p.vy += 0.32 * dt; p.x += p.vx * dt; p.y = Math.min(p.sol, p.y + p.vy * dt); }
      else p.vie -= 0.03 * dt;
      g.globalAlpha = Math.max(0, p.vie);
      g.fillStyle = p.couleur;
      g.beginPath();
      g.moveTo(p.x - p.r, p.y); g.lineTo(p.x, p.y - p.r); g.lineTo(p.x + p.r, p.y + p.r * 0.3); g.lineTo(p.x, p.y + p.r);
      g.fill();
    }
    g.globalAlpha = 1;
  }

  /* Gerbe de matière vers le haut. */
  function jaillir(x, y, couleurs, n = 20, force = 8) {
    if (calme.matches || grains.length > 900) return;
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 1.5, v = force * (0.35 + Math.random() * 0.8);
      grains.push({ x: x + (Math.random() - 0.5) * 14, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: 1.5 + Math.random() * 4, sol: Infinity, vie: 1, couleur: couleurs[i % couleurs.length] });
    }
    reveiller();
  }
  const teinte = (b) => getComputedStyle(b.svg.querySelector('rect')).fill;
  const premiere = () => (bandes[0] ? teinte(bandes[0]) : '#7fc64e');

  /* La mèche arrache la roche qu'elle traverse, et la boue ressort par le derrick. */
  function forer(ecart, y) {
    if (calme.matches || Math.abs(ecart) < 14 || Math.random() > 0.6) return;
    const r = $('sonde').getBoundingClientRect(), p = r.top + y + 50;
    let roche = bandes[0];
    for (const b of bandes) if (b.haut + 90 < p) roche = b;
    if (!roche) return;
    const c = [teinte(roche), '#1d1a33'];
    jaillir(r.left + 19, r.top + 46, c, 3, 7);
    const haut = $('terrain').getBoundingClientRect().top - 170;
    if (ecart > 0 && haut > 0) jaillir(r.left + 19, haut, c, 3, 9);
  }

  function seisme(x, yPage, force = 16) {
    if (calme.matches) return;
    seismes.push({ x, y: yPage, t: performance.now(), force });
    reveiller();
  }

  /* ---- Boucle : ne tourne que s'il se passe quelque chose ---- */
  function reveiller() {
    if (!boucle) { avant = performance.now(); boucle = requestAnimationFrame(image); }
  }

  function image(t) {
    const dt = Math.min(3, Math.max(0.2, (t - avant) / 16.7)); avant = t;
    const y = scrollY, dy = y - dernierY; dernierY = y;
    vitesse = calme.matches ? 0 : vitesse + (dy - vitesse) * Math.min(1, 0.14 * dt);
    if (Math.abs(vitesse) < 0.05) vitesse = 0;
    seismes = seismes.filter((s) => t - s.t < 2600);

    const terrainY = $('terrain').offsetTop;
    const cible = Math.max(Math.min(130, fond - 90), Math.min(fond - 90, y + innerHeight * 0.62 - terrainY));
    const ecart = cible - sondeY;
    sondeY = calme.matches || Math.abs(ecart) < 0.5 ? cible : sondeY + ecart * Math.min(1, 0.11 * dt);
    tour = (tour + Math.min(40, Math.abs(ecart)) * 0.16) % 24;
    $('sonde').style.transform = `translateY(${sondeY}px)`;
    $('meche').style.setProperty('--tour', tour + 'px');
    $('tige').style.transform = `scaleY(${sondeY})`;
    const creuse = Math.max(sondeY, image.creuse || 0); image.creuse = Math.min(creuse, fond - 60);
    $('trou').style.transform = `scaleY(${image.creuse})`;

    const agite = vitesse || seismes.length || image.agite;
    let vibre = false;
    for (const b of bandes) {
      const vue = b.haut < y + innerHeight && b.haut + BAS > y - 20;
      if (b.vif && !vue) { b.u.fill(0); b.v.fill(0); b.vif = false; }
      const fini = b.vif && vibrer(b);
      vibre ||= b.vif;
      if (vue && (agite || b.vif || fini)) dessiner(b, t);
    }
    forer(ecart, y);
    image.agite = vitesse || seismes.length;

    const entree = Math.min(1, Math.max(0, (t - debut) / 1300)); // les titres se détendent à l'arrivée
    for (const ti of titres) {
      if (calme.matches) continue;
      const p = Math.max(0, Math.min(1, (y + innerHeight - ti.y) / (innerHeight * 0.6)));
      const q = Math.min(p, entree);
      const w = Math.round(50 + 100 * (1 - Math.pow(1 - q, 2.2)));
      if (w !== ti.w) { ti.w = w; ti.el.style.fontVariationSettings = `"wdth" ${w}`; }
    }

    const sections = carotte.sections || [];
    let actif = -1;
    sections.forEach((s, i) => { if (s._y <= y + innerHeight * 0.5) actif = i; });
    if (actif !== image.actif || image.cle !== $('carotte').dataset.cle) {
      image.actif = actif; image.cle = $('carotte').dataset.cle;
      $('carotte').querySelectorAll('button').forEach((b, i) =>
        i === actif ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current'));
    }

    if (grains.length || image.grains) peindreGrains(dt);
    image.grains = grains.length;

    boucle = vibre || dy || vitesse || seismes.length || grains.length || Math.abs(ecart) > 0.5 || entree < 1 ? requestAnimationFrame(image) : 0;
  }

  addEventListener('scroll', reveiller, { passive: true });
  let attente;
  const replanifier = () => { clearTimeout(attente); attente = setTimeout(mesurer, 60); };
  addEventListener('resize', replanifier);
  function demarrer() {
    debut = performance.now() + 250;
    new ResizeObserver(replanifier).observe($('terrain'));
    document.fonts.ready.then(() => { titres.forEach((t) => (t.l = 0)); mesurer(); });
  }

  /* Contour déchiré, stable pour une même graine. */
  function dechirure(graine) {
    const r = hasard(graine), haut = [], bas = [];
    for (let i = 0; i <= 26; i++) {
      const x = ((i + (i % 26 ? (r() - 0.5) * 0.8 : 0)) / 26) * 100;
      haut.push(`${x.toFixed(1)}% ${(r() * 16).toFixed(1)}px`);
      bas.unshift(`${x.toFixed(1)}% calc(100% - ${(r() * 16).toFixed(1)}px)`);
    }
    return `polygon(${haut.concat(bas).join(',')})`;
  }

  window.Terrain = { pincer, jaillir, premiere, fondSvg, monter, demarrer, seisme, pluie, eclats, dechirure, hasard, calme };
})();
