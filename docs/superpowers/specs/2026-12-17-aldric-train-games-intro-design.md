# Mot d'Aldric à la première visite de Train et de Games : design

Validé par Jérémy le 17/12/2026.

## Pourquoi

Une promo va utiliser Verse Arena sans séance de présentation. La Home (« une porte ») guide déjà ;
Train (le coeur du contenu) et Games ne sont présentés nulle part. Le Verdict d'Aldric les évoque à la
voix, sans rien montrer et sans les libellés de l'écran.

## Ce que voit l'étudiant

La première fois que la page Train (ou Games) s'affiche, le parchemin d'Aldric s'ouvre, comme pour
Mentor et la boutique : image, voix anglaise, sous-titres français. Une fois par compte, fermable.

## Buts, non-buts, anti-buts

- But : l'étudiant seul sait ce que contiennent les 4 blocs de Train, par où commencer, et qu'un Mock
  ne se passe qu'une fois ; il sait que Games est de l'entraînement qui rapporte de l'XP.
- Non-but : présenter League, Profile ou les sous-pages. Pas de surlignage des blocs.
- Anti-but : un texte d'ambiance qui n'explique rien ; un parchemin qui s'ouvre sur un module en cours
  ou sur une autre page que celle qu'il présente ; déranger les élèves déjà actifs.

## Approches

- **A. Parchemin utile (retenue)** : même mécanisme que Mentor et boutique, texte écrit comme un guide.
  Peu de code, cohérent. Limite : la page est cachée pendant qu'il parle.
- B. Note fixe en haut de la page : pas de voix, rupture avec Mentor et boutique.
- C. Parchemin puis blocs éclairés tour à tour : c'est la visite guidée retirée le 03/05/2026.

## Textes (fixés)

### Train : « The Training Hall », environ 25 s

| Voix (EN) | Sous-titre (FR) |
|---|---|
| Squire. This is the Training Hall. | Écuyer. Voici la Salle d'Entraînement. |
| Four doors stand before you. | Quatre portes s'ouvrent devant toi. |
| Exercises — the seven Parts of the trial. Begin there. | « Exercises » : les sept Parts de l'épreuve. Commence ici. |
| Grammar and Vocab — to forge your foundations. | « Grammar & Vocab » : pour forger tes bases. |
| Tips and Strategy — to learn the enemy's tricks. | « Tips & Strategy » : pour connaître les ruses de l'ennemi. |
| And the Mock Exams. Each may be faced only once. Enter them ready. | « Mock Exams » : chacun ne s'affronte qu'une fois. Entres-y prêt. |

### Games : « The Proving Grounds », environ 18 s

| Voix (EN) | Sous-titre (FR) |
|---|---|
| So. You have found the Games. | Ainsi. Tu as trouvé les Jeux. |
| Do not be fooled — this is training too. | Ne t'y trompe pas : ici aussi, on s'entraîne. |
| Words, sentences, the ear: each game sharpens a blade. | Mots, phrases, écoute : chaque jeu aiguise une lame. |
| Every round earns experience. | Chaque partie rapporte de l'XP. |
| Play. And when you are ready — challenge a classmate. | Joue. Et quand tu seras prêt, défie un camarade. |

## Règles

- Déclenchement à l'affichage de la page (onglet Train ou Games, aucune sous-page ouverte), quel que soit
  le chemin : onglet ou bouton retour d'un module. Pour Train, seulement sur la vue des quatre blocs : le
  bouton retour d'un module ouvre Train à l'intérieur d'un bloc, le mot attend alors que l'étudiant revienne
  aux quatre blocs (correction du 17/12 après relecture).
- Moment contextuel : jamais reporté, hors budget d'interruptions.
- Pas en mode visiteur ni en mode formateur.
- Élèves déjà actifs : un compte qui a 5 manches ou plus au premier chargement après la mise en ligne ne
  reçoit pas ces deux mots (marqués entendus en silence). Un nouveau compte qui atteint 5 manches plus
  tard sans avoir ouvert Train les reçoit quand même.
- « Side Chronicles » : hors `NARRATOR_ORDER`, comme Mentor et boutique.

## Choix de réalisation (de Claude)

- Mise en ligne en deux temps : d'abord en `textOnly` (le parchemin sait déjà dérouler les sous-titres
  sans audio ni image), puis voix et image quand Jérémy a généré `11_train_intro` et `12_games_intro`
  (MP3 voix Old Wizard, JPG). Les timings sont alors recalés sur les pauses réelles.
- Un mot mis en file derrière un autre parchemin (le Verdict) est retiré de la file si l'étudiant quitte
  la page avant qu'il s'affiche ; il se redéclenchera à la prochaine visite.
