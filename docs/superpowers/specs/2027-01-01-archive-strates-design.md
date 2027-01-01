# Archive en strates : design validé

**But.** Archive personnelle de cours et TP, aussi vitrine publique (GitHub, LinkedIn). Seul le propriétaire modifie.

**Concept.** Coupe géologique : un niveau = une couche (la plus ancienne en bas), un semestre = une sous-couche, un module = une veine. L'épaisseur vient du contenu réel. Motifs lithologiques par type : briques (cours), points (TD), croix (TP), obliques (projet), vagues (examen).

**Animations.** Sonde qui fore au défilement, roche qui se fend à l'ouverture, grains qui se déposent à l'ajout, onde sismique. Version calme avec `prefers-reduced-motion`.

**Fonctions.** CRUD niveaux, semestres, modules, documents ; glisser-déposer ; lecture PDF, image, code, notebook ; recherche, filtres, favoris ; profil ; public/privé (privé par défaut) ; mobile.

**Approches.** (1) GitHub Pages + deux dépôts : gratuit, versionné, sans serveur. Retenue. (2) Base hébergée avec connexion : gros fichiers possibles, mais service à maintenir. (3) Local seulement : simple, mais pas de vitrine.

**Contraintes.** Aucun build (Node absent), scripts classiques pour marcher par double-clic. 25 Mo par fichier. Les noms de modules sont publics ; titres et fichiers privés ne quittent jamais le dépôt privé. Rendre privé un document déjà public ne l'efface pas de l'historique Git : le dire.

**Ajouts du constructeur.** Mode local (IndexedDB) avant la connexion GitHub, transféré à la connexion ; exemple en lecture seule.

**Deuxième passe (animations).** Bords en cordes vibrantes ; nom en blocs à attraper ; soleil à tirer, qui change l'heure, avec oiseaux et constellations ; ammonites enfouies, une loge par document ; magma WebGL au fond ; lecteur qui s'ouvre depuis le caillou. Fichiers `js/vivant.js` et `js/magma.js`.

**Troisième passe (Three.js 0.188).** Un seul moteur pour toute la page, recopié dans un canvas par scène. Bloc de terrain en en-tête (une strate par semestre, clic pour y aller, nom en lettres de pierre), ammonites nacrées (une loge par document), colonnes de basalte sur lave (remplacent `magma.js`). Sans WebGL : nom en HTML et fossile en SVG. `js/vendor/three.min.js` est un assemblage esbuild limité aux classes utilisées : en ajouter une demande de le régénérer.
