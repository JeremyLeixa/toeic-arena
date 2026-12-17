# Audio : nommage des fichiers, ElevenLabs, scripts de génération

> Chargé quand on travaille dans `scripts/`. Un MP3 manquant est muet à l'exécution : `npm run check:assets` après tout ajout.

### File naming
- **P1 training:** `public/audio/p1/{id}_{0-3}.mp3`
- **P2 training:** `public/audio/p2/{id}_q.mp3` + `{id}_{0-2}.mp3`
- **Lettres (depuis le 2026-09-16) :** `public/audio/letters/{voix}_{A|B|C|D}.mp3`, 6 voix × 4 lettres. **Les clips d'options P1/P2 ne contiennent plus la lettre** : `playLetteredOption(part,id,pos,url)` (`lib/audio.js`) joue « B. » dans la voix de l'item puis l'option **affichée** en position `pos`. C'est ce qui rend la permutation des options (`aud`, `lib/listeningShuffle.js`) libre : l'élève entend toujours A, B, C(, D) dans l'ordre. La voix d'un item se déduit de son numéro (`lib/listeningVoices.js`, règle partagée avec le script) ; **ne jamais regénérer un clip d'option avec sa lettre dedans**, et ne pas changer la règle de voix sans regénérer les clips concernés.
- **Explications P1/P2 et leurs lettres** : l'exercice affiche `x` remappé aux lettres affichées (`remapOptLetters`) ; les leçons de l'écran de fin, qui ne montrent pas les lettres, affichent `xq` (`quoteOptLetters` : chaque lettre devient le texte de l'option cité), calculé sur l'item **d'origine** au moment de la permutation. Un `x` déjà remappé ne se relit pas (« and A trap » passe pour un article). Test `validate_listening_shuffle` (I2, I3).
- **P3 training:** `public/audio/p3/{id}_line{0-3}.mp3` + `{id}.mp3` (stitched)
- **P4 training:** `public/audio/p4/{id}.mp3`
- **Boss test:** `public/audio/boss/p1_XX_Y.mp3`, etc.
- **Audio Blitz:** `public/audio/blitz/{id}.mp3`
- **Mimic Hunt (mode écoute):** `public/audio/mimic/{id}.mp3` — items `spoken`, une voix par item (`mimicVoice`)
- **BGM:** `public/audio/bgm/bgm_{name}.mp3`

### ElevenLabs
- Voices: Sarah (W) = `EXAVITQu4vr4xnSDxMaL`, Adam (M) = `pNInz6obpgDQGcFmaJgB`
- Aldric (narrateur) : Old Wizard = `JoYo65swyP8hH6fVMeTO`, `eleven_multilingual_v2`, stability 0.5, similarity 0.75. Script : `scripts/gen-narrator-audio.mjs <moment>` (affiche le début de chaque ligne pour caler les sous-titres de `narrator.js`).
- Model: `eleven_multilingual_v2` pour les phrases. **Pour un clip d'une syllabe (les lettres), `eleven_turbo_v2` (anglais seul, `stability: 0.75`)** : le multilingue devine la langue sur un caractère isolé et lit « A » à la française (/a/), constaté le 2026-09-16.
- Settings: `stability: 0.5, similarity_boost: 0.75, speed: 0.92` (lots P1/P2 2026-09-16 et précédents ; `0.55 / 0.85` sur les tout premiers lots).
- 6 voix en rotation pour P1/P2 (`lib/listeningVoices.js`) : Sarah US-F, Adam US-M, Canadienne F, Britannique M, Voice A (non-US, M), Voice B (non-US, F). P2 : question et réponses par **deux locuteurs différents** (TOEIC), à trois pas d'écart dans le cycle.
- Script de (re)génération P1/P2 : `scripts/regen-listening-letterless.mjs` (`--letters | --p1 | --p2 | --sample | --all`, reprenable : saute les fichiers existants ; **déplacer les anciens clips hors de `public/` avant un lot complet**, sinon tout est sauté).
- Audio files are pre-generated. ElevenLabs credits for generating new content only, never runtime.

### Images des chroniques d'Aldric (Leonardo)
Retrouvé dans la bibliothèque Leonardo de Jérémy le 2026-12-17 (n'était noté nulle part). Chaque image = le bloc de
style ci-dessous, puis la scène. Aldric se décrit toujours pareil : *a hooded elderly mentor in a long tattered cloak,
his face hidden in shadow under the hood revealing only a long white beard, a tall wooden staff crowned with a faceted
crystal*. Finir la scène par *medium shot, centered subject, soft edges fading to white paper, 1:1 square composition,
19th century fantasy book illustration*. Sortie Leonardo → Pillow : gris neutre, carré 1536 px, `.jpg` dans
`public/images/narrator/NN_<moment>.jpg`.

Bloc de style :
> Hand-drawn pencil illustration, black and white only, pure graphite drawing, crosshatching and stippling technique,
> detailed pen and ink work, no color, monochrome, high contrast between deep blacks and soft grays, fine linework,
> vintage engraving aesthetic, 19th century book illustration style, woodcut influence, Gustave Doré and Alan Lee
> inspired, medieval fantasy subject, dramatic chiaroscuro, soft edges fading to white paper, cinematic medium shot,
> centered subject, 1:1 square composition, white or very light background fading to soft grey shadows around the edges

Quand le décor compte plus que le personnage (les quatre portes de `11_train_intro`) : décrire le décor EN PREMIER, de face
(*flat frontal view … two doors on the left and two on the right*, une disposition plutôt qu'un nombre), Aldric petit en
bas, et remplacer dans le bloc de style `cinematic medium shot, centered subject` par `wide shot, character small at the
bottom`. Avec le plan moyen, le modèle sacrifie le décor.
