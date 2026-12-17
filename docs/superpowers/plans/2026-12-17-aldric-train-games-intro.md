# Mot d'Aldric sur Train et Games : plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** jouer une fois par compte un parchemin d'Aldric à la première visite de la page Train et de la page Games.

**Architecture:** deux moments ajoutés à `NARRATOR_MOMENTS` (famille « contextuels », comme `mentor_intro` et `shop_intro`). Les règles (quelle page déclenche quoi, qui est un élève déjà actif, quand retirer un mot de la file) sont des fonctions pures dans `src/lib/interruptions.js`, testées par `tests/check_interruptions.cjs`. `App()` ne fait que les appeler dans un effet sur `[tab, sp]` et dans le chargement du profil.

**Tech Stack:** React (style `var`/`function` du dépôt), tests Node `.cjs` lancés par `npm test`.

**Spec:** `docs/superpowers/specs/2026-12-17-aldric-train-games-intro-design.md`

## Global Constraints

- Identifiants : `train_intro`, `games_intro`. Fichiers futurs : `11_train_intro.mp3/.jpg`, `12_games_intro.mp3/.jpg`.
- Sous-titres français copiés tels quels depuis le spec ; guillemets français et libellés anglais de l'écran (« Exercises », « Grammar & Vocab », « Tips & Strategy », « Mock Exams »).
- Seuil élève déjà actif : `stats.sessions >= 5`.
- Jamais pour `u.classCode === "visitor"`, jamais en `teacherMode`.
- Les deux moments restent hors `NARRATOR_ORDER` et hors `MILESTONE_MOMENTS`.
- Aucun composant ni symbole de premier niveau ajouté dans `App.jsx` (`check_symbol_census`). `lib/` n'importe pas `narrator.js` (`check_import_graph`).
- CSP : ni `<style>` ni `style="…"` dans une chaîne HTML.
- Pas de commit ni de push sans feu vert de Jérémy.

## Review Focus

1. Arrivée sur Train par le bouton retour d'un module (First Quest), sans toucher l'onglet : le mot doit jouer. Test en tâche 1 (`hubIntroFor`) et câblage sur `[tab,sp]` en tâche 2.
2. Module ouvert alors que `tab` vaut encore `"train"` : aucun parchemin par-dessus une manche. Test en tâche 1.
3. Compte à 5 manches au premier chargement : rien ; compte à 4 manches : le mot joue ; nouveau compte qui atteint 5 manches plus tard sans avoir vu Train : le mot joue quand même. Test en tâche 1 (`hubIntroBootstrap`).
4. Mot mis en file derrière le Verdict, puis l'étudiant part sur Home : le mot ne doit pas s'ouvrir sur Home. Test en tâche 1 (`dropStaleHubIntros`).
5. Profil ancien sans `narrator` ou sans `stats` : le bootstrap ne plante pas. Test en tâche 1.

---

### Task 1: Les deux moments et leurs règles pures

**Files:**
- Modify: `src/narrator.js` (deux entrées après `shop_intro`)
- Modify: `src/lib/interruptions.js`
- Test: `tests/check_interruptions.cjs`

**Interfaces:**
- Produces (dans `src/lib/interruptions.js`) :
  - `HUB_INTROS` : `{ train: "train_intro", games: "games_intro" }`
  - `HUB_VETERAN_SESSIONS` : `5`
  - `hubIntroFor(tab, sp)` → `"train_intro" | "games_intro" | null`
  - `hubIntroBootstrap(d)` → `boolean` (vrai si `d` a été modifié, l'appelant sauvegarde)
  - `dropStaleHubIntros(queue, tab, sp, active)` → tableau (le même objet si rien ne change)

- [ ] **Step 1: Écrire les vérifications qui échouent** dans `tests/check_interruptions.cjs`, avant le bloc « câblage lu dans le source » :

```js
// ── mots d'Aldric des hubs (Train, Games) ──
['train_intro', 'games_intro'].forEach((id) => {
  ok('hub connu du narrateur : ' + id, NARRATOR_MOMENTS[id]);
  eq('hub jamais reporté : ' + id, I.isMilestone(id), false);
  ok('hub en texte seul tant que la voix manque : ' + id, NARRATOR_MOMENTS[id].textOnly === true && !NARRATOR_MOMENTS[id].audio);
  const subs = NARRATOR_MOMENTS[id].subtitles;
  ok('sous-titres continus : ' + id, subs[0].from === 0 && subs.every((s, i) => s.to > s.from && (i === 0 || s.from === subs[i - 1].to))
    && subs[subs.length - 1].to === NARRATOR_MOMENTS[id].durationSec);
});
eq('Train : 6 sous-titres', NARRATOR_MOMENTS.train_intro.subtitles.length, 6);
eq('Games : 5 sous-titres', NARRATOR_MOMENTS.games_intro.subtitles.length, 5);
ok('Train nomme les Mock Exams', /« Mock Exams » : chacun ne s'affronte qu'une fois/.test(NARRATOR_MOMENTS.train_intro.subtitles[5].text));
eq('onglet Train', I.hubIntroFor('train', null), 'train_intro');
eq('onglet Games', I.hubIntroFor('games', null), 'games_intro');
eq('module ouvert sur Train → rien', I.hubIntroFor('train', 'drill'), null);
eq('Home → rien', I.hubIntroFor('home', null), null);
const boot = (sessions, extra) => Object.assign({ stats: { sessions }, narrator: { heard: [], muted: false } }, extra);
let d = boot(5); eq('vétéran : modifié', I.hubIntroBootstrap(d), true);
eq('vétéran : deux mots entendus', d.narrator.heard.slice().sort(), ['games_intro', 'train_intro']);
eq('vétéran : une seule fois', I.hubIntroBootstrap(d), false);
d = boot(4); I.hubIntroBootstrap(d); eq('4 manches : rien d\'entendu', d.narrator.heard, []);
ok('4 manches : passage noté', d.narrator.hubBoot === true);
d.stats.sessions = 9; I.hubIntroBootstrap(d); eq('5 manches atteintes plus tard : toujours rien', d.narrator.heard, []);
d = { name: 'x' }; I.hubIntroBootstrap(d); ok('profil sans stats ni narrator', d.narrator.hubBoot === true && d.narrator.heard.length === 0);
d = boot(7, { narrator: { heard: ['train_intro'], muted: true } }); I.hubIntroBootstrap(d);
eq('pas de doublon, muted conservé', [d.narrator.heard.slice().sort(), d.narrator.muted], [['games_intro', 'train_intro'], true]);
eq('mot périmé retiré', I.dropStaleHubIntros(['verdict', 'train_intro'], 'home', null, 'verdict'), ['verdict']);
eq('mot affiché jamais retiré', I.dropStaleHubIntros(['train_intro'], 'home', null, 'train_intro'), ['train_intro']);
const q0 = ['train_intro', 'rising_rank']; ok('rien à retirer → même tableau', I.dropStaleHubIntros(q0, 'train', null, null) === q0);
eq('autre hub retiré', I.dropStaleHubIntros(['train_intro'], 'games', null, null), []);
```

- [ ] **Step 2: Lancer, constater l'échec**

Run: `node tests/check_interruptions.cjs`
Expected: des lignes `FAIL` sur les nouveaux libellés, code de sortie 1.

- [ ] **Step 3: Ajouter `train_intro` et `games_intro` dans `src/narrator.js`**, après `shop_intro`, sur son modèle. Valeurs fixées :

| Champ | `train_intro` | `games_intro` |
|---|---|---|
| `order` | 101 | 102 |
| `chapter` | `"Aside"` | `"Aside"` |
| `chapterTitle` | `"The Training Hall"` | `"The Proving Grounds"` |
| `title` | `"The Four Doors"` | `"The Games"` |
| `subtitle` | `"Aldric speaks"` | `"Aldric speaks"` |
| `textOnly` | `true` | `true` |
| `durationSec` | `25` | `18` |

Pas de champ `audio` ni `image` (les fichiers n'existent pas encore). Sous-titres : textes français du spec, timings provisoires (remplacés en tâche 3) :
- Train : 0–3, 3–6, 6–11, 11–15, 15–19, 19–25.
- Games : 0–3, 3–7, 7–12, 12–15, 15–18.

Commentaire au-dessus : date, « texte seul en attendant la voix », renvoi au spec.

- [ ] **Step 4: Écrire les trois fonctions dans `src/lib/interruptions.js`**

- `hubIntroFor(tab, sp)` : `null` dès que `sp` est renseigné, sinon `HUB_INTROS[tab] || null`.
- `hubIntroBootstrap(d)` : crée `d.narrator` / `d.narrator.heard` s'ils manquent ; si `d.narrator.hubBoot` est déjà vrai, retourne `false` ; sinon pose `hubBoot = true`, ajoute à `heard` les deux identifiants absents quand `(d.stats && d.stats.sessions || 0) >= HUB_VETERAN_SESSIONS`, retourne `true`.
- `dropStaleHubIntros(queue, tab, sp, active)` : retire de la file tout identifiant de `HUB_INTROS` différent de `active` et différent de `hubIntroFor(tab, sp)` ; retourne `queue` lui-même si rien n'est retiré (sinon l'effet de `App()` bouclerait).

Compléter l'en-tête du fichier : les mots des hubs sont des CONTEXTUELS liés à une page.

- [ ] **Step 5: Lancer, constater le vert**

Run: `node tests/check_interruptions.cjs`
Expected: `N/N vérifications du budget d'interruptions au vert`, code 0.

---

### Task 2: Câblage dans App()

**Files:**
- Modify: `src/App.jsx` (import ligne 35 ; effet à côté de celui de `shop_intro`, vers la ligne 192 ; chargement du profil après le bloc « NARRATOR BOOTSTRAP », vers la ligne 347)
- Modify: `tests/run.cjs` (phrase du test `check_interruptions.cjs` : ajouter « mots des hubs Train et Games »)
- Modify: `src/features/home/CLAUDE.md` (un paragraphe « Mot d'Aldric à la première visite »)
- Test: `tests/check_interruptions.cjs`

**Interfaces:**
- Consumes: `hubIntroFor`, `hubIntroBootstrap`, `dropStaleHubIntros` (tâche 1) ; `pushNarratorMoment(uu, id)`, `setNarratorQueue`, `narratorActive`, `teacherMode`, `tab`, `sp`, `u` (portée d'`App()`).

- [ ] **Step 1: Écrire les vérifications de câblage qui échouent**, à la suite des lignes `ok(...)` sur `app` :

```js
ok('mot du hub poussé à l\'affichage de la page, pas au tap', /var hubId=hubIntroFor\(tab,sp\);/.test(app) && /\},\[tab,sp,teacherMode\]\);/.test(app));
ok('ni visiteur ni formateur', /if\(hubId&&u&&u\.classCode!=="visitor"&&!teacherMode\)pushNarratorMoment\(u,hubId\);/.test(app));
ok('mot périmé retiré de la file', /dropStaleHubIntros\(q,tab,sp,narratorActive\)/.test(app));
ok('élèves déjà actifs traités au chargement', /if\(hubIntroBootstrap\(d\)\)\{saveLocal\(d\);save\(d\);\}/.test(app));
```

- [ ] **Step 2: Lancer, constater l'échec**

Run: `node tests/check_interruptions.cjs`
Expected: 4 `FAIL`.

- [ ] **Step 3: Câbler**

- Import : ajouter les trois noms à l'import de `./lib/interruptions.js`.
- Effet, juste après celui de `shop_intro`, dépendances `[tab,sp,teacherMode]` : d'abord `setNarratorQueue(function(q){return dropStaleHubIntros(q,tab,sp,narratorActive);});`, puis `var hubId=hubIntroFor(tab,sp);` et la ligne de garde du test.
- Chargement : après la fermeture du bloc `if(d.narrator.heard.length===0&&(d.xp||0)>0){…}` et avant `sU(d);`, la ligne `if(hubIntroBootstrap(d)){saveLocal(d);save(d);}`.

- [ ] **Step 4: Toute la suite, le lint et le build**

Run: `npm test` puis `npm run lint` puis `npm run build`
Expected: tout au vert (en particulier `check_symbol_census`, `check_import_graph`, `check_profile_roundtrip`).

- [ ] **Step 5: Vérifier dans l'appli** (serveur de dev du dépôt, compte de test neuf) :
  1. Onglet Train : le parchemin « The Four Doors » s'ouvre, 6 sous-titres défilent, se ferme ; revenir sur Train ne le rejoue pas, y compris après rechargement.
  2. Onglet Games : idem avec « The Games ».
  3. Ouvrir un module depuis Home puis « retour » : arrivée sur Train, le mot joue si pas encore entendu.
  4. Compte à 5 manches ou plus : aucun parchemin sur Train ni Games.
  5. Mode visiteur : aucun parchemin.

- [ ] **Step 6: Mettre à jour `tests/run.cjs` et `src/features/home/CLAUDE.md`**, puis proposer le commit à Jérémy :
`feat(narrator): mot d'Aldric a la premiere visite de Train et de Games (texte seul)`

---

### Task 3: Voix et images (bloquée tant que Jérémy n'a pas livré les fichiers)

**Files:**
- Create (par Jérémy) : `public/audio/narrator/11_train_intro.mp3`, `public/audio/narrator/12_games_intro.mp3`, `public/images/narrator/11_train_intro.jpg`, `public/images/narrator/12_games_intro.jpg`
- Modify: `src/narrator.js`, `tests/check_interruptions.cjs`

- [ ] **Step 1: Inverser la vérification** « hub en texte seul » : elle exige maintenant `!textOnly`, `audio === "/audio/narrator/11_train_intro.mp3"` (resp. `12_games_intro`) et l'image correspondante. Lancer, constater l'échec.

- [ ] **Step 2: Mesurer chaque MP3**

Run: `ffprobe -v error -show_entries format=duration -of csv=p=0 <fichier>` puis `ffmpeg -i <fichier> -af silencedetect=noise=-30dB:d=0.35 -f null -`
Expected: une durée et une liste de `silence_end`.

- [ ] **Step 3: Mettre à jour `src/narrator.js`** : retirer `textOnly`, ajouter `audio` et `image`, `durationSec` = durée ffprobe, chaque `from` = le `silence_end` qui précède la phrase (même méthode que `shop_intro`), dernier `to` = `durationSec`.

- [ ] **Step 4: Vérifier**

Run: `npm test` puis `npm run check:assets`
Expected: tout au vert. Puis écoute dans l'appli : chaque sous-titre apparaît quand Aldric commence la phrase.

- [ ] **Step 5: Proposer le commit** : `feat(narrator): voix et images des mots de Train et de Games`
