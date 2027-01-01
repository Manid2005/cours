(async () => {
  const M = Modele, lignes = [];
  let ko = 0;
  const test = async (nom, fn) => { try { await fn(); lignes.push('ok  ' + nom); } catch (e) { ko++; lignes.push('KO  ' + nom + ' : ' + e.message); } };
  const egal = (a, b) => { const x = JSON.stringify(a), y = JSON.stringify(b); if (x !== y) throw new Error(x + ' au lieu de ' + y); };
  const rejette = async (p, code) => { try { await p; } catch (e) { return egal(e.code, code); } throw new Error("aucune erreur"); };
  const doc = (id, plus) => ({ id, titre: 'Été ' + id, type: 'tp', prive: false, ...plus });
  const arch = (...docs) => M.normaliser({ niveaux: [{ id: 'n', nom: 'L1', semestres: [{ id: 's', nom: 'S1', modules: [{ id: 'm', nom: 'Réseaux', docs }] }] }] });

  await test('aucune trace du privé dans le public', () => {
    const { pub, prive } = M.separer(arch(doc('a'), doc('b', { titre: 'SECRET', prive: true })));
    if (JSON.stringify(pub).includes('SECRET')) throw new Error('fuite');
    egal(prive.docs.m.length, 1);
  });
  await test('séparer puis fusionner rend la même archive', () => {
    const a = arch(doc('a'), doc('b', { prive: true })); const { pub, prive } = M.separer(a);
    egal(M.fusionner(pub, prive), a);
  });
  await test('les documents privés orphelins survivent', () => {
    const f = M.fusionner(M.vide(), { docs: { x: [doc('z', { prive: true })] } });
    egal(M.separer(f).prive.docs.x.length, 1); egal('orphelins' in M.separer(f).pub, false);
  });
  await test('recherche sans accents, plusieurs mots', () => {
    egal(M.filtrer(arch(doc('a'), doc('b')), { texte: 'reseaux ete b' }).get('m').map((d) => d.id), ['b']);
    egal(M.filtrer(arch(doc('a')), {}), null);
    egal(M.filtrer(arch(doc('a')), { types: ['cours'] }).size, 0);
  });
  await test('type deviné', () => egal(['TP3_reseau.pdf', 'td-2.pdf', 'Chapitre 1.pdf', 'Partiel_2024.pdf', 'projet_final.zip', 'https.pdf'].map(M.devinerType), ['tp', 'td', 'cours', 'examen', 'projet', 'cours']));
  await test('liens dangereux refusés', () => {
    egal(['javascript:alert(1)', 'data:text/html,x', 'n importe', ''].map(M.lienSur), ['', '', '', '']);
    egal(M.lienSur('github.com/moi'), 'https://github.com/moi');
  });
  await test('noms de fichiers étranges', () => {
    egal(M.chemin('m', 'i', '../../É té #1?.PDF'), 'files/m/i-e-te-1.pdf'); egal(M.chemin('m', 'i', '日本'), 'files/m/i-fichier');
  });

  /* Faux GitHub en mémoire */
  const vrai = window.fetch; let disque = {}, n = 0, panne = null;
  const rep = (s, o) => new Response(typeof o === 'string' ? o : JSON.stringify(o), { status: s });
  window.fetch = async (url, o) => {
    const p = decodeURIComponent(url.replace('https://api.github.com/repos/moi/', '')), m = o.method;
    if (panne && panne(p, m)) throw new TypeError('réseau');
    if (!p.includes('/contents/')) return rep(200, { name: p, private: p === 'prive' || p === 'secret', permissions: { push: true } });
    const f = disque[p], c = o.body && JSON.parse(o.body);
    if (m === 'GET') return f ? (o.headers.Accept.includes('raw') ? new Response(Uint8Array.from(atob(f.content), (x) => x.charCodeAt(0))) : rep(200, f)) : rep(404, {});
    if (m === 'DELETE') { if (f.sha !== c.sha) return rep(409, {}); delete disque[p]; return rep(200, {}); }
    if (f && !c.sha) return rep(422, {}); if (f && f.sha !== c.sha) return rep(409, {});
    disque[p] = { content: c.content, sha: 'v' + ++n }; return rep(200, { content: disque[p] });
  };
  const neuf = (x) => Object.assign(new Magasins.MagasinGitHub({ compte: 'moi', depot: 'site', depotPrive: 'prive', cle: 'k', ...x }), { rythme: 0 });
  await test('GitHub : écrire puis relire, accents compris', async () => {
    const g = neuf(); await g.load(); const a = arch(doc('a'), doc('b', { prive: true })); await g.save(a); egal(await neuf().load(), a);
  });
  await test('GitHub : deux appareils ne s\'écrasent pas', async () => {
    const a = neuf(), b = neuf(); const x = await a.load(), y = await b.load();
    x.profil.nom = 'A'; await a.save(x); y.profil.nom = 'B'; await rejette(b.save(y), 409); egal((await neuf().load()).profil.nom, 'A');
  });
  await test('GitHub : première écriture en double détectée', async () => {
    disque = {}; const a = neuf(), b = neuf(); await a.load(); await b.load(); await a.save(arch(doc('a'))); await rejette(b.save(arch(doc('b'))), 409);
  });
  await test('GitHub : coupure puis nouvel essai', async () => {
    disque = {}; const g = neuf(); await g.load(); const a = arch(doc('a'), doc('b', { prive: true }));
    panne = (p, m) => m === 'PUT' && p.startsWith('site'); await rejette(g.save(a), 0); panne = null; await g.save(a); egal(await neuf().load(), a);
  });
  await test('GitHub : fichiers, envoi répété, suppression', async () => {
    const g = neuf(); await g.putFile('files/m/a.pdf', new Blob(['é1']), true); await g.putFile('files/m/a.pdf', new Blob(['é2']), true);
    const b = await g.getFile('files/m/a.pdf', true); egal([await b.text(), b.type], ['é2', 'application/pdf']);
    await rejette(g.getFile('files/m/a.pdf', false), 404); await g.removeFile('files/m/a.pdf', true); await g.removeFile('files/m/a.pdf', true);
  });
  await test('GitHub : limite de débit, attente puis reprise', async () => {
    const g = neuf(), faux = window.fetch; let refus = 2, vues = [];
    g.surAttente = (s) => vues.push(s);
    window.fetch = async (u, o) => (o.method === 'PUT' && refus-- > 0 ? new Response('{"message":"You have exceeded a secondary rate limit"}', { status: 403, headers: { 'retry-after': '0.01' } }) : faux(u, o));
    await g.putFile('files/m/c.txt', new Blob(['x']), true); window.fetch = faux;
    egal(vues, [0.01, 0.01]); egal(await (await g.getFile('files/m/c.txt', true)).text(), 'x');
  });
  await test('GitHub : un fichier déjà arrivé n\'est pas renvoyé', async () => {
    const k = 'prive/contents/files/m/d.txt'; disque[k] = { content: btoa('hello\n'), sha: 'ce013625030ba8dba906f756967f9e9ca394464a' };
    await neuf().putFile('files/m/d.txt', new Blob(['hello\n']), true); egal(disque[k].sha, 'ce013625030ba8dba906f756967f9e9ca394464a');
  });
  await test('GitHub : dépôt privé réellement privé', async () => {
    await neuf().verifier(); await rejette(neuf({ depotPrive: 'ouvert' }).verifier(), undefined);
  });
  window.fetch = vrai;
  document.title = ko ? `${ko} KO` : 'Tout passe'; document.getElementById('sortie').textContent = lignes.join('\n') + '\n' + document.title;
})();
