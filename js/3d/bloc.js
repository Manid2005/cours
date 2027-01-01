/* L'en-tête : un bloc de terrain arraché au sol. Une strate par semestre, épaisse de ses documents,
   et le nom en lettres de pierre posées dessus. */
(function () {
  'use strict';
  const M3 = window.Moteur3D;
  if (!M3) return;
  const THREE = window.THREE, T = window.Terrain, { ressort } = M3;
  const PROF = 4.4, NX = 40, NZ = 16;
  let L = 13.5; // largeur du bloc, réduite sur un écran étroit
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(26, 1, 1, 80);
  const pivot = new THREE.Group(), lettresG = new THREE.Group();
  pivot.add(lettresG); scene.add(pivot);

  const soleil = new THREE.DirectionalLight('#fff', 3), ambiance = new THREE.HemisphereLight('#fff', '#8a86b8', 2);
  soleil.castShadow = true; soleil.shadow.mapSize.set(2048, 2048); soleil.shadow.bias = -0.0006; soleil.shadow.normalBias = 0.03; soleil.shadow.radius = 5;
  Object.assign(soleil.shadow.camera, { left: -10, right: 10, top: 8, bottom: -8, near: 1, far: 50 });
  scene.add(soleil, soleil.target, ambiance);

  const bruit = (x, z, s) => Math.sin(x * 2.1 + s * 5.3) * Math.cos(z * 2.7 + s * 3.1) * 0.6 + Math.sin(x * 4.7 + z * 3.3 + s * 9.7) * 0.4;
  const pli = (x, z) => 0.17 * Math.sin(x * 0.55 + 0.7) + 0.07 * Math.sin(x * 1.25 + z * 0.8);
  /* Collines au fond, replat devant pour poser les lettres. */
  const relief = (x, z) => { const f = Math.max(0, Math.min(1, (0.35 - z) / 1.7)); return f * f * (0.5 + 0.55 * Math.sin(x * 0.8 + 2) + 0.24 * bruit(x * 0.8, z, 1)); };
  const hauteur = (x, z) => pli(x, z) + relief(x, z);

  /* ---- Strates ---- */
  let strates = [], montagne = null, choisir = null, visee = null, total = 1;

  function tranche(graine, retrait, dessus, dessous) {
    const r = T.hasard(graine), s = r() * 10, pos = [], uv = [], ref = [], plat = [], cote = [];
    const place = (i, k) => {
      const u = (i / NX) * 2 - 1, w = (k / NZ) * 2 - 1;
      const x = u * (L / 2) * retrait, z = w * (PROF / 2) * retrait;
      return [x + 0.17 * bruit(z, s, s) * Math.abs(u) ** 7, z + 0.17 * bruit(x, s, s) * Math.abs(w) ** 7];
    };
    const sommet = (i, k, haut, a) => { const [x, z] = place(i, k); ref.push([x, z, haut, a]); pos.push(x, 0, z); uv.push(0, 0); return ref.length - 1; };
    for (const haut of [1, 0]) {
      const d = ref.length;
      for (let k = 0; k <= NZ; k++) for (let i = 0; i <= NX; i++) sommet(i, k, haut, null);
      for (let k = 0; k < NZ; k++) for (let i = 0; i < NX; i++) {
        const a = d + k * (NX + 1) + i, b = a + 1, c = a + NX + 1, e = c + 1;
        haut ? plat.push(a, c, b, b, c, e) : plat.push(a, b, c, b, e, c);
      }
    }
    const tour = [];
    for (let i = 0; i < NX; i++) tour.push([i, NZ]); for (let k = NZ; k > 0; k--) tour.push([NX, k]);
    for (let i = NX; i > 0; i--) tour.push([i, 0]); for (let k = 0; k <= NZ; k++) tour.push([0, k]);
    let long = 0, prec = null;
    const bord = tour.map(([i, k]) => { const p = place(i, k); if (prec) long += Math.hypot(p[0] - prec[0], p[1] - prec[1]); prec = p; return [sommet(i, k, 1, long), sommet(i, k, 0, long)]; });
    for (let n = 0; n < bord.length - 1; n++) { const [a, b] = bord[n], [c, d] = bord[n + 1]; cote.push(a, b, c, c, b, d); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex([...plat, ...cote]); g.addGroup(0, plat.length, 0); g.addGroup(plat.length, cote.length, 1);
    g.epaissir = (e) => {
      const p = g.attributes.position, t = g.attributes.uv;
      ref.forEach(([x, z, haut, a], i) => { const y = haut ? dessus(x, z) : dessous(x, z, e); p.setY(i, y); if (a !== null) t.setXY(i, a * 1.35, y * 1.35); });
      p.needsUpdate = t.needsUpdate = true; g.computeVertexNormals(); g.computeBoundingSphere(); g.e = e;
    };
    return g;
  }

  const melange = (a, b, k) => new THREE.Color(a).lerp(new THREE.Color(b), k);

  function maj(liste, action) {
    choisir = action;
    const vides = !liste.length, l = vides ? [{ id: 'vierge', nom: '', n: 0, motif: 'td', roche: '#7fc64e', k: 0 }] : liste.slice(0, 16);
    const voulue = l.map((s) => 0.34 + 0.13 * Math.sqrt(s.n)), ech = Math.min(1.25, 3.1 / voulue.reduce((a, b) => a + b, 0));
    const anciennes = new Map(strates.map((s) => [s.id, s])), neuf = !strates.length;
    const cle = (s, i) => [L, i === 0, i, l.length].join();
    strates = l.map((d, i) => {
      let s = anciennes.get(d.id); anciennes.delete(d.id);
      if (!s) {
        s = { id: d.id, h: { x: neuf || vides ? voulue[i] * ech : 0.02, v: 0 }, y: { x: neuf ? 13 : 0, v: 0 }, avance: { x: 0, v: 0 }, lueur: { x: 0, v: 0 }, attente: neuf ? 0.15 + (l.length - 1 - i) * 0.11 : 0, mesh: new THREE.Mesh(new THREE.BufferGeometry(), [0, 1].map(() => new THREE.MeshStandardMaterial({ roughness: 0.92, flatShading: true }))) };
        s.mesh.castShadow = s.mesh.receiveShadow = true; s.mesh.userData.strate = s; pivot.add(s.mesh);
      }
      if (s.cle !== cle(s, i)) {
        s.cle = cle(s, i); s.mesh.geometry.dispose();
        s.mesh.geometry = tranche(d.id, 1 - (i / l.length) * 0.13, i ? pli : hauteur, (x, z, e) => pli(x, z) - e);
        s.mesh.geometry.epaissir(s.h.x);
      }
      s.but = voulue[i] * ech; s.nom = d.nom; s.n = d.n;
      const c = d.k % 2 ? melange(d.roche, '#1d1a33', 0.18) : melange(d.roche, '#ffffff', 0.1), [plat, cote] = s.mesh.material;
      plat.color.copy(i ? c : new THREE.Color(d.roche)); cote.color.copy(c);
      const m = M3.motif(d.motif); if (cote.map !== m) { cote.map = m; cote.needsUpdate = true; }
      return s;
    });
    for (const s of anciennes.values()) { pivot.remove(s.mesh); s.mesh.geometry.dispose(); s.mesh.material.forEach((m) => m.dispose()); }
    total = strates.reduce((a, s) => a + s.but, 0);
    if (!montagne || montagne.L !== L) {
      if (montagne) { pivot.remove(montagne.mesh); montagne.mesh.geometry.dispose(); }
      const m = new THREE.MeshStandardMaterial({ color: '#37315f', roughness: 0.85, flatShading: true });
      const g = tranche('racine', 0.86, pli, (x, z) => { const e = Math.max(Math.abs(x) / (L * 0.43), Math.abs(z) / (PROF * 0.43)); return pli(x, z) - 0.12 - Math.max(0, 1 - e ** 1.6) * (1.15 + 0.75 * bruit(x * 0.9, z, 4)); });
      g.epaissir(1);
      montagne = { L, y: montagne?.y || { x: 13, v: 0 }, mesh: new THREE.Mesh(g, [m, m]) };
      montagne.mesh.castShadow = true; pivot.add(montagne.mesh);
    }
    cadrer(); M3.salir(vue);
  }

  /* ---- Lettres ---- */
  const faceM = new THREE.MeshStandardMaterial({ color: '#1d1a33', roughness: 0.55 }), flancM = new THREE.MeshStandardMaterial({ color: '#f04028', roughness: 0.7 });
  let lettres = [], nomActuel = null, tombees = false;

  function forme(d) {
    const p = new THREE.ShapePath(); let x = 0, y = 0;
    for (const [, c, reste] of d.matchAll(/([MLHVQCZ])([^MLHVQCZ]*)/g)) {
      const n = (reste.match(/-?\d+/g) || []).map(Number);
      if (c === 'M') { [x, y] = n; p.moveTo(x, y); for (let i = 2; i < n.length; i += 2) p.lineTo(x = n[i], y = n[i + 1]); }
      else if (c === 'L') for (let i = 0; i < n.length; i += 2) p.lineTo(x = n[i], y = n[i + 1]);
      else if (c === 'H') for (const v of n) p.lineTo(x = v, y);
      else if (c === 'V') for (const v of n) p.lineTo(x, y = v);
      else if (c === 'Q') for (let i = 0; i < n.length; i += 4) p.quadraticCurveTo(n[i], n[i + 1], x = n[i + 2], y = n[i + 3]);
      else if (c === 'C') for (let i = 0; i < n.length; i += 6) p.bezierCurveTo(n[i], n[i + 1], n[i + 2], n[i + 3], x = n[i + 4], y = n[i + 5]);
    }
    return p.toShapes();
  }

  /* Renvoie false si un caractère manque : la page affiche alors le nom en HTML. */
  function nommer(nom) {
    const G = window.GLYPHES, mots = nom.trim().split(/\s+/), cle = nom + L;
    if ([...nom].some((c) => !/\s/.test(c) && !G.g[c])) { lettres.forEach((l) => lettresG.remove(l.g)); lettres = []; nomActuel = null; return false; }
    if (cle === nomActuel) return true;
    nomActuel = cle;
    // Si la taille change en pleine chute (mobile), les nouvelles lettres tombent aussi.
    const tomber = !T.calme.matches && (!tombees || lettres.some((l) => l.attente > 0 && !l.g.visible));
    lettres.forEach((l) => { lettresG.remove(l.g); l.m.geometry.dispose(); }); lettres = [];
    const etroit = L < 8, lignes = etroit ? mots : [mots.join(' ')];
    const larg = (s) => [...s].reduce((a, c) => a + (c === ' ' ? G.em * 0.36 : G.g[c][0] * 0.985), 0);
    const ech = Math.min((L * 0.93) / Math.max(...lignes.map(larg)), (etroit ? 1.25 : 1.75) / G.cap), cap = G.cap * ech;
    lignes.forEach((ligne, n) => {
      let x = (-larg(ligne) * ech) / 2;
      for (const c of ligne) {
        if (c === ' ') { x += G.em * 0.36 * ech; continue; }
        const [av, d] = G.g[c], w = av * ech;
        const geo = new THREE.ExtrudeGeometry(forme(d), { depth: 0.42 / ech, curveSegments: 7, bevelEnabled: true, bevelThickness: 0.035 / ech, bevelSize: 0.022 / ech, bevelSegments: 2 });
        geo.scale(ech, ech, ech); geo.translate(-w / 2, -cap / 2, -0.21);
        const m = new THREE.Mesh(geo, [faceM, flancM]); m.castShadow = m.receiveShadow = true;
        const g = new THREE.Group(); g.add(m); lettresG.add(g);
        const X = x + w / 2, Z = PROF / 2 - 0.72, etage = (lignes.length - 1 - n) * cap * 1.3;
        const pente = Math.atan((hauteur(X + 0.3, Z) - hauteur(X - 0.3, Z)) / 0.6);
        const l = { g, m, w, cap, base: new THREE.Vector3(X, hauteur(X, Z) + cap / 2 + etage - 0.03, Z), pente, p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Vector3(), w3: new THREE.Vector3(), etat: 'repos', pres: { x: 0, v: 0 }, attente: 0 };
        m.userData.lettre = l;
        if (tomber) { l.p.set((Math.random() - 0.5) * 2, 9 + Math.random() * 2, 0); l.r.set((Math.random() - 0.5) * 2, Math.random() - 0.5, (Math.random() - 0.5) * 2.4); l.etat = 'chute'; l.attente = 1 + strates.length * 0.1 + lettres.length * 0.075; l.g.visible = false; }
        lettres.push(l); x += w;
      }
    });
    tombees = true; M3.salir(vue);
    return true;
  }

  function bougerLettre(l, dt) {
    if (l.attente > 0) {
      l.attente -= dt;
      if (l.etat === 'retour') return; // posée, elle patiente avant de regagner sa place
      if (l.attente > 0) { l.g.visible = false; return; }
      l.g.visible = true;
    }
    if (l.etat === 'chute') {
      l.v.y -= 24 * dt; l.p.addScaledVector(l.v, dt); l.r.addScaledVector(l.w3, dt);
      const x = l.base.x + l.p.x, z = l.base.z + l.p.z, dessus = Math.abs(x) < L / 2 && Math.abs(z) < PROF / 2;
      const sol = dessus ? hauteur(x, z) - hauteur(l.base.x, l.base.z) : -99;
      if (l.p.y < sol && l.p.y > sol - 1.3 && l.v.y < 0) {
        const choc = -l.v.y; l.p.y = sol; l.v.y = choc * 0.36; l.v.x *= 0.7; l.v.z *= 0.7;
        l.w3.set(-l.r.x * 4, -l.r.y * 4, -l.r.z * 4 - l.v.x * 0.4);
        if (choc > 3) { secouer(Math.min(1, choc / 14)); for (const s of strates) s.y.v -= Math.min(2.4, choc * 0.14); }
        for (const o of lettres) if (o !== l && o.etat === 'repos' && Math.abs(o.base.x - x) < (o.w + l.w) * 0.55 && choc > 4) pousser(o, l.v.x * 0.5, 2 + choc * 0.16);
        if (choc < 1.5) { l.etat = 'retour'; l.attente = Math.hypot(l.p.x, l.p.z) > 0.2 ? 0.5 : 0; }
      } else if (l.p.y < -7.5) {
        // Tombée du bloc : elle frappe le vrai sol de la page, puis revient du ciel.
        const e = ecran(l.g); T.pincer(e.x, 0, 15); T.jaillir(e.x, document.getElementById('terrain').getBoundingClientRect().top, [T.premiere(), '#1d1a33'], 26, 9);
        l.p.set(0, 9, 0); l.v.set(0, 0, 0); l.r.set(1, 0.5, 1); l.w3.set(0, 0, 0); l.attente = 0.5; l.g.visible = false;
      }
    } else if (l.etat === 'retour') {
      const k = 1 - Math.exp(-dt * 7), d = Math.hypot(l.p.x, l.p.z);
      l.p.x -= l.p.x * k; l.p.z -= l.p.z * k; l.p.y = d > 0.02 ? Math.abs(Math.sin(d * 5)) * Math.min(0.45, d * 0.35) : 0;
      l.r.multiplyScalar(1 - k);
      if (d < 0.01 && l.r.length() < 0.01) { l.p.set(0, 0, 0); l.r.set(0, 0, 0); l.etat = 'repos'; }
    }
    // Sous la souris, les lettres au repos s'avancent comme une vague.
    let but = 0;
    if (l.etat === 'repos' && pointeur.la && !pointeur.prise) { const d = (pointeur.x - l.base.x) / 1.15, e = (pointeur.y - l.base.y) / 1.5; but = Math.exp(-d * d - e * e); }
    const q = ressort(l.pres, but, 130, 13, dt);
    l.g.position.set(l.base.x + l.p.x, l.base.y + l.p.y + q * 0.2 + (strates[0]?.y.x || 0) * (l.etat === 'repos' ? 1 : 0), l.base.z + l.p.z + q * 0.55);
    l.g.rotation.set(l.r.x - q * 0.22, l.r.y + q * (pointeur.x - l.base.x) * 0.3, l.r.z + l.pente);
  }
  const pousser = (l, x, y) => { l.etat = 'chute'; l.v.set(x, y, 0); l.w3.set((Math.random() - 0.5) * 3, 0, -x * 1.2); l.attente = 0; };

  /* ---- Souris ---- */
  const rayon = new THREE.Raycaster(), ndc = new THREE.Vector2(), plan = new THREE.Plane(), v3 = new THREE.Vector3();
  const pointeur = { la: false, x: 0, y: 0, nx: 0, ny: 0, prise: null };
  const tourne = { x: 0, v: 0 }, penche = { x: 0, v: 0 };
  let tire = 0, secousse = 0, deroule = 0;
  const secouer = (f) => { secousse = Math.min(1, secousse + f * 0.5); };

  function viser(e) {
    const r = vue.canvas.getBoundingClientRect();
    pointeur.nx = ((e.clientX - r.left) / r.width) * 2 - 1; pointeur.ny = 1 - ((e.clientY - r.top) / r.height) * 2;
    rayon.setFromCamera(ndc.set(pointeur.nx, pointeur.ny), camera);
  }
  function sur(z) { // point du plan des lettres, en coordonnées du bloc
    plan.setFromNormalAndCoplanarPoint(v3.set(0, 0, 1).applyQuaternion(pivot.quaternion).clone(), pivot.localToWorld(new THREE.Vector3(0, 0, z)));
    const p = rayon.ray.intersectPlane(plan, new THREE.Vector3());
    return p && pivot.worldToLocal(p);
  }
  function touche() {
    const h = rayon.intersectObjects([...lettres.filter((l) => l.g.visible).map((l) => l.m), ...strates.map((s) => s.mesh)], false)[0];
    return h ? h.object.userData : {};
  }
  const ecran = (o) => { const r = vue.canvas.getBoundingClientRect(); o.getWorldPosition(v3).project(camera); return { x: r.left + ((v3.x + 1) / 2) * r.width, y: r.top + ((1 - v3.y) / 2) * r.height }; };

  const etiquette = document.createElement('div');
  etiquette.className = 'etiquette'; etiquette.setAttribute('aria-hidden', 'true');

  function brancher(surface) {
    surface.prepend(vue.canvas); surface.append(etiquette); vue.canvas.className = 'bloc3d';
    if (surface._bloc) return; surface._bloc = true;
    const libre = (e) => !e.target.closest('a, button, .bio');
    surface.addEventListener('pointerdown', (e) => {
      if (!libre(e) || e.button) return;
      viser(e); const { lettre, strate } = touche();
      pointeur.prise = { lettre, strate, x: e.clientX, y: e.clientY, x0: e.clientX, chemin: 0, t: performance.now() };
      if (lettre) {
        const p = sur(lettre.base.z + 0.5); if (!p) return;
        lettre.etat = 'tenue'; lettre.attente = 0; lettre.v.set(0, 0, 0); pointeur.prise.ecart = p.sub(lettre.base).sub(lettre.p); pointeur.prise.ecart.z = 0;
      }
      surface.setPointerCapture(e.pointerId); surface.classList.add('tenu');
    });
    surface.addEventListener('pointermove', (e) => {
      viser(e); pointeur.la = e.pointerType === 'mouse';
      const p = sur(PROF / 2 - 0.5); if (p) { pointeur.x = p.x; pointeur.y = p.y; }
      const a = pointeur.prise;
      if (a) {
        const dx = e.clientX - a.x, t = performance.now(), dt = Math.max(0.008, (t - a.t) / 1000);
        a.chemin += Math.hypot(dx, e.clientY - a.y);
        if (a.lettre) {
          const q = sur(a.lettre.base.z + 0.5), l = a.lettre;
          if (q) { q.sub(l.base).sub(a.ecart); q.z = 0.5; q.y = Math.max(-0.2, q.y); const v = q.clone().sub(l.p).divideScalar(dt).clampLength(0, 22); l.v.lerp(v, 0.4); l.p.copy(q); l.r.z = -l.v.x * 0.035; l.r.x = l.v.y * 0.02; }
        } else { tire += dx * 0.009; tourne.v = (dx * 0.009) / dt * 0.3; }
        a.x = e.clientX; a.y = e.clientY; a.t = t;
      } else {
        const o = libre(e) && pointeur.la ? touche() : {};
        visee = o.strate?.nom ? o.strate : null;
        surface.style.cursor = o.lettre ? 'grab' : visee ? 'pointer' : '';
        etiquette.classList.toggle('vu', !!visee);
        if (visee) {
          etiquette.textContent = `${visee.nom}, ${visee.n} document${visee.n > 1 ? 's' : ''}`;
          const r = surface.getBoundingClientRect(); etiquette.style.transform = `translate(${Math.min(r.width - 210, e.clientX - r.left + 18)}px,${e.clientY - r.top - 46}px)`;
        }
      }
      if (T.calme.matches) M3.salir(vue);
    });
    const lacher = (annule) => () => {
      const a = pointeur.prise; if (!a) return;
      pointeur.prise = null; surface.classList.remove('tenu');
      if (a.lettre) {
        const l = a.lettre;
        if (a.chemin < 6) { l.v.set(0, 7.5, 0); l.w3.set((Math.random() - 0.5) * 9, (Math.random() - 0.5) * 9, 0); }
        else { if (performance.now() - a.t > 90) l.v.set(0, 0, 0); l.v.z = 0; l.w3.set(l.v.y * 0.2, 0, -l.v.x * 0.35); }
        l.etat = T.calme.matches ? 'repos' : 'chute'; if (T.calme.matches) { l.p.set(0, 0, 0); l.r.set(0, 0, 0); }
      } else if (!annule && a.chemin < 6 && a.strate?.nom) choisir?.(a.strate.id);
      M3.salir(vue);
    };
    surface.addEventListener('pointerup', lacher(false)); surface.addEventListener('pointercancel', lacher(true));
    surface.addEventListener('pointerleave', () => { pointeur.la = false; visee = null; etiquette.classList.remove('vu'); });
  }

  /* ---- Cadre et animation ---- */
  let recul = 20, centre = 0;
  function cadrer() {
    const haut = (L < 8 ? 3.1 : 2.1) + 0.3, bas = total + 1.9, f = Math.tan((camera.fov * Math.PI) / 360);
    const part = L < 8 ? 0.6 : 0.78; // part de la hauteur laissée au bloc, le texte occupe le reste
    const visible = Math.max((haut + bas) / part, (L * 1.16) / camera.aspect);
    recul = visible / (2 * f) + PROF / 2;
    centre = (haut - bas) / 2 + visible * (1 - part) * (L < 8 ? 0.42 : 0.36);
  }

  const vue = M3.ajouter({
    scene, camera, permanente: true,
    redim(l, h) {
      const large = l / h < 0.9 ? 5.6 : 13.5;
      if (large !== L) { L = large; const s = strates; if (s.length && vue.refaire) vue.refaire(); }
      cadrer();
    },
    animer(dt, t) {
      const calme = T.calme.matches, n = strates.length;
      deroule += (Math.max(0, Math.min(1, scrollY / (vue.ch || 800))) - deroule) * (calme ? 1 : 1 - Math.exp(-dt * 9));
      let y = 0;
      const iv = visee ? strates.indexOf(visee) : -1;
      strates.forEach((s, i) => {
        if (s.attente > 0 && !calme) { s.attente -= dt; s.mesh.visible = false; } else s.mesh.visible = true;
        const but = (iv < 0 ? 0 : i < iv ? 0.16 : i > iv ? -0.16 : 0) + deroule * ((n - 1) / 2 - i) * 0.75;
        if (calme) { s.h.x = s.but; s.y.x = but; s.avance.x = 0; s.lueur.x = +(s === visee); }
        else { if (!(s.attente > 0)) { ressort(s.h, s.but, 70, 9, dt); ressort(s.y, but, 95, 11, dt); } ressort(s.avance, s === visee ? 0.5 : 0, 150, 15, dt); ressort(s.lueur, s === visee ? 1 : 0, 120, 20, dt); }
      });
      if (montagne) { const b = deroule * (-(n + 1) / 2) * 0.75 + (visee ? -0.16 : 0); calme ? (montagne.y.x = b) : ressort(montagne.y, b, 80, 11, dt); }
      const bas = strates[n - 1]; // la plus ancienne se pose sur le rocher
      if (bas && montagne && bas.y.x < montagne.y.x) { bas.y.x = montagne.y.x; bas.y.v = Math.max(bas.y.v, montagne.y.v); }
      // Une strate qui tombe se pose sur la précédente, sans la traverser.
      for (let i = n - 2; i >= 0; i--) { const s = strates[i], d = strates[i + 1]; if (s.y.x < d.y.x) { s.y.x = d.y.x; if (s.v0 !== 1 && s.y.v < -4) { s.v0 = 1; secouer(0.35); } s.y.v = Math.max(s.y.v * -0.12, d.y.v); } }
      strates.forEach((s) => {
        const h = Math.max(0.02, s.h.x); if (Math.abs(h - s.mesh.geometry.e) > 0.002) s.mesh.geometry.epaissir(h);
        s.mesh.position.set(0, y + s.y.x, s.avance.x); y -= h;
        for (const m of s.mesh.material) { m.emissive.copy(m.color); m.emissiveIntensity = Math.max(0, s.lueur.x) * 0.3; }
      });
      if (montagne) montagne.mesh.position.y = y + montagne.y.x;
      for (const l of lettres) { if (calme && l.etat !== 'tenue') { l.attente = 0; l.g.visible = true; } bougerLettre(l, dt); }

      if (!pointeur.prise) tire *= Math.exp(-dt * 0.9); // le bloc revient doucement de face
      const butY = tire + (pointeur.la ? pointeur.nx * 0.16 : calme ? 0 : Math.sin(t * 0.35) * 0.1) + deroule * 0.5, butX = (pointeur.la ? -pointeur.ny * 0.06 : 0) + deroule * 0.35;
      calme ? (tourne.x = tire) : ressort(tourne, butY, 60, 12, dt); calme || ressort(penche, butX, 50, 11, dt);
      secousse *= Math.exp(-dt * 6);
      pivot.rotation.set(penche.x, tourne.x, calme ? 0 : Math.sin(t * 0.5) * 0.008 + Math.sin(t * 60) * secousse * 0.012);
      pivot.position.y = calme ? 0 : Math.sin(t * 0.8) * 0.07 - Math.abs(Math.sin(t * 45)) * secousse * 0.1;
      camera.position.set(0, centre + recul * 0.2, recul); camera.lookAt(0, centre, 0);
    },
  });

  /* Le soleil de la page éclaire vraiment le bloc. */
  function lumiere({ p, nuit, haut, bas, encre }) {
    const a = Math.PI * p;
    soleil.position.set(-Math.cos(a) * 11 + 1, 4 + Math.sin(a) * 9, 9);
    soleil.color.set(nuit > 0.5 ? '#b9c6ff' : '#fff2dc').lerp(new THREE.Color('#ff9a5c'), nuit > 0.5 ? 0 : (1 - Math.sin(a)) * 0.6);
    soleil.intensity = 2.9 - nuit * 1.3; ambiance.intensity = 1.9 - nuit * 0.75;
    ambiance.color.set(haut).lerp(new THREE.Color('#fff'), 0.55); ambiance.groundColor.set(bas).lerp(new THREE.Color('#6b65a0'), 0.5);
    faceM.color.set(encre); faceM.emissive.set(encre); faceM.emissiveIntensity = nuit * 0.35; M3.salir(vue);
  }

  window.Bloc = { brancher, maj, nommer, lumiere, vue };
})();
