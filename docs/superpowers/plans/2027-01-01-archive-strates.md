# Archive en strates : plan

**Spec :** ../specs/2027-01-01-archive-strates-design.md. Exécution directe, dans cette session.

- [x] 1. `js/model.js` : arbre, split/merge public-privé, recherche, validation d'URL. Tests : `tests/tests.html`
- [x] 2. `js/stores.js` : Public, Local, GitHub, Exemple ; même interface `load/save/putFile/getFile/removeFile`. Tests avec faux GitHub
- [x] 3. `js/terrain.js` : bords, séisme, sonde, carotte, grains
- [x] 4. `js/app.js`, `index.html`, `css/style.css` : interface
- [x] 5. Parcours complet dans Chrome, bureau et mobile, puis README

**Points à surveiller :** fuite d'un titre privé dans le JSON public ; deux appareils qui écrivent en même temps ; clé expirée ; accents et noms de fichiers étranges ; coupure réseau pendant un ajout.
