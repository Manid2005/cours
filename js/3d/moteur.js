/* Un seul moteur Three.js pour toute la page. Chaque scène est peinte puis copiée dans son propre
   <canvas>, ce qui la garde parfaitement collée au contenu pendant le défilement. */
(function () {
  'use strict';
  const THREE = window.THREE, calme = window.Terrain.calme;
  let rendu;
  try {
    rendu = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    rendu.setClearColor(0, 0);
    rendu.shadowMap.enabled = true;
  } catch { window.Moteur3D = null; return; }

  const vues = new Set();
  let image = 0, avant = 0, qualite = Math.min(devicePixelRatio || 1, 1.75), lent = 0, W = 0, H = 0;

  /* vue : { construire(), redim(l, h), animer(dt, t), scene, camera, densite } */
  function ajouter(vue) {
    const canvas = document.createElement('canvas');
    canvas.setAttribute('aria-hidden', 'true');
    vue.canvas = canvas; vue.g = canvas.getContext('2d'); vue.visible = false; vue.sale = true;
    vue.oeil = new IntersectionObserver((l) => {
      vue.visible = l[l.length - 1].isIntersecting;
      if (!vue.visible) return;
      if (!vue.prete) { vue.prete = true; vue.construire?.(); }
      vue.sale = true; reveiller();
    }, { rootMargin: '60px' });
    vue.oeil.observe(canvas);
    vue.taille = new ResizeObserver(() => { vue.sale = true; reveiller(); }); vue.taille.observe(canvas);
    vues.add(vue);
    return vue;
  }
  function retirer(vue) {
    vue.oeil.disconnect(); vue.taille.disconnect(); vues.delete(vue);
    vue.scene?.traverse((o) => { o.geometry?.dispose(); for (const m of [o.material].flat()) if (m) m.dispose(); });
  }
  const reveiller = () => { if (!image) { avant = performance.now(); image = requestAnimationFrame(boucle); } };

  function boucle(t) {
    image = 0;
    const brut = t - avant, dt = Math.min(0.05, Math.max(0.001, brut / 1000)); avant = t;
    let actif = false;
    for (const v of vues) {
      if (!v.visible || !v.prete) continue;
      if (!v.canvas.isConnected) { if (!v.permanente) retirer(v); else v.visible = false; continue; }
      if (calme.matches && !v.sale) continue;
      v.sale = false; actif = true;
      peindre(v, dt, t / 1000);
    }
    // Si la machine peine, on baisse la finesse plutôt que la fluidité.
    lent = brut > 22 && brut < 200 ? lent + 1 : Math.max(0, lent - 0.5);
    if (lent > 45 && qualite > 0.6) { qualite *= 0.78; lent = 0; }
    if (actif && !calme.matches) image = requestAnimationFrame(boucle);
  }

  function peindre(v, dt, t) {
    const cl = v.canvas.clientWidth, ch = v.canvas.clientHeight;
    if (!cl || !ch) return;
    const q = Math.min(qualite * (v.densite || 1), 2200 / cl), w = Math.round(cl * q), h = Math.round(ch * q);
    if (v.canvas.width !== w || v.canvas.height !== h) { v.canvas.width = w; v.canvas.height = h; }
    if (v.cl !== cl || v.ch !== ch) { v.cl = cl; v.ch = ch; v.camera.aspect = cl / ch; v.redim?.(cl, ch); v.camera.updateProjectionMatrix(); }
    if (w > W || h > H) { W = Math.max(W, w); H = Math.max(H, h); rendu.setSize(W, H, false); }
    v.animer(dt, t);
    rendu.setViewport(0, 0, w, h); rendu.setScissor(0, 0, w, h); rendu.setScissorTest(true);
    rendu.render(v.scene, v.camera);
    v.g.clearRect(0, 0, w, h);
    v.g.drawImage(rendu.domElement, 0, H - h, w, h, 0, 0, w, h);
  }

  /* Ressort amorti, stable quel que soit le nombre d'images par seconde. */
  function ressort(s, but, raideur, frein, dt) {
    for (let n = Math.ceil(dt / 0.008), d = dt / n; n--;) { s.v += ((but - s.x) * raideur - s.v * frein) * d; s.x += s.v * d; }
    return s.x;
  }

  /* Motifs des cartes géologiques, en textures. */
  const textures = {};
  function motif(type) {
    if (textures[type]) return textures[type];
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 128, 128);
    g.strokeStyle = g.fillStyle = '#1d1a33'; g.lineWidth = 5; g.beginPath();
    const ligne = (...p) => { g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); };
    if (type === 'cours') { ligne(0, 32, 128, 32); ligne(0, 96, 128, 96); ligne(32, 32, 32, 96); ligne(96, 96, 96, 128); ligne(96, 0, 96, 32); }
    else if (type === 'td') for (const [x, y] of [[32, 32], [96, 32], [0, 96], [64, 96], [128, 96]]) { g.moveTo(x + 9, y); g.arc(x, y, 9, 0, 6.3); }
    else if (type === 'tp') for (const [x, y] of [[32, 32], [96, 96]]) { ligne(x - 18, y, x + 18, y); ligne(x, y - 18, x, y + 18); }
    else if (type === 'projet') for (let i = -128; i <= 128; i += 42.667) ligne(i, 128, i + 128, 0);
    else if (type === 'examen') for (const y of [32, 96]) { g.moveTo(0, y); g.bezierCurveTo(21, y - 30, 43, y - 30, 64, y); g.bezierCurveTo(85, y + 30, 107, y + 30, 128, y); }
    type === 'td' ? g.fill() : g.stroke();
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    return (textures[type] = t);
  }

  /* Studio de reflets : c'est lui qui donne leur nacre aux fossiles. */
  let reflets;
  function studio() {
    if (reflets) return reflets;
    const s = new THREE.Scene(), boite = new THREE.BoxGeometry();
    const mur = (c, f, x, y, z, l, h, p) => { const m = new THREE.Mesh(boite, new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(f) })); m.position.set(x, y, z); m.scale.set(l, h, p); s.add(m); };
    const fond = new THREE.Mesh(new THREE.SphereGeometry(20), new THREE.MeshBasicMaterial({ color: '#4a4570', side: THREE.BackSide })); s.add(fond);
    mur('#ffffff', 9, 0, 9, 4, 9, 0.4, 5); mur('#34b2c9', 7, -9, 1, 2, 0.4, 7, 5); mur('#fd9a52', 7, 9, 0, 3, 0.4, 6, 4); mur('#ffffff', 4, 2, 2, 10, 5, 3, 0.4); mur('#f04028', 4, 0, -9, 0, 9, 0.4, 5);
    const p = new THREE.PMREMGenerator(rendu); reflets = p.fromScene(s, 0.03).texture; p.dispose();
    return reflets;
  }

  window.Moteur3D = { ajouter, retirer, reveiller, ressort, motif, studio, salir: (v) => { v.sale = true; reveiller(); } };
})();
