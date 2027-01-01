/* Ammonites nacrées : une loge par document. On les fait rouler, une loge ouvre son document. */
(function () {
  'use strict';
  const M3 = window.Moteur3D;
  if (!M3) return;
  const THREE = window.THREE, T = window.Terrain, { ressort } = M3;
  const B = 0.125, PAS = 0.46, C = 13.2, TOUR = 22;
  const deja = new Set(); // documents dont la loge a déjà poussé

  /* Portion de coquille entre deux angles ; fermée aux deux bouts si c'est une loge. */
  function portion(a0, a1, k, pas, fermee) {
    const pos = [], uv = [], idx = [], n = Math.max(2, Math.ceil((a1 - a0) / pas)), R = (a) => k * Math.exp(B * a);
    const anneau = (a, f = 1) => {
      const ext = R(a), int = a > 6.283 ? R(a - 6.283) : 0, c = (ext + int) / 2, e = ((ext - int) / 2) * 1.05, cote = 1 + 0.045 * Math.cos(a * 27);
      for (let j = 0; j <= TOUR; j++) {
        const t = (j / TOUR) * 6.2832, r = c + Math.cos(t) * e * cote * f;
        pos.push(Math.cos(a) * r, Math.sin(a) * r, Math.sin(t) * e * 0.95 * cote * f); uv.push(a * 2.2, (j / TOUR) * 4);
      }
    };
    const rangs = [];
    if (fermee) { anneau(a0, 0.001); anneau(a0, 0.86); rangs.push(0, 0); }
    for (let i = 0; i <= n; i++) anneau(a0 + ((a1 - a0) * i) / n, fermee && (i === 0 || i === n) ? 0.95 : 1);
    if (fermee) { anneau(a1, 0.86); anneau(a1, 0.001); }
    const l = pos.length / 3 / (TOUR + 1);
    for (let i = 0; i < l - 1; i++) for (let j = 0; j < TOUR; j++) { const a = i * (TOUR + 1) + j, b = a + TOUR + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    return g;
  }

  function creer(docs, ouvrir) {
    const liste = docs.slice(0, 60), fin = C + liste.length * PAS, k = 1 / Math.exp(B * fin);
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(30, 1, 0.1, 20);
    const pivot = new THREE.Group(), coque = new THREE.Group(); pivot.add(coque); scene.add(pivot);
    camera.position.z = 4.5;
    let loges = [], vise = null, prise = null;
    const rot = { x: { x: T.calme.matches ? 0.25 : -1.6, v: 0 }, y: { x: T.calme.matches ? -0.45 : 3.4, v: 0 } }, libre = { x: 0, y: 0, vx: 0, vy: 0 };
    const rayon = new THREE.Raycaster(), ndc = new THREE.Vector2();

    const vue = M3.ajouter({
      scene, camera, densite: 1.2,
      construire() {
        scene.environment = M3.studio(); scene.environmentIntensity = 0.75;
        const cle = new THREE.DirectionalLight('#fff', 1.6); cle.position.set(-3, 4, 5); scene.add(cle);
        const roche = getComputedStyle(vue.canvas).getPropertyValue('--roche').trim() || '#7fc64e';
        // Décentrage de la spirale, pour qu'elle tourne autour de son vrai milieu.
        const b = new THREE.Box2(); for (let a = fin - 6.3; a <= fin; a += 0.05) b.expandByPoint(new THREE.Vector2(Math.cos(a), Math.sin(a)).multiplyScalar(k * Math.exp(B * a)));
        const c = b.getCenter(new THREE.Vector2()), t = b.getSize(new THREE.Vector2()); coque.position.set(-c.x, -c.y, 0); pivot.scale.setScalar(1.86 / Math.max(t.x, t.y));
        coque.add(new THREE.Mesh(portion(0.5, C, k, 0.05, false), new THREE.MeshPhysicalMaterial({ color: roche, roughness: 0.24, metalness: 0.35, iridescence: 1, iridescenceIOR: 1.9, iridescenceThicknessMinimum: 260, iridescenceThicknessMaximum: 260, clearcoat: 0.7, clearcoatRoughness: 0.2, side: THREE.DoubleSide })));
        loges = liste.map((d, i) => {
          const a = C + i * PAS, g = portion(a + 0.018, a + PAS - 0.018, k, 0.05, true); g.computeBoundingSphere();
          const o = g.boundingSphere.center.clone(); g.translate(-o.x, -o.y, -o.z);
          const m = new THREE.Mesh(g, new THREE.MeshPhysicalMaterial({ color: '#fbfdfd', map: M3.motif(d.type), roughness: 0.38, iridescence: 0.55, iridescenceIOR: 1.6, clearcoat: 0.4, side: THREE.DoubleSide, emissive: '#ffe619', emissiveIntensity: 0 }));
          const l = { id: d.id, m, o, dir: new THREE.Vector3(Math.cos(a + PAS / 2), Math.sin(a + PAS / 2), 0), e: { x: deja.has(d.id) || T.calme.matches ? 1 : 0, v: 0 }, s: { x: 0, v: 0 }, attente: deja.has(d.id) ? 0 : 0.35 + i * 0.045 };
          deja.add(d.id); m.userData.loge = l; coque.add(m); return l;
        });
      },
      animer(dt, t) {
        const calme = T.calme.matches;
        for (const l of loges) {
          if (l.attente > 0) l.attente -= dt; else if (!calme) ressort(l.e, 1, 170, 12, dt);
          calme ? (l.s.x = +(l.id === vise)) : ressort(l.s, l.id === vise ? 1 : 0, 260, 15, dt);
          l.m.position.copy(l.o).addScaledVector(l.dir, l.s.x * 0.13); l.m.scale.setScalar(Math.max(0.001, l.e.x) * (1 + l.s.x * 0.06));
          l.m.material.emissiveIntensity = Math.max(0, l.s.x) * 0.75;
        }
        if (!prise && !calme) { libre.x += libre.vx * dt; libre.y += libre.vy * dt; const f = Math.exp(-dt * 1.6); libre.vx *= f; libre.vy *= f; if (Math.abs(libre.vx) + Math.abs(libre.vy) < 0.4) { const r = Math.exp(-dt * 0.7); libre.x *= r; libre.y = Math.atan2(Math.sin(libre.y), Math.cos(libre.y)) * r; } }
        const bx = 0.25 + libre.x + (calme ? 0 : Math.sin(t * 0.7) * 0.07), by = -0.45 + libre.y + (calme ? 0 : Math.sin(t * 0.45) * 0.3);
        if (calme) { rot.x.x = bx; rot.y.x = by; } else { ressort(rot.x, bx, 60, 10, dt); ressort(rot.y, by, 60, 10, dt); }
        pivot.rotation.set(rot.x.x, rot.y.x, calme ? 0 : Math.sin(t * 0.3) * 0.12);
      },
    });
    const c = vue.canvas; c.classList.add('expose', 'expose3d');
    const dessous = (e) => {
      const r = c.getBoundingClientRect(); rayon.setFromCamera(ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), camera);
      return rayon.intersectObjects(coque.children, false)[0]?.object.userData.loge?.id ?? null;
    };
    const marquer = (id) => { if (vise === id) return; vise = id; c.closest('.cavite')?.querySelectorAll('.doc').forEach((d) => d.classList.toggle('vise', d.id === 'd-' + id)); M3.salir(vue); };
    c._viser = marquer;
    c.onpointerdown = (e) => { prise = { x: e.clientX, y: e.clientY, t: performance.now(), chemin: 0, id: dessous(e) }; libre.vx = libre.vy = 0; c.setPointerCapture(e.pointerId); };
    c.onpointermove = (e) => {
      if (!prise) { const id = dessous(e); marquer(id); c.style.cursor = id ? 'pointer' : ''; return; }
      const t = performance.now(), dt = Math.max(0.008, (t - prise.t) / 1000), dx = (e.clientX - prise.x) * 0.012, dy = (e.clientY - prise.y) * 0.012;
      libre.y += dx; libre.x += dy; libre.vy = libre.vy * 0.6 + (dx / dt) * 0.4; libre.vx = libre.vx * 0.6 + (dy / dt) * 0.4;
      prise.chemin += Math.abs(dx) + Math.abs(dy); prise.x = e.clientX; prise.y = e.clientY; prise.t = t; M3.salir(vue);
    };
    c.onpointerup = () => { const p = prise; prise = null; if (p && p.chemin < 0.07 && p.id) ouvrir(p.id); };
    c.onpointercancel = () => { prise = null; };
    c.onpointerleave = () => { if (!prise) marquer(null); };
    return c;
  }
  window.Fossile3D = { creer };
})();
