# Archive en strates

Archive de cours, TD et TP, dessinée comme une coupe géologique. Aucun logiciel à installer.

## Essayer

Double-clique sur `index.html`. Tout est alors enregistré dans ce navigateur, sur cet ordinateur. Vider les données du navigateur efface l'archive : mets-la en ligne avant d'y ranger quelque chose d'important.

## Mettre en ligne

1. Sur GitHub, crée un dépôt **public** (par exemple `cours`) et un dépôt **privé** (par exemple `cours-prive`).
2. Dans le dépôt public : « Add file », « Upload files », puis glisse tout le contenu de ce dossier.
3. Dans « Settings », « Pages » : choisis « Deploy from a branch », `main`, `/ (root)`. Le site arrive sur `https://ton-compte.github.io/cours/`.
4. Crée une clé sur <https://github.com/settings/personal-access-tokens/new> : « Only select repositories », tes deux dépôts, puis la permission **Contents** en **Read and write**.
5. Connecte-toi avec cette clé, tout en bas du site. Si tu as déjà rempli l'archive par double-clic, connecte-toi **depuis cette version locale** : elle sera envoyée.

## À savoir

- Les noms de niveaux, semestres et modules sont publics. Les titres et fichiers privés vont uniquement dans le dépôt privé.
- Un document public rendu privé quitte le site, mais reste dans l'historique du dépôt public.
- 25 Mo au maximum par fichier. Pour plus lourd, ajoute un lien.
- Ne mets jamais ta clé dans un fichier du dépôt.
- Pour mettre à jour le code plus tard, ne remplace pas `data/` ni `files/` : ce sont tes données.

## Fichiers

`js/model.js` données, `js/stores.js` stockage, `js/terrain.js` couches et sonde, `js/vivant.js` ciel et fossiles enfouis, `js/3d/` scènes Three.js (`moteur`, `bloc`, `fossile`, `basalte`), `js/vendor/` Three.js réduit aux classes utilisées et contours de la police, `js/app.js` interface. Tests : ouvre `tests/tests.html`.
