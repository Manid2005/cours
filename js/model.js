/* Données pures : aucune dépendance au DOM ni au réseau. */
(function () {
  'use strict';

  const TYPES = {
    cours: 'Cours',
    td: 'TD',
    tp: 'TP',
    projet: 'Projet',
    examen: 'Examen',
  };

  const uid = () => {
    const a = crypto.getRandomValues(new Uint8Array(6));
    return Array.from(a, (b) => b.toString(16).padStart(2, '0')).join('');
  };

  const vide = () => ({
    version: 1,
    profil: { nom: 'Manid Aouali', bio: '', github: '', linkedin: '', email: '', photo: '', cv: null },
    niveaux: [],
  });

  /* Accepte un JSON incomplet et garantit la forme attendue. */
  function normaliser(a) {
    const base = vide();
    if (!a || typeof a !== 'object') return base;
    return {
      version: 1,
      profil: { ...base.profil, ...(a.profil || {}) },
      niveaux: (a.niveaux || []).map((n) => ({
        annee: '', ...n,
        semestres: (n.semestres || []).map((s) => ({
          ...s,
          modules: (s.modules || []).map((m) => ({ ...m, docs: m.docs || [] })),
        })),
      })),
      ...(a.orphelins ? { orphelins: a.orphelins } : {}),
    };
  }

  function* modules(a) {
    for (const niveau of a.niveaux)
      for (const semestre of niveau.semestres)
        for (const module of semestre.modules) yield { niveau, semestre, module };
  }

  function trouverModule(a, id) {
    for (const x of modules(a)) if (x.module.id === id) return x;
    return null;
  }

  function trouverDoc(a, id) {
    for (const x of modules(a)) {
      const doc = x.module.docs.find((d) => d.id === id);
      if (doc) return { ...x, doc };
    }
    return null;
  }

  /* Tous les documents contenus dans un niveau, un semestre ou un module. */
  function docsDe(noeud) {
    if (noeud.docs) return noeud.docs;
    return (noeud.semestres || noeud.modules || []).flatMap(docsDe);
  }

  /* Sépare ce qui va dans le dépôt public de ce qui reste privé. */
  function separer(a) {
    const pub = structuredClone(a);
    const prive = { version: 1, docs: { ...(pub.orphelins || {}) } };
    delete pub.orphelins;
    for (const { module } of modules(pub)) {
      const secrets = module.docs.filter((d) => d.prive);
      if (secrets.length) prive.docs[module.id] = secrets;
      module.docs = module.docs.filter((d) => !d.prive);
    }
    return { pub, prive };
  }

  /* Un document privé dont le module a disparu est conservé dans `orphelins`. */
  function fusionner(pub, prive) {
    const a = normaliser(structuredClone(pub));
    const reste = { ...((prive && prive.docs) || {}) };
    for (const { module } of modules(a)) {
      if (reste[module.id]) {
        module.docs.push(...reste[module.id].map((d) => ({ ...d, prive: true })));
        delete reste[module.id];
      }
    }
    if (Object.keys(reste).length) a.orphelins = reste;
    return a;
  }

  const plat = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

  /* Renvoie null sans critère, sinon Map(idModule -> documents à montrer). */
  function filtrer(a, { texte = '', types = [], favoris = false } = {}) {
    const mots = plat(texte).split(/\s+/).filter(Boolean);
    if (!mots.length && !types.length && !favoris) return null;
    const res = new Map();
    for (const { niveau, semestre, module } of modules(a)) {
      const contexte = plat([niveau.nom, niveau.annee, semestre.nom, module.nom].join(' '));
      const docs = module.docs.filter((d) => {
        if (types.length && !types.includes(d.type)) return false;
        if (favoris && !d.favori) return false;
        const tout = contexte + ' ' + plat([d.titre, TYPES[d.type], d.fichier && d.fichier.nom].join(' '));
        return mots.every((m) => tout.includes(m));
      });
      const moduleSeul = !types.length && !favoris && mots.every((m) => contexte.includes(m));
      if (docs.length || moduleSeul) res.set(module.id, docs);
    }
    return res;
  }

  function devinerType(nom) {
    const n = ' ' + plat(nom).replace(/[^a-z0-9]+/g, ' ') + ' ';
    if (/ (examen|exam|partiel|ds|cc|rattrapage|annale|annales)\d* /.test(n)) return 'examen';
    if (/ (projet|project)\d* /.test(n)) return 'projet';
    if (/ tps?\d* /.test(n)) return 'tp';
    if (/ tds?\d* /.test(n)) return 'td';
    return 'cours';
  }

  const extension = (nom) => {
    const m = /\.([a-z0-9]{1,10})$/i.exec(nom || '');
    return m ? m[1].toLowerCase() : '';
  };

  const titreDepuis = (nom) => nom.replace(/\.[a-z0-9]{1,10}$/i, '').replace(/[_]+/g, ' ').trim() || nom;

  function chemin(dossier, id, nom) {
    const ext = extension(nom);
    const base = plat(titreDepuis(nom)).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50) || 'fichier';
    return `files/${dossier}/${id}-${base}${ext ? '.' + ext : ''}`;
  }

  /* N'accepte que http(s) ; complète "github.com/moi". */
  function lienSur(v) {
    let s = String(v || '').trim();
    if (!s) return '';
    if (!/^[a-z][a-z0-9+.-]*:/i.test(s)) s = 'https://' + s;
    try {
      const u = new URL(s);
      return (u.protocol === 'https:' || u.protocol === 'http:') && u.hostname.includes('.') ? u.href : '';
    } catch { return ''; }
  }

  function taille(o) {
    if (!o) return '';
    if (o < 1024) return o + ' o';
    if (o < 1048576) return Math.round(o / 1024) + ' Ko';
    return (o / 1048576).toFixed(1).replace('.', ',') + ' Mo';
  }

  function deplacer(liste, id, pas) {
    const i = liste.findIndex((x) => x.id === id);
    const j = i + pas;
    if (i < 0 || j < 0 || j >= liste.length) return false;
    [liste[i], liste[j]] = [liste[j], liste[i]];
    return true;
  }

  window.Modele = {
    TYPES, uid, vide, normaliser, modules, trouverModule, trouverDoc, docsDe, separer, fusionner,
    filtrer, devinerType, extension, titreDepuis, chemin, lienSur, taille, deplacer,
  };
})();
