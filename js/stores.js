/* Où vivent les données. Chaque magasin offre : load, save, putFile, getFile, removeFile. */
(function () {
  'use strict';
  const M = window.Modele;
  const MAX = 25 * 1024 * 1024;

  class Erreur extends Error {
    constructor(message, code) { super(message); this.code = code; }
  }

  const MIME = {
    pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg',
    gif: 'image/gif', webp: 'image/webp', avif: 'image/avif',
  };
  const typer = (blob, path) => new Blob([blob], { type: MIME[M.extension(path)] || 'application/octet-stream' });

  async function lireJsonDuSite() {
    if (location.protocol === 'file:') return null; // le navigateur l'interdit
    try {
      const r = await fetch('data/archive.json', { cache: 'no-cache' });
      return r.ok ? await r.json() : null;
    } catch { return null; }
  }

  /* Visiteur : lecture seule. */
  class MagasinPublic {
    genre = 'public'; modifiable = false;
    async load() { return M.normaliser(await lireJsonDuSite()); }
    async getFile(path) {
      const r = await fetch(path.split('/').map(encodeURIComponent).join('/')).catch(() => null);
      if (!r || !r.ok) throw new Erreur("Ce fichier n'est pas encore en ligne. Réessaie dans une minute.", 404);
      return typer(await r.blob(), path);
    }
  }

  /* Sans GitHub : tout reste dans ce navigateur. */
  class MagasinLocal {
    genre = 'local'; modifiable = true;
    db() {
      return this._db ||= new Promise((ok, ko) => {
        const r = indexedDB.open('archive-strates', 1);
        r.onupgradeneeded = () => { r.result.createObjectStore('etat'); r.result.createObjectStore('fichiers'); };
        r.onsuccess = () => ok(r.result);
        r.onerror = () => ko(new Erreur('Ce navigateur refuse le stockage local.'));
      });
    }
    async op(table, mode, fn) {
      const db = await this.db();
      return new Promise((ok, ko) => {
        const t = db.transaction(table, mode);
        const r = fn(t.objectStore(table));
        t.oncomplete = () => ok(r.result);
        t.onerror = t.onabort = () => ko(new Erreur("Il n'y a plus assez de place dans ce navigateur."));
      });
    }
    async load() {
      const a = await this.op('etat', 'readonly', (s) => s.get('archive'));
      return M.normaliser(a || (await lireJsonDuSite()));
    }
    save(a) { return this.op('etat', 'readwrite', (s) => s.put(a, 'archive')); }
    putFile(path, blob) { return this.op('fichiers', 'readwrite', (s) => s.put(blob, path)); }
    async getFile(path) {
      const b = await this.op('fichiers', 'readonly', (s) => s.get(path));
      if (!b) throw new Erreur('Ce fichier est introuvable dans ce navigateur.', 404);
      return typer(b, path);
    }
    removeFile(path) { return this.op('fichiers', 'readwrite', (s) => s.delete(path)); }
  }

  const enBase64 = (blob) => new Promise((ok, ko) => {
    const r = new FileReader();
    r.onload = () => ok(r.result.slice(r.result.indexOf(',') + 1));
    r.onerror = () => ko(new Erreur('Impossible de lire ce fichier sur ton appareil.'));
    r.readAsDataURL(blob);
  });
  const texteDepuisBase64 = (s) =>
    new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g, '')), (c) => c.charCodeAt(0)));

  const pause = (ms) => new Promise((ok) => setTimeout(ok, ms));

  /* Empreinte que Git donne à un contenu : permet de savoir si un fichier est déjà arrivé. */
  async function empreinte(blob) {
    if (!crypto.subtle) return null;
    const octets = await new Blob([`blob ${blob.size}\0`, blob]).arrayBuffer();
    return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-1', octets)), (b) => b.toString(16).padStart(2, '0')).join('');
  }

  /* Propriétaire connecté : deux dépôts, un public et un privé. */
  class MagasinGitHub {
    genre = 'github'; modifiable = true; rythme = 1000;
    constructor({ compte, depot, depotPrive, cle }) {
      Object.assign(this, { compte, depot, depotPrive, cle });
      this.vu = {
        pub: { depot, path: 'data/archive.json', sha: null, texte: null },
        prive: { depot: depotPrive, path: 'data/prive.json', sha: null, texte: null },
      };
    }

    async api(chemin, { methode = 'GET', corps, brut, essai = 0 } = {}) {
      // GitHub demande au moins une seconde entre deux écritures.
      if (methode !== 'GET') {
        const attendre = (this.prochaine || 0) - Date.now();
        this.prochaine = Math.max(Date.now(), this.prochaine || 0) + this.rythme;
        if (attendre > 0) await pause(attendre);
      }
      let r;
      try {
        r = await fetch('https://api.github.com/repos/' + encodeURIComponent(this.compte) + '/' + chemin, {
          method: methode, cache: 'no-store',
          headers: {
            Authorization: 'Bearer ' + this.cle,
            Accept: brut ? 'application/vnd.github.raw+json' : 'application/vnd.github+json',
          },
          body: corps && JSON.stringify(corps),
        });
      } catch { throw new Erreur('GitHub est injoignable. Vérifie ta connexion internet.', 0); }
      if (r.ok) return brut ? r.blob() : r.json();
      const details = r.status === 403 ? await r.clone().text().catch(() => '') : '';
      const epuise = r.headers.get('x-ratelimit-remaining') === '0';
      const limite = r.status === 429 || (r.status === 403 && (epuise || r.headers.has('retry-after') || /rate limit/i.test(details)));
      if (limite && !epuise && essai < 6) {
        const s = Number(r.headers.get('retry-after')) || 60;
        this.surAttente?.(s);
        await pause(s * 1000);
        return this.api(chemin, { methode, corps, brut, essai: essai + 1 });
      }
      const textes = {
        401: "Ta clé d'accès a expiré ou n'est pas valide. Reconnecte-toi avec une nouvelle clé.",
        403: "Ta clé d'accès n'a pas le droit d'écrire. Donne-lui la permission Contents en lecture et écriture.",
        404: 'Introuvable sur GitHub.',
        409: "L'archive a changé sur un autre appareil. Recharge la page, puis recommence.",
      };
      throw new Erreur(limite ? 'Trop de requêtes vers GitHub. Réessaie dans quelques minutes.'
        : textes[r.status] || `GitHub a refusé la demande (erreur ${r.status}).`, limite ? 429 : r.status);
    }

    url(depot, path) { return encodeURIComponent(depot) + '/contents/' + path.split('/').map(encodeURIComponent).join('/'); }

    async verifier() {
      const voir = async (depot) => {
        try { return await this.api(encodeURIComponent(depot)); }
        catch (e) {
          if (e.code === 404) throw new Erreur(`Le dépôt « ${depot} » est introuvable. Vérifie son nom et que ta clé y a accès.`, 404);
          throw e;
        }
      };
      if (this.depot.toLowerCase() === this.depotPrive.toLowerCase()) throw new Erreur('Il faut deux dépôts différents.');
      const pub = await voir(this.depot);
      const prive = await voir(this.depotPrive);
      if (!prive.private) throw new Erreur(`Le dépôt « ${this.depotPrive} » est public. Rends-le privé sur GitHub avant de continuer.`);
      for (const d of [pub, prive])
        if (d.permissions && !d.permissions.push) throw new Erreur(`Ta clé ne peut pas écrire dans « ${d.name} ».`);
    }

    async lireJson(v) {
      try {
        const r = await this.api(this.url(v.depot, v.path));
        v.sha = r.sha;
        v.texte = r.content ? texteDepuisBase64(r.content)
          : await (await this.api(this.url(v.depot, v.path), { brut: true })).text();
        return JSON.parse(v.texte);
      } catch (e) {
        if (e.code === 404) { v.sha = null; v.texte = null; return null; }
        if (e instanceof SyntaxError) throw new Erreur(`Le fichier ${v.path} est abîmé. Restaure une version précédente sur GitHub.`);
        throw e;
      }
    }

    async load() {
      const [pub, prive] = await Promise.all([this.lireJson(this.vu.pub), this.lireJson(this.vu.prive)]);
      return M.fusionner(pub || M.vide(), prive);
    }

    async ecrireJson(v, objet) {
      const texte = JSON.stringify(objet, null, 1);
      if (texte === v.texte) return;
      const corps = { message: "Met à jour l'archive", content: await enBase64(new Blob([texte])) };
      if (v.sha) corps.sha = v.sha;
      try {
        const r = await this.api(this.url(v.depot, v.path), { methode: 'PUT', corps });
        v.sha = r.content.sha; v.texte = texte;
      } catch (e) {
        // 422 : le fichier existe alors qu'on ne l'avait pas vu, donc modifié ailleurs.
        if (e.code === 422) throw new Erreur("L'archive a changé sur un autre appareil. Recharge la page, puis recommence.", 409);
        throw e;
      }
    }

    /* Le privé d'abord : si la suite échoue, rien de privé n'est perdu. */
    async save(a) {
      const { pub, prive } = M.separer(a);
      await this.ecrireJson(this.vu.prive, prive);
      await this.ecrireJson(this.vu.pub, pub);
    }

    async putFile(path, blob, prive) {
      const url = this.url(prive ? this.depotPrive : this.depot, path);
      const corps = { message: 'Ajoute un fichier', content: await enBase64(blob) };
      try { await this.api(url, { methode: 'PUT', corps }); }
      catch (e) {
        if (e.code !== 422) throw e;
        corps.sha = (await this.api(url)).sha;
        if (corps.sha === (await empreinte(blob))) return; // déjà envoyé lors d'un essai précédent
        await this.api(url, { methode: 'PUT', corps });
      }
    }

    async getFile(path, prive) {
      return typer(await this.api(this.url(prive ? this.depotPrive : this.depot, path), { brut: true }), path);
    }

    async removeFile(path, prive) {
      const url = this.url(prive ? this.depotPrive : this.depot, path);
      try {
        const { sha } = await this.api(url);
        await this.api(url, { methode: 'DELETE', corps: { message: 'Supprime un fichier', sha } });
      } catch (e) { if (e.code !== 404) throw e; }
    }
  }

  /* Exemple en lecture seule. */
  class MagasinExemple {
    genre = 'exemple'; modifiable = false;
    async load() {
      let n = 0;
      const doc = (type, titre, nom, favori) => ({
        id: 'ex' + ++n, type, titre, date: `2026-${String(1 + (n % 9)).padStart(2, '0')}-14`, prive: false, favori: !!favori,
        fichier: { nom, path: 'exemple/' + nom, taille: 1800 * (1 + (n % 7)) },
      });
      const mod = (nom, ...docs) => ({ id: 'mod' + ++n, nom, docs });
      const sem = (nom, ...modules) => ({ id: 'sem' + ++n, nom, modules });
      const niv = (nom, annee, ...semestres) => ({ id: 'niv' + ++n, nom, annee, semestres });
      const serie = (type, mot, k, ext) => Array.from({ length: k }, (_, i) => doc(type, `${mot} ${i + 1}`, `${type}${i + 1}.${ext}`, i === 1));
      return M.normaliser({
        profil: { nom: 'Ton Nom', bio: "Étudiant en informatique. Voici un exemple d'archive remplie.", github: 'https://github.com', linkedin: 'https://www.linkedin.com' },
        niveaux: [
          niv('L1', '2023-2024',
            sem('S1', mod('Algorithmique', ...serie('cours', 'Chapitre', 5, 'md'), ...serie('tp', 'TP', 4, 'py')), mod('Analyse', ...serie('cours', 'Chapitre', 3, 'md'), ...serie('td', 'Feuille', 4, 'md'))),
            sem('S2', mod('Programmation C', ...serie('cours', 'Chapitre', 2, 'md'), ...serie('tp', 'TP', 6, 'c')), mod('Algèbre linéaire', ...serie('td', 'Feuille', 3, 'md'), doc('examen', 'Partiel 2024', 'partiel.md')))),
          niv('L2', '2024-2025',
            sem('S3', mod('Structures de données', ...serie('cours', 'Chapitre', 4, 'md'), ...serie('tp', 'TP', 3, 'py')), mod('Architecture', ...serie('cours', 'Chapitre', 3, 'md'))),
            sem('S4', mod('Bases de données', ...serie('cours', 'Chapitre', 3, 'md'), ...serie('tp', 'TP', 4, 'sql'), doc('projet', 'Gestion de bibliothèque', 'projet.sql')), mod('Probabilités', ...serie('td', 'Feuille', 5, 'md')))),
          niv('L3', '2025-2026',
            sem('S5', mod('Compilation', ...serie('cours', 'Chapitre', 3, 'md'), doc('projet', 'Mini-compilateur', 'compilateur.py', true)), mod('Systèmes', ...serie('tp', 'TP', 5, 'c'), doc('examen', 'Examen 2026', 'examen.md'))),
            sem('S6', mod('Réseaux', ...serie('cours', 'Chapitre', 4, 'md'), ...serie('tp', 'TP', 2, 'py')), mod('Intelligence artificielle', ...serie('cours', 'Chapitre', 2, 'md'), ...serie('tp', 'TP', 3, 'py')))),
        ],
      });
    }
    async getFile(path) {
      const ex = {
        py: 'def tri_fusion(t):\n    if len(t) < 2:\n        return t\n    m = len(t) // 2\n    a, b = tri_fusion(t[:m]), tri_fusion(t[m:])\n    r = []\n    while a and b:\n        r.append((a if a[0] <= b[0] else b).pop(0))\n    return r + a + b\n\n\nprint(tri_fusion([5, 2, 9, 1]))\n',
        c: '#include <stdio.h>\n\nint main(void) {\n    for (int i = 1; i <= 10; i++)\n        printf("%d\\n", i * i);\n    return 0;\n}\n',
        sql: 'SELECT auteur, COUNT(*) AS livres\nFROM livre\nGROUP BY auteur\nORDER BY livres DESC;\n',
      };
      return new Blob([ex[M.extension(path)] || "Ceci est un document d'exemple.\n\nDans ton archive, tu liras ici tes vrais cours, TD et TP.\n"]);
    }
  }

  window.Magasins = { MAX, Erreur, MagasinPublic, MagasinLocal, MagasinGitHub, MagasinExemple };
})();
