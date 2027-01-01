/* Interface. Tout texte venant des données passe par textContent. */
(function () {
  'use strict';
  const M = window.Modele, T = window.Terrain, V = window.Vivant, { MAX, Erreur, ...G } = window.Magasins;
  const $ = (id) => document.getElementById(id);
  const ROCHES = [
    ['#812b92', true], ['#34b2c9'], ['#7fc64e'], ['#fd9a52'], ['#ffe619'], ['#f26c5a'], ['#67a599'], ['#cb8c37'],
  ];
  const S = {
    archive: M.vide(), magasin: null, edition: false, ouverts: new Set(), replies: new Set(),
    filtre: { texte: '', types: [], favoris: false },
  };

  /* ---- Outils DOM ---- */
  function h(nom, props, ...enfants) {
    const svg = ['svg', 'path', 'rect', 'g'].includes(nom);
    const e = svg ? document.createElementNS('http://www.w3.org/2000/svg', nom) : document.createElement(nom);
    for (const [k, v] of Object.entries(props || {})) {
      if (v == null || v === false) continue;
      if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else if (k === 'style') for (const [p, x] of Object.entries(v)) e.style.setProperty(p, x);
      else if (k === 'value') e.value = v;
      else e.setAttribute(k, v === true ? '' : v);
    }
    e.append(...enfants.flat(9).filter((x) => x != null && x !== false));
    return e;
  }
  const bouton = (texte, onclick, classe = 'eclat', props = {}) => h('button', { type: 'button', class: classe, onclick, ...props }, texte);
  const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;
  const jour = (d) => {
    const x = new Date(d + 'T12:00');
    return isNaN(x) ? '' : x.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
  };
  const aujourdhui = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
  let minuteur;
  function avis(texte) {
    const a = $('avis');
    a.textContent = texte; a.classList.add('vu');
    clearTimeout(minuteur); minuteur = setTimeout(() => a.classList.remove('vu'), 3500 + texte.length * 40);
  }

  /* ---- Enregistrement : une opération à la fois, l'écran ne change qu'après succès ---- */
  let file = Promise.resolve(), enCours = 0;
  function enregistrer(fn) {
    enCours++;
    const p = file.then(async () => {
      const suite = structuredClone(S.archive);
      fn(suite);
      await S.magasin.save(suite);
      S.archive = suite;
      rendre();
    }).finally(() => enCours--);
    file = p.catch(() => {});
    return p;
  }
  let televersement = 0;
  addEventListener('beforeunload', (e) => { if (enCours || televersement) e.preventDefault(); });
  const retirer = (d) => d.fichier && S.magasin.removeFile(d.fichier.path, d.prive)
    .catch(() => avis('Document retiré, mais son fichier est resté dans le stockage.'));

  /* ---- Rendu ---- */
  function rendre() {
    const visibles = M.filtrer(S.archive, S.filtre);
    surface(); outils();
    const couches = $('couches');
    const niveaux = S.archive.niveaux;
    const blocs = [];
    for (let i = niveaux.length - 1; i >= 0; i--) {
      const b = niveau(niveaux[i], i, visibles);
      if (b) blocs.push(b);
    }
    if (!niveaux.length) blocs.push(invitation());
    else if (visibles && !visibles.size) blocs.push(bande('rien', 'vide', '#b9cdd6', 'invite',
      h('h2', {}, 'Aucun document ne correspond'), h('p', {}, 'Essaie un autre mot ou retire un filtre.'),
      bouton('Effacer la recherche', () => { S.filtre = { texte: '', types: [], favoris: false }; $('recherche').value = ''; legende(); rendre(); })));
    blocs.push(socle());
    couches.replaceChildren(...blocs);
    document.title = S.archive.profil.nom + ', archive de cours';
    T.monter();
    V.eclairer();
  }

  function bande(graine, motif, teinte, classe, ...contenu) {
    return h('div', { class: 'bande ' + classe, style: { '--teinte': teinte } }, T.fondSvg(graine, motif), contenu);
  }

  function invitation() {
    const moi = S.magasin.modifiable;
    return bande('depart', 'td', '#7fc64e', 'invite',
      h('h2', {}, moi ? 'Le terrain est vierge' : 'Rien à voir pour le moment'),
      h('p', {}, moi
        ? 'Ajoute ton premier niveau, par exemple L1 et ses deux semestres. Chaque cours ou TP déposé épaissira sa couche.'
        : "Cette archive n'a pas encore de document public."),
      moi && bouton('Ajouter un niveau', () => ficheNiveau()),
      bouton('Voir un exemple', () => { location.search = '?exemple'; }, 'eclat clair'));
  }

  function socle() {
    const g = S.magasin.genre;
    const texte = {
      local: 'Ton archive est enregistrée dans ce navigateur, sur cet appareil. Connecte GitHub pour la mettre en ligne et la retrouver partout.',
      github: 'Archive connectée à GitHub. Tes changements sont en ligne après une minute environ.',
      public: '', exemple: '',
    }[g];
    const pied = h('footer', { class: 'bande socle' }, T.fondSvg('socle', 'vide'),
      h('div', { class: 'coulee' }),
      texte && h('p', {}, texte),
      h('div', { class: 'cavite-actions' },
        (g === 'local' || g === 'public') && bouton(g === 'local' ? 'Connecter GitHub' : 'Accès propriétaire', ficheConnexion, g === 'local' ? 'eclat clair' : 'nu'),
        g === 'github' && bouton('Me déconnecter', deconnecter, 'nu')));
    window.Basalte?.installer(pied.querySelector('.coulee'));
    return pied;
  }

  function surface() {
    const p = S.archive.profil, moi = S.magasin.modifiable;
    const lien = (url, texte) => M.lienSur(url) && h('a', { class: 'eclat', href: M.lienSur(url), target: '_blank', rel: 'noopener me' }, texte);
    const photo = h('img', { class: 'portrait', alt: 'Portrait de ' + p.nom, hidden: true });
    if (p.photo) S.magasin.getFile(p.photo, false).then((b) => {
      photo.onload = () => URL.revokeObjectURL(photo.src);
      photo.src = URL.createObjectURL(b); photo.hidden = false;
    }).catch(() => {});
    const bio = p.bio || (moi ? "Présente-toi en deux phrases : ta formation, ce que tu aimes construire." : '');
    const nom = h('h1', { class: 'compact', 'data-plafond': 300 }, p.nom);
    $('surface').replaceChildren(
      h('div', { class: 'identite' }, photo, h('div', {},
        bio && h('p', { class: 'bio' }, bio),
        h('div', { class: 'liens' },
          lien(p.github, 'GitHub'), lien(p.linkedin, 'LinkedIn'),
          p.email && h('a', { class: 'eclat', href: 'mailto:' + encodeURIComponent(p.email).replace('%40', '@') }, "M'écrire"),
          p.cv && bouton('Voir mon CV', () => lire({ id: '', titre: 'CV de ' + p.nom, fichier: p.cv, type: 'cours' })),
          moi && (S.edition || !p.github || !p.linkedin) && bouton(p.github || p.linkedin ? 'Modifier le profil' : 'Ajouter mon GitHub et mon LinkedIn', ficheProfil, 'eclat clair')))),
      nom, derrick());
    bloc3d(p.nom);
    V.ciel($('surface'));
  }

  /* Le bloc en volume : une strate par semestre, la plus récente au-dessus. */
  function bloc3d(nom) {
    const B = window.Bloc, s = $('surface');
    if (!B) return;
    const liste = [];
    S.archive.niveaux.forEach((n, i) => n.semestres.forEach((x, j) => liste.unshift({
      id: x.id, nom: n.nom + ', ' + x.nom, n: M.docsDe(x).length, motif: motifDominant(x), roche: ROCHES[i % ROCHES.length][0], k: n.semestres.length - 1 - j,
    })));
    B.brancher(s);
    const poser = () => {
      B.maj(liste, (id) => $('s-' + id)?.scrollIntoView({ behavior: T.calme.matches ? 'auto' : 'smooth' }));
      s.classList.toggle('en3d', B.nommer(nom));
    };
    B.vue.refaire = poser; poser();
    s.classList.add('avec-bloc');
  }

  function derrick() {
    const s = h('svg', { class: 'derrick', viewBox: '0 0 84 190', 'aria-hidden': 'true' },
      h('path', { d: 'M12 190L36 14H48L72 190M18 146H66M24 102H60M30 58H54M18 146L60 102M66 146L24 102M24 102L54 58M60 102L30 58M30 58L48 14M54 58L36 14M30 14H54M42 14V190', fill: 'none', stroke: 'currentColor', 'stroke-width': 4, 'stroke-linejoin': 'round' }));
    return s;
  }

  function outils() {
    $('outils').replaceChildren(...[
      S.magasin.modifiable && S.edition && bouton('Ajouter un niveau', () => ficheNiveau(), 'eclat clair'),
      S.magasin.modifiable && bouton(S.edition ? 'Terminer' : 'Organiser', () => { S.edition = !S.edition; rendre(); }),
    ].filter(Boolean));
  }

  function legende() {
    const motif = (t) => h('svg', { class: 'logo', viewBox: '0 0 24 24', 'aria-hidden': 'true' }, h('path', { d: M.LOGOS[t] }));
    $('legende').replaceChildren(
      ...Object.entries(M.TYPES).map(([t, nom]) => h('button', {
        type: 'button', 'aria-pressed': String(S.filtre.types.includes(t)),
        onclick: () => {
          const l = S.filtre.types;
          S.filtre.types = l.includes(t) ? l.filter((x) => x !== t) : [...l, t];
          legende(); rendre(); $('legende').querySelector(`[data-t=${t}]`).focus();
        }, 'data-t': t,
      }, motif(t), nom)),
      h('button', {
        type: 'button', 'data-t': 'favoris', 'aria-pressed': String(S.filtre.favoris),
        onclick: () => { S.filtre.favoris = !S.filtre.favoris; legende(); rendre(); $('legende').querySelector('[data-t=favoris]').focus(); },
      }, 'Favoris'));
  }

  function niveau(n, i, visibles) {
    const [roche, sombre] = ROCHES[i % ROCHES.length];
    const semestres = [...n.semestres].reverse().map((s, k) => semestre(n, s, k, roche, visibles)).filter(Boolean);
    if (visibles && !semestres.length) return null;
    const total = M.docsDe(n).length;
    return h('section', { class: sombre ? 'sombre' : '', style: { '--roche': roche }, 'aria-label': n.nom },
      h('div', { class: 'bande tete', style: { '--teinte': roche, '--force': 0 } }, T.fondSvg(n.id, 'vide'),
        h('div', { class: 'ligne-titre' }, h('h2', { class: 'compact', 'data-plafond': 250 }, n.nom)),
        h('p', { class: 'niveau-info' }, n.annee && h('span', {}, n.annee), h('span', {}, pluriel(total, 'document')),
          S.edition && [
            bouton('Modifier ce niveau', () => ficheNiveau(n), 'nu'),
            bouton('Ajouter un semestre', () => ficheSemestre(n), 'nu')])),
      semestres);
  }

  function motifDominant(noeud) {
    const c = {};
    for (const d of M.docsDe(noeud)) c[d.type] = (c[d.type] || 0) + 1;
    return Object.keys(c).sort((a, b) => c[b] - c[a])[0] || 'vide';
  }

  function semestre(n, s, k, roche, visibles) {
    const mods = s.modules.filter((m) => !visibles || visibles.has(m.id));
    if (visibles && !mods.length) return null;
    const teinte = `color-mix(in oklab, ${roche}, ${k % 2 ? '#1d1a33 12%' : '#ffffff 16%'})`;
    return h('section', {
      class: 'bande semestre', id: 's-' + s.id, style: { '--teinte': teinte },
      'data-tranche': n.nom + ', ' + s.nom, 'data-teinte': teinte, 'aria-label': n.nom + ', ' + s.nom,
    }, T.fondSvg(s.id, motifDominant(s)), V.enfouir(mods),
      h('div', { class: 'semestre-tete' }, h('h3', {}, s.nom),
        S.edition && [
          bouton('Modifier ce semestre', () => ficheSemestre(n, s), 'nu'),
          bouton('Ajouter un module', () => ficheModule(s), 'nu')]),
      mods.length ? h('ul', {}, mods.map((m) => module(m, visibles)))
        : h('p', { class: 'rien' }, 'Aucun module. ', S.magasin.modifiable && !S.edition && bouton('Ajouter un module', () => ficheModule(s), 'nu')));
  }

  function echantillon(docs) {
    const l = 24, max = 24, vus = docs.slice(0, max), w = vus.length * l;
    return h('svg', { class: 'echantillon', viewBox: `-1 -1 ${w + 2} 36`, width: w + 2, 'aria-hidden': 'true', preserveAspectRatio: 'xMinYMid meet' },
      vus.map((d, i) => h('g', {}, ...['fond', 'trait'].map((c) => h('rect', { class: c, x: i * l, width: l, height: 34 })),
        h('path', { class: 'logo', d: M.LOGOS[d.type], transform: `translate(${i * l + 3.6} 8.6) scale(.7)` }))));
  }

  const trier = (docs) => [...docs].sort((a, b) =>
    Object.keys(M.TYPES).indexOf(a.type) - Object.keys(M.TYPES).indexOf(b.type) || a.titre.localeCompare(b.titre, 'fr', { numeric: true }));

  function module(m, visibles) {
    const docs = trier(visibles ? visibles.get(m.id) : m.docs);
    const filtreActif = visibles && docs.length > 0;
    const ouvert = S.ouverts.has(m.id) || filtreActif;
    const li = h('li', { class: 'module' + (ouvert ? ' ouvert' : ''), id: 'm-' + m.id, style: { '--n': Math.min(docs.length, 24) } });
    const cavite = h('div', { class: 'cavite', style: { 'clip-path': T.dechirure(m.id) } });
    const remplir = () => cavite.replaceChildren(...contenu(m, docs, visibles));
    if (ouvert) remplir();
    const veine = h('button', {
      type: 'button', class: 'veine', 'aria-expanded': String(!!ouvert), 'aria-controls': 'f-' + m.id,
      onclick: (e) => basculer(li, m, veine, remplir, e),
    }, h('span', { class: 'nom' }, m.nom), docs.length ? echantillon(docs) : h('span', { class: 'rien' }, 'Vide'));
    veine.setAttribute('aria-label', `${m.nom}, ${pluriel(docs.length, 'document')}`);
    li.append(veine, h('div', { class: 'faille', id: 'f-' + m.id }, h('div', {}, cavite)));
    if (S.magasin.modifiable) depot(li, cavite, m);
    return li;
  }

  async function basculer(li, m, veine, remplir, e) {
    if (li.classList.contains('ouvert')) {
      li.classList.remove('ouvert'); S.ouverts.delete(m.id); veine.setAttribute('aria-expanded', 'false');
      return;
    }
    S.ouverts.add(m.id); veine.setAttribute('aria-expanded', 'true');
    remplir();
    const r = veine.getBoundingClientRect();
    const x = e.clientX || r.left + 60;
    if (!T.calme.matches) {
      const f = fissure(x, m.id); veine.append(f);
      await new Promise((ok) => setTimeout(ok, 210));
      setTimeout(() => f.remove(), 240);
      T.eclats(x, r.bottom, getComputedStyle(li).getPropertyValue('--roche'));
      T.seisme(x, r.bottom + scrollY);
    }
    if (S.ouverts.has(m.id)) li.classList.add('ouvert');
  }

  function fissure(x, graine) {
    const r = T.hasard(graine + 'f');
    const cote = (fin) => {
      let d = `M${x} 13`;
      for (let i = 1; i <= 22; i++) d += `L${(x + ((fin - x) * i) / 22).toFixed(0)} ${(3 + r() * 20).toFixed(0)}`;
      return h('path', { d, pathLength: 1 });
    };
    return h('svg', { class: 'fissure', viewBox: `0 0 ${innerWidth} 26`, preserveAspectRatio: 'none', 'aria-hidden': 'true' }, cote(0), cote(innerWidth));
  }

  /* Dans un module, un rayon repliable par type : Cours, TD, TP, Projet, Examen. */
  function rayons(m, docs, visibles) {
    return Object.entries(M.TYPES).map(([t, nom]) => {
      const liste = docs.filter((d) => d.type === t), cle = m.id + t;
      return liste.length > 0 && h('details', {
        class: 'rayon', open: !!visibles || !S.replies.has(cle),
        ontoggle: (e) => { if (!visibles) S.replies[e.currentTarget.open ? 'delete' : 'add'](cle); },
      }, h('summary', {},
        h('svg', { class: 'logo', viewBox: '0 0 24 24', 'aria-hidden': 'true' }, h('path', { d: M.LOGOS[t] })),
        h('h4', {}, nom), h('span', { class: 'nombre' }, pluriel(liste.length, 'document'))),
      h('ul', {}, liste.map((d) => ligneDoc(m, d))));
    });
  }

  function contenu(m, docs, visibles) {
    const moi = S.magasin.modifiable;
    return [
      docs.length ? h('div', { class: 'vitrine' }, h('div', { class: 'rayons' }, rayons(m, docs, visibles)),
        docs.length > 1 && V.exposer(docs, (id) => ouvrirDoc(docs.find((d) => d.id === id))))
        : h('p', { class: 'cavite-vide' }, moi ? 'Dépose ici tes cours, TD et TP : PDF, code, images, archives.' : 'Ce module ne contient pas de document public.'),
      visibles && docs.length < m.docs.length && h('p', { class: 'doc-info' }, `${pluriel(docs.length, 'document')} sur ${m.docs.length}`),
      moi && h('div', { class: 'cavite-actions' },
        bouton('Ajouter des fichiers', () => choisir(m), 'eclat clair'),
        bouton('Ajouter un lien', () => ficheLien(m), 'nu'),
        S.edition && bouton('Modifier ce module', () => ficheModule(null, m), 'nu')),
    ].filter(Boolean);
  }

  const ETOILE = 'M12 3l2.7 5.8 6.3.8-4.6 4.4 1.2 6.3L12 17.2 6.4 20.3l1.2-6.3L3 9.6l6.3-.8z';
  function ligneDoc(m, d) {
    const r = T.hasard(d.id), j = () => 4 + r() * 9;
    const forme = `M${j()} ${j()}L${24 + r() * 8} ${1 + r() * 4}L${54 - j()} ${j()}L${52 - r() * 4} ${20 + r() * 6}L${54 - j()} ${42 - j()}L${24 + r() * 8} ${41 - r() * 4}L${j()} ${42 - j()}L${1 + r() * 4} ${20 + r() * 6}Z`;
    const moi = S.magasin.modifiable;
    const etoile = () => h('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' }, h('path', { d: ETOILE }));
    const montrer = (id) => (e) => { const a = e.currentTarget.closest('.cavite').querySelector('.expose'); if (a) V.viser(a, id); };
    return h('li', { class: 'doc', id: 'd-' + d.id, onpointerenter: montrer(d.id), onpointerleave: montrer(null), onfocusin: montrer(d.id) },
      h('button', { type: 'button', class: 'doc-ouvrir', onclick: () => ouvrirDoc(d) },
        h('svg', { class: 'caillou', viewBox: '0 0 54 42', 'aria-hidden': 'true' }, h('path', { class: 'fond', d: forme }), h('path', { class: 'logo', d: M.LOGOS[d.type], transform: 'translate(15 9)' })),
        h('span', {}, h('span', { class: 'doc-titre' }, d.titre),
          h('span', { class: 'doc-info' }, h('span', {}, M.TYPES[d.type]),
            d.fichier ? h('span', {}, [M.extension(d.fichier.nom).toUpperCase(), M.taille(d.fichier.taille)].filter(Boolean).join(', ')) : h('span', {}, 'Lien vers ' + new URL(M.lienSur(d.url) || 'https://lien.invalide').hostname),
            d.date && h('span', {}, jour(d.date)), d.prive && h('span', { class: 'prive' }, 'Privé')))),
      h('div', { class: 'doc-actions' },
        moi ? h('button', {
          type: 'button', class: 'etoile', 'aria-pressed': String(!!d.favori), 'aria-label': 'Favori : ' + d.titre,
          onclick: async () => {
            try { await enregistrer((a) => { const x = M.trouverDoc(a, d.id); if (x) x.doc.favori = !x.doc.favori; }); document.querySelector(`#d-${d.id} .etoile`)?.focus(); }
            catch (e) { avis(e.message); }
          },
        }, etoile()) : d.favori && h('span', { class: 'etoile fixe', role: 'img', 'aria-label': 'Favori' }, etoile()),
        moi && bouton('Modifier', () => ficheDoc(d), 'nu', { 'aria-label': 'Modifier ' + d.titre })));
  }

  /* ---- Lecture ---- */
  const CODE = new Set('py c h cpp hpp cc cs java js mjs ts tsx jsx go rs rb php sql sh bash ps1 bat r m ml mli hs lisp scm pl asm s v vhd vhdl kt swift scala dart lua css scss html htm xml svg json yaml yml toml ini cfg csv tsv tex make mk dockerfile log'.split(' '));
  const PROSE = new Set(['txt', 'md', 'markdown', 'rst']);
  let urlLue = null, lecture = 0;

  function ouvrirDoc(d) {
    if (!d.fichier) { const u = M.lienSur(d.url); if (u) open(u, '_blank', 'noopener'); return; }
    history.replaceState(null, '', '#doc-' + d.id);
    lire(d);
  }

  function code(texte) {
    const lignes = texte.replace(/\r\n?/g, '\n').replace(/\n$/, '').split('\n');
    if (lignes.length > 20000) return h('pre', { class: 'prose' }, texte);
    return h('pre', { class: 'code' }, lignes.map((l) => h('span', {}, l || ' ')));
  }

  function carnet(texte) {
    const nb = JSON.parse(texte), joindre = (x) => (Array.isArray(x) ? x.join('') : String(x || ''));
    return h('div', {}, (nb.cells || []).map((c) => h('div', { class: 'cellule' },
      c.cell_type === 'code' ? code(joindre(c.source)) : h('div', { class: 'prose' }, joindre(c.source)),
      (c.outputs || []).map((o) => {
        const png = o.data && o.data['image/png'];
        if (png) return h('img', { src: 'data:image/png;base64,' + joindre(png).replace(/\s/g, ''), alt: 'Sortie de la cellule' });
        const t = joindre(o.text || (o.data && o.data['text/plain']) || o.evalue);
        return t && h('pre', { class: 'sortie' }, t);
      }))));
  }

  async function lire(d) {
    const dlg = $('lecteur'), ici = ++lecture;
    const corps = h('div', { class: 'lecteur-corps', tabindex: 0 }, h('p', { class: 'message' }, 'Ouverture du document…'));
    const telecharger = bouton('Télécharger', null, 'eclat', { disabled: true });
    dlg.replaceChildren(h('div', { class: 'lecteur-tete' },
      h('div', {}, h('h2', { id: 'lecteur-titre' }, d.titre)),
      d.id && !d.prive && S.magasin.genre !== 'local' && S.magasin.genre !== 'exemple' && bouton('Copier le lien', async () => {
        try { await navigator.clipboard.writeText(location.href); avisDans('Lien copié'); } catch { avisDans('Copie refusée par le navigateur'); }
        function avisDans(t) { telecharger.previousSibling.textContent = t; }
      }, 'nu'),
      telecharger, bouton('Fermer', () => dlg.close(), 'eclat clair')), corps);
    if (!dlg.open) {
      dlg.showModal();
      // Le lecteur s'ouvre depuis le caillou du document.
      const c = d.id && document.querySelector(`#d-${d.id} .caillou`)?.getBoundingClientRect(), r = dlg.getBoundingClientRect();
      dlg.style.setProperty('--ox', (c ? c.left + c.width / 2 - r.left : r.width / 2) + 'px');
      dlg.style.setProperty('--oy', (c ? c.top + c.height / 2 - r.top : r.height / 2) + 'px');
    }
    try {
      const blob = await S.magasin.getFile(d.fichier.path, d.prive);
      if (ici !== lecture || !dlg.open) return;
      if (urlLue) URL.revokeObjectURL(urlLue);
      urlLue = URL.createObjectURL(blob);
      telecharger.disabled = false;
      telecharger.onclick = () => h('a', { href: urlLue, download: d.fichier.nom }).click();
      const ext = M.extension(d.fichier.nom) || d.fichier.nom.toLowerCase();
      let vue;
      if (ext === 'pdf') vue = h('iframe', { src: urlLue, title: d.titre });
      else if (blob.type.startsWith('image/')) vue = h('img', { src: urlLue, alt: d.titre });
      else if ((CODE.has(ext) || PROSE.has(ext) || ext === 'ipynb' || ext === 'makefile') && blob.size < 3e6) {
        const t = await blob.text();
        if (ext === 'ipynb') { try { vue = carnet(t); } catch { vue = code(t); } }
        else vue = PROSE.has(ext) ? h('div', { class: 'prose' }, t) : code(t);
      } else vue = h('p', { class: 'message' }, `Ce fichier ${ext ? ext.toUpperCase() + ' ' : ''}ne peut pas s'afficher ici. Télécharge-le pour l'ouvrir.`);
      if (ici === lecture) corps.replaceChildren(vue);
    } catch (e) { if (ici === lecture) corps.replaceChildren(h('p', { class: 'message' }, e.message)); }
  }
  $('lecteur').addEventListener('close', () => {
    lecture++;
    $('lecteur').replaceChildren();
    if (urlLue) { const u = urlLue; urlLue = null; setTimeout(() => URL.revokeObjectURL(u), 1000); }
    if (location.hash.startsWith('#doc-')) history.replaceState(null, '', location.pathname + location.search);
  });

  /* ---- Fiches ---- */
  const champ = (nom, label, valeur = '', props = {}, aide) =>
    h('label', { class: 'champ' }, h('b', {}, label), aide && h('small', {}, aide),
      props.lignes ? (() => { const t = h('textarea', { name: nom, rows: props.lignes, maxlength: 600 }); t.value = valeur; return t; })()
        : h('input', { name: nom, type: 'text', maxlength: 200, ...props, value: valeur || null }));
  const choixType = (v, props = {}) => {
    const s = h('select', { name: 'type', ...props }, Object.entries(M.TYPES).map(([k, n]) => h('option', { value: k }, n)));
    s.value = v; return s;
  };
  const coche = (nom, label, v, aide) => {
    const i = h('input', { type: 'checkbox', name: nom }); i.checked = v;
    return h('label', { class: 'coche' }, i, h('span', {}, label, aide && h('small', { class: 'aide' }, aide)));
  };

  /* action(valeurs, progres) : si elle échoue, la fiche reste ouverte avec l'erreur. */
  function fiche({ titre, intro, champs, valider, action, supprimer, bouger }) {
    const dlg = $('fiche');
    const erreur = h('p', { class: 'erreur', role: 'alert', hidden: true });
    const ok = h('button', { class: 'eclat', type: 'submit' }, valider);
    let occupe = false;
    const lancer = async (fn, b) => {
      if (occupe) return;
      occupe = true; erreur.hidden = true;
      const texte = b.textContent;
      dlg.querySelectorAll('button').forEach((x) => (x.disabled = true));
      try {
        await fn((t) => (b.textContent = t));
        occupe = false; dlg.close(); return true;
      } catch (e) {
        if (!(e instanceof Erreur)) console.error(e);
        erreur.textContent = e instanceof Erreur ? e.message : 'Une erreur inattendue a bloqué cette action. Recharge la page et recommence.';
        erreur.hidden = false; erreur.scrollIntoView({ block: 'nearest' });
      } finally {
        occupe = false; b.textContent = texte;
        dlg.querySelectorAll('button').forEach((x) => (x.disabled = false));
      }
    };
    let confirme = false;
    const form = h('form', {
      onsubmit: (e) => { e.preventDefault(); lancer((p) => action(Object.fromEntries(new FormData(form)), p, form), ok); },
    }, h('h2', { id: 'fiche-titre' }, titre), intro && h('div', { class: 'intro' }, intro), champs,
      bouger && h('div', { class: 'pied' }, bouton(bouger.haut, () => bouger.fn(1), 'nu'), bouton(bouger.bas, () => bouger.fn(-1), 'nu')),
      erreur,
      h('div', { class: 'pied' }, ok, bouton('Annuler', () => dlg.close(), 'nu'),
        supprimer && bouton('Supprimer', (e) => {
          const b = e.currentTarget;
          if (!confirme) { confirme = true; b.textContent = supprimer.confirmer; b.className = 'eclat danger fin'; return; }
          lancer(supprimer.fn, b);
        }, 'nu fin')));
    dlg.replaceChildren(form);
    dlg.oncancel = (e) => { if (occupe) e.preventDefault(); };
    if (!dlg.open) dlg.showModal();
    form.querySelector('input:not([type=checkbox]), select')?.focus();
  }

  const exiger = (v, quoi) => { const s = String(v || '').trim(); if (!s) throw new Erreur(`Écris ${quoi}.`); return s; };
  const allerA = (id) => { const e = $(id); if (e) e.scrollIntoView({ block: 'center', behavior: T.calme.matches ? 'auto' : 'smooth' }); };

  /* Les listes sont chronologiques, affichées du plus récent au plus ancien (sauf les modules). */
  function deplaceur(liste, id, sens = 1) {
    return {
      haut: 'Monter', bas: 'Descendre',
      fn: (pas) => enregistrer((a) => M.deplacer(liste(a), id, pas * sens)).catch((e) => avis(e.message)),
    };
  }
  async function supprimerNoeud(docs, fn) {
    await enregistrer(fn);
    for (const d of docs) await retirer(d);
  }
  const phrase = (docs) => (docs.length ? `Supprimer avec ${pluriel(docs.length, 'document')}` : 'Confirmer la suppression');

  function ficheNiveau(n) {
    const k = S.archive.niveaux.length;
    const deja = S.archive.niveaux.reduce((t, x) => t + x.semestres.length, 0);
    fiche({
      titre: n ? 'Modifier ' + n.nom : 'Ajouter un niveau',
      champs: [
        champ('nom', 'Nom', n ? n.nom : ['L1', 'L2', 'L3', 'M1', 'M2'][k] || '', { required: true, maxlength: 40 }, 'Par exemple L1, BTS 2 ou Master 1'),
        champ('annee', 'Année scolaire', n ? n.annee : '', { maxlength: 30, placeholder: '2026-2027' }),
        !n && champ('nb', 'Nombre de semestres', '2', { type: 'number', min: 0, max: 6 }),
      ],
      valider: n ? 'Enregistrer' : 'Ajouter le niveau',
      action: async (v) => {
        const nom = exiger(v.nom, 'un nom');
        if (n) return enregistrer((a) => Object.assign(a.niveaux.find((x) => x.id === n.id), { nom, annee: v.annee.trim() }));
        const nb = Math.max(0, Math.min(6, Number(v.nb) || 0));
        const neuf = { id: M.uid(), nom, annee: v.annee.trim(), semestres: Array.from({ length: nb }, (_, i) => ({ id: M.uid(), nom: 'S' + (deja + i + 1), modules: [] })) };
        await enregistrer((a) => a.niveaux.push(neuf));
        depose($('couches'), ROCHES[k % ROCHES.length][0]);
      },
      bouger: n && deplaceur((a) => a.niveaux, n.id),
      supprimer: n && { confirmer: phrase(M.docsDe(n)), fn: () => supprimerNoeud(M.docsDe(n), (a) => { a.niveaux = a.niveaux.filter((x) => x.id !== n.id); }) },
    });
  }

  function ficheSemestre(n, s) {
    const dans = (a) => a.niveaux.find((x) => x.id === n.id);
    fiche({
      titre: s ? 'Modifier ' + s.nom : 'Ajouter un semestre à ' + n.nom,
      champs: [champ('nom', 'Nom', s ? s.nom : 'S' + (S.archive.niveaux.reduce((t, x) => t + x.semestres.length, 0) + 1), { required: true, maxlength: 40 })],
      valider: s ? 'Enregistrer' : 'Ajouter le semestre',
      action: (v) => {
        const nom = exiger(v.nom, 'un nom');
        return enregistrer((a) => s ? (dans(a).semestres.find((x) => x.id === s.id).nom = nom) : dans(a).semestres.push({ id: M.uid(), nom, modules: [] }));
      },
      bouger: s && deplaceur((a) => dans(a).semestres, s.id),
      supprimer: s && { confirmer: phrase(M.docsDe(s)), fn: () => supprimerNoeud(M.docsDe(s), (a) => { const x = dans(a); x.semestres = x.semestres.filter((y) => y.id !== s.id); }) },
    });
  }

  function ficheModule(s, m) {
    fiche({
      titre: m ? 'Modifier ' + m.nom : 'Ajouter un module à ' + s.nom,
      champs: [champ('nom', 'Nom du module', m ? m.nom : '', { required: true, maxlength: 90 }, 'Ce nom est visible par tous, même si les documents sont privés.')],
      valider: m ? 'Enregistrer' : 'Ajouter le module',
      action: async (v) => {
        const nom = exiger(v.nom, 'un nom');
        if (m) return enregistrer((a) => (M.trouverModule(a, m.id).module.nom = nom));
        const neuf = { id: M.uid(), nom, docs: [] };
        S.ouverts.add(neuf.id);
        await enregistrer((a) => a.niveaux.flatMap((x) => x.semestres).find((x) => x.id === s.id).modules.push(neuf));
        allerA('m-' + neuf.id);
      },
      bouger: m && deplaceur((a) => M.trouverModule(a, m.id).semestre.modules, m.id, -1),
      supprimer: m && { confirmer: phrase(m.docs), fn: () => supprimerNoeud(m.docs, (a) => { const x = M.trouverModule(a, m.id).semestre; x.modules = x.modules.filter((y) => y.id !== m.id); }) },
    });
  }

  function choisir(m) {
    const i = h('input', { type: 'file', multiple: true });
    i.onchange = () => i.files.length && ficheFichiers(m, [...i.files]);
    i.click();
  }

  function depot(zone, cavite, m) {
    const fichiers = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
    zone.addEventListener('dragover', (e) => { if (fichiers(e)) { e.preventDefault(); cavite.classList.add('survol'); } });
    zone.addEventListener('dragleave', (e) => { if (!zone.contains(e.relatedTarget)) cavite.classList.remove('survol'); });
    zone.addEventListener('drop', (e) => {
      if (!fichiers(e)) return;
      e.preventDefault(); cavite.classList.remove('survol');
      const liste = [...e.dataTransfer.items].filter((x) => x.kind === 'file' && !x.webkitGetAsEntry?.()?.isDirectory).map((x) => x.getAsFile()).filter(Boolean);
      if (liste.length) ficheFichiers(m, liste); else avis('Les dossiers ne passent pas. Dépose les fichiers, ou une archive ZIP.');
    });
  }
  // Un fichier lâché à côté ne doit pas remplacer la page.
  for (const t of ['dragover', 'drop']) addEventListener(t, (e) => { if (!e.defaultPrevented) e.preventDefault(); });

  const PRIVE_AIDE = () => S.magasin.genre === 'local' ? "S'appliquera quand tu mettras l'archive en ligne." : 'Visible par toi seul. Garde cette option pour les cours qui appartiennent à tes profs.';

  function ficheFichiers(m, liste) {
    const bons = liste.filter((f) => f.size <= MAX), gros = liste.length - bons.length;
    if (!bons.length) return avis('Fichier trop lourd : la limite est de 25 Mo. Mets-le ailleurs et ajoute un lien.');
    const prets = bons.map((f) => ({ f, id: M.uid(), envoye: null }));
    fiche({
      titre: `Ajouter à ${m.nom}`,
      intro: gros > 0 && `${pluriel(gros, 'fichier')} de plus de 25 Mo ${gros > 1 ? 'sont ignorés' : 'est ignoré'}.`,
      champs: [
        h('ul', { class: 'lot' }, prets.map(({ f }, i) => h('li', {},
          h('input', { name: 'titre' + i, value: M.titreDepuis(f.name), 'aria-label': 'Titre de ' + f.name, maxlength: 200 }),
          choixType(M.devinerType(f.name), { name: 'type' + i, 'aria-label': 'Type de ' + f.name }),
          h('small', {}, `${f.name}, ${M.taille(f.size) || '0 o'}`)))),
        coche('prive', 'Privé', true, PRIVE_AIDE()),
      ],
      valider: bons.length > 1 ? `Ajouter ${bons.length} fichiers` : 'Ajouter le fichier',
      action: async (v, progres) => {
        const prive = !!v.prive, docs = [];
        televersement++;
        try {
          for (const [i, p] of prets.entries()) {
            progres(`Envoi ${i + 1} sur ${prets.length}…`);
            const path = M.chemin(m.id, p.id, p.f.name);
            const cle = path + prive; // un nouvel essai ne renvoie pas ce qui est déjà arrivé
            if (p.envoye !== cle) { await S.magasin.putFile(path, p.f, prive); p.envoye = cle; }
            docs.push({
              id: p.id, titre: v['titre' + i].trim() || p.f.name, type: v['type' + i], date: aujourdhui(), prive, favori: false,
              fichier: { nom: p.f.name, path, taille: p.f.size },
            });
          }
          await ajouter(m, docs);
        } finally { televersement--; }
      },
    });
  }

  async function ajouter(m, docs) {
    S.ouverts.add(m.id);
    await enregistrer((a) => {
      const x = M.trouverModule(a, m.id);
      if (!x) throw new Erreur("Ce module n'existe plus.");
      x.module.docs.push(...docs);
    });
    const li = $('m-' + m.id);
    if (li) setTimeout(() => depose(li.querySelector('.veine'), getComputedStyle(li).getPropertyValue('--roche')), 120);
    avis(docs.length > 1 ? `${docs.length} documents ajoutés` : 'Document ajouté');
  }

  function depose(el, couleur) {
    el.scrollIntoView({ block: el.offsetHeight > innerHeight / 2 ? 'start' : 'center' });
    const r = el.getBoundingClientRect();
    T.pluie(r, couleur);
    setTimeout(() => T.seisme(r.left + r.width / 2, r.top + scrollY, 11), 650);
  }

  function ficheLien(m) {
    fiche({
      titre: `Ajouter un lien à ${m.nom}`,
      champs: [
        champ('url', 'Adresse', '', { required: true, inputmode: 'url', maxlength: 1000, placeholder: 'github.com/moi/mon-tp' }),
        champ('titre', 'Titre', '', { required: true }),
        h('label', { class: 'champ' }, h('b', {}, 'Type'), choixType('tp')),
        coche('prive', 'Privé', false, PRIVE_AIDE()),
      ],
      valider: 'Ajouter le lien',
      action: async (v) => {
        const url = M.lienSur(v.url);
        if (!url) throw new Erreur("Cette adresse n'est pas valide. Elle ressemble à github.com/moi/mon-tp.");
        await ajouter(m, [{ id: M.uid(), titre: exiger(v.titre, 'un titre'), type: v.type, date: aujourdhui(), prive: !!v.prive, favori: false, url }]);
      },
    });
  }

  function ficheDoc(d) {
    const ou = M.trouverDoc(S.archive, d.id);
    const cible = h('select', { name: 'module' }, [...M.modules(S.archive)].map((x) => h('option', { value: x.module.id }, `${x.niveau.nom}, ${x.semestre.nom}, ${x.module.nom}`)));
    cible.value = ou.module.id;
    fiche({
      titre: 'Modifier le document',
      champs: [
        champ('titre', 'Titre', d.titre, { required: true }),
        !d.fichier && champ('url', 'Adresse', d.url, { required: true, maxlength: 1000 }),
        h('label', { class: 'champ' }, h('b', {}, 'Type'), choixType(d.type)),
        champ('date', 'Date', d.date, { type: 'date' }),
        h('label', { class: 'champ' }, h('b', {}, 'Module'), cible),
        coche('prive', 'Privé', d.prive, S.magasin.genre === 'github' && !d.prive
          ? "Le document quittera le site, mais restera dans l'historique public de ton dépôt GitHub. Pour un document sensible, il faut aussi nettoyer cet historique."
          : PRIVE_AIDE()),
      ],
      valider: 'Enregistrer',
      action: async (v, progres) => {
        const titre = exiger(v.titre, 'un titre'), prive = !!v.prive, demenage = d.fichier && prive !== !!d.prive && S.magasin.genre === 'github';
        const url = d.fichier ? undefined : M.lienSur(v.url);
        if (url === '') throw new Erreur("Cette adresse n'est pas valide.");
        if (demenage) {
          progres('Déplacement…');
          await S.magasin.putFile(d.fichier.path, await S.magasin.getFile(d.fichier.path, d.prive), prive);
        }
        await enregistrer((a) => {
          const x = M.trouverDoc(a, d.id);
          Object.assign(x.doc, { titre, type: v.type, date: v.date, prive }, url && { url });
          if (v.module !== x.module.id) {
            x.module.docs = x.module.docs.filter((y) => y.id !== d.id);
            M.trouverModule(a, v.module).module.docs.push(x.doc);
            S.ouverts.add(v.module);
          }
        });
        if (demenage) await retirer(d);
      },
      supprimer: { confirmer: 'Confirmer la suppression', fn: () => supprimerNoeud([d], (a) => { const x = M.trouverDoc(a, d.id).module; x.docs = x.docs.filter((y) => y.id !== d.id); }) },
    });
  }

  async function reduire(f) {
    let img;
    try { img = await createImageBitmap(f); } catch { throw new Erreur("Cette photo n'est pas lisible. Utilise un JPG ou un PNG."); }
    const c = Math.min(img.width, img.height), k = Math.min(480, c);
    const t = h('canvas', { width: k, height: k });
    t.getContext('2d').drawImage(img, (img.width - c) / 2, (img.height - c) / 2, c, c, 0, 0, k, k);
    return new Promise((ok) => t.toBlob(ok, 'image/jpeg', 0.86));
  }

  function ficheProfil() {
    const p = S.archive.profil;
    fiche({
      titre: 'Ton profil', intro: 'Tout ce qui est ici est visible par tes visiteurs.',
      champs: [
        champ('nom', 'Nom', p.nom, { required: true, maxlength: 40 }),
        champ('bio', 'Présentation', p.bio, { lignes: 3 }),
        champ('github', 'GitHub', p.github, { placeholder: 'github.com/ton-compte' }),
        champ('linkedin', 'LinkedIn', p.linkedin, { placeholder: 'linkedin.com/in/ton-profil' }),
        champ('email', 'E-mail', p.email, { type: 'email' }, 'Laisse vide pour ne pas le publier.'),
        h('label', { class: 'champ' }, h('b', {}, p.photo ? 'Remplacer la photo' : 'Photo'), h('input', { type: 'file', name: 'photo', accept: 'image/*' })),
        p.photo && coche('sansPhoto', 'Retirer la photo', false),
        h('label', { class: 'champ' }, h('b', {}, p.cv ? 'Remplacer le CV' : 'CV en PDF'), h('input', { type: 'file', name: 'cv', accept: '.pdf,application/pdf' })),
        p.cv && coche('sansCv', 'Retirer le CV', false),
      ],
      valider: 'Enregistrer',
      action: async (v, progres) => {
        const suite = { nom: exiger(v.nom, 'ton nom'), bio: v.bio.trim(), email: v.email.trim() };
        for (const k of ['github', 'linkedin']) {
          suite[k] = M.lienSur(v[k]);
          if (v[k].trim() && !suite[k]) throw new Erreur(`L'adresse ${k === 'github' ? 'GitHub' : 'LinkedIn'} n'est pas valide. Colle le lien complet de ton profil.`);
        }
        const vieux = [];
        if (v.sansPhoto) { suite.photo = ''; vieux.push(p.photo); }
        if (v.sansCv) { suite.cv = null; vieux.push(p.cv.path); }
        if (v.cv.size > MAX) throw new Erreur('Ce CV dépasse 25 Mo.');
        if (v.cv.size && M.extension(v.cv.name) !== 'pdf') throw new Erreur('Le CV doit être un PDF.');
        if (v.photo.size) {
          progres('Envoi de la photo…');
          const b = await reduire(v.photo), path = `files/profil/${M.uid()}-photo.jpg`;
          await S.magasin.putFile(path, b, false); suite.photo = path; if (p.photo && !v.sansPhoto) vieux.push(p.photo);
        }
        if (v.cv.size) {
          progres('Envoi du CV…');
          const path = M.chemin('profil', M.uid(), v.cv.name);
          await S.magasin.putFile(path, v.cv, false); suite.cv = { nom: v.cv.name, path, taille: v.cv.size }; if (p.cv && !v.sansCv) vieux.push(p.cv.path);
        }
        await enregistrer((a) => Object.assign(a.profil, suite));
        for (const path of vieux) await S.magasin.removeFile(path, false).catch(() => {});
      },
    });
  }

  /* ---- Connexion ---- */
  const CLE = 'archive-strates-github';
  const lireCfg = () => { try { return JSON.parse(localStorage.getItem(CLE) || sessionStorage.getItem(CLE)); } catch { return null; } };
  const oublier = () => { localStorage.removeItem(CLE); sessionStorage.removeItem(CLE); };
  const surPages = location.hostname.endsWith('.github.io');

  function ficheConnexion() {
    const compte = surPages ? location.hostname.split('.')[0] : '';
    const depot = surPages ? location.pathname.split('/')[1] || location.hostname : '';
    const a = (href, t) => h('a', { href, target: '_blank', rel: 'noopener' }, t);
    fiche({
      titre: 'Connecter GitHub',
      intro: h('ol', {},
        h('li', {}, 'Crée deux ', a('https://github.com/new', 'dépôts'), ' : un public pour le site, un privé pour tes documents privés.'),
        h('li', {}, 'Crée une ', a('https://github.com/settings/personal-access-tokens/new', "clé d'accès"), ' limitée à ces deux dépôts, avec la permission Contents en lecture et écriture.'),
        h('li', {}, 'Colle-la ici. Elle reste dans ton navigateur et ne part que vers GitHub.')),
      champs: [
        champ('compte', 'Compte GitHub', compte, { required: true, autocomplete: 'username', spellcheck: 'false' }),
        champ('depot', 'Dépôt public', depot, { required: true, spellcheck: 'false' }),
        champ('depotPrive', 'Dépôt privé', '', { required: true, spellcheck: 'false' }),
        champ('cle', "Clé d'accès", '', { type: 'password', required: true, autocomplete: 'off', maxlength: 400 }),
        coche('rester', 'Rester connecté sur cet appareil', false, 'À éviter sur un ordinateur partagé.'),
      ],
      valider: 'Connecter',
      action: async (v, progres) => {
        const cfg = Object.fromEntries(['compte', 'depot', 'depotPrive', 'cle'].map((k) => [k, v[k].trim()]));
        progres('Vérification…');
        const distant = new G.MagasinGitHub(cfg);
        await distant.verifier();
        let archive = await distant.load(), message = 'GitHub connecté';
        if (S.magasin.genre === 'local' && S.archive.niveaux.length) {
          if (archive.niveaux.length) message = "GitHub connecté. L'archive en ligne s'affiche ; celle de ce navigateur n'a pas été envoyée.";
          else { archive = await transferer(distant, progres); message = 'Ton archive est sur GitHub'; }
        }
        oublier();
        (v.rester ? localStorage : sessionStorage).setItem(CLE, JSON.stringify(cfg));
        S.magasin = distant; S.archive = archive;
        rendre(); avis(message);
      },
    });
  }

  async function transferer(distant, progres) {
    const a = structuredClone(S.archive), p = a.profil;
    const envois = M.docsDe({ semestres: a.niveaux }).filter((d) => d.fichier).map((d) => [d.fichier.path, d.prive]);
    if (p.photo) envois.push([p.photo, false]);
    if (p.cv) envois.push([p.cv.path, false]);
    televersement++;
    distant.surAttente = (s) => progres(`Pause demandée par GitHub, reprise dans ${s} s…`);
    try {
      for (const [i, [path, prive]] of envois.entries()) {
        progres(`Envoi ${i + 1} sur ${envois.length}…`);
        await distant.putFile(path, await S.magasin.getFile(path), prive);
      }
      await distant.save(a);
    } finally { televersement--; distant.surAttente = null; }
    return a;
  }

  function deconnecter() { oublier(); location.reload(); }

  /* ---- Départ ---- */
  async function demarrer() {
    const cfg = lireCfg();
    const surPlace = location.protocol === 'file:' || ['localhost', '127.0.0.1'].includes(location.hostname);
    const defaut = () => (surPlace ? new G.MagasinLocal() : new G.MagasinPublic());
    const exemple = new URLSearchParams(location.search).has('exemple');
    S.magasin = exemple ? new G.MagasinExemple() : cfg ? new G.MagasinGitHub(cfg) : defaut();
    try { S.archive = await S.magasin.load(); }
    catch (e) {
      avis(e.message);
      if (e.code === 401) oublier();
      S.magasin = S.magasin.genre === 'github' ? new G.MagasinPublic() : S.magasin;
      S.archive = S.magasin.genre === 'public' ? await S.magasin.load() : M.vide();
    }
    if (exemple) {
      $('bandeau').hidden = false;
      $('bandeau').append("Ceci est un exemple, rien n'est enregistré.", bouton("Revenir à l'archive", () => { location.href = location.pathname; }, 'eclat'));
    }
    legende(); rendre(); T.demarrer();
    versAncre();
    setTimeout(() => T.seisme(innerWidth * 0.3, $('terrain').offsetTop, 20), 350);
  }

  function versAncre() {
    const m = /^#doc-([\w-]+)$/.exec(location.hash);
    if (!m) return;
    const x = M.trouverDoc(S.archive, m[1]);
    if (!x) return avis("Ce document n'existe plus ou n'est pas public.");
    S.ouverts.add(x.module.id); rendre(); allerA('m-' + x.module.id);
    if (x.doc.fichier) lire(x.doc);
  }
  addEventListener('hashchange', versAncre);

  // Frapper la roche nue déclenche une secousse.
  $('couches').addEventListener('click', (e) => {
    if (e.target.closest('button, a, .cavite, .coulee')) return;
    const b = e.target.closest('.bande');
    if (!b) return;
    T.eclats(e.clientX, e.clientY, getComputedStyle(b.querySelector('.roche rect')).fill);
    T.seisme(e.clientX, e.clientY + scrollY, 24);
  });

  let frappe;
  $('recherche').addEventListener('input', (e) => {
    clearTimeout(frappe);
    frappe = setTimeout(() => {
      S.filtre.texte = e.target.value; rendre();
      if (S.filtre.texte && scrollY < 200) $('terrain').scrollIntoView({ behavior: T.calme.matches ? 'auto' : 'smooth' });
    }, 140);
  });
  addEventListener('keydown', (e) => {
    if (e.key === '/' && !document.querySelector('dialog[open]') && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) { e.preventDefault(); $('recherche').focus(); }
  });

  // Le rideau se lève une fois la première image 3D prête, même si quelque chose échoue.
  demarrer().catch((e) => { console.error(e); avis("L'archive n'a pas pu s'ouvrir. Recharge la page."); })
    .finally(() => requestAnimationFrame(() => requestAnimationFrame(() => $('chargement').classList.add('fini'))));
})();
