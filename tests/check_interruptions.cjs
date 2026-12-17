/* Budget d'interruptions plein écran (lib/interruptions.js, variante B du proto ceremony-budget, 2026-09-24).
 *
 * POURQUOI CE TEST EXISTE. Avant la règle, une manche pouvait enchaîner Ascension, cérémonie du retournement,
 * trois moments d'Aldric et la lettre du lundi : 6 plein écran, 7 taps. Rien ne casse le build si :
 *  · la priorité s'inverse (la promotion passe devant le retournement, moment unique par catégorie) ;
 *  · un moment CONTEXTUEL (Shop, Mentor, verdict, premier coffre) est reporté : l'élève arrive sur un écran
 *    qu'Aldric devait lui présenter, et la présentation tombe plus tard, hors contexte ;
 *  · un palier passe malgré un budget consommé (retour à l'enchaînement) ;
 *  · dans SessionResult, le retournement attend une Ascension qui n'aura jamais lieu (il ne s'afficherait
 *    plus du tout quand promotion et retournement tombent ensemble) ;
 *  · le jingle des trophées rejoue par-dessus celui du retournement ;
 *  · App() cesse de verrouiller le moment affiché (il disparaîtrait à l'instant où il consomme le budget),
 *    ou soumet une rediffusion demandée au budget (le bouton « replay » ne ferait plus rien).
 *
 * Usage : node tests/check_interruptions.cjs
 */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const I = require(path.join(ROOT, 'src', 'lib', 'interruptions.js'));
const { NARRATOR_MOMENTS } = require(path.join(ROOT, 'src', 'narrator.js'));

let fails = 0, checks = 0;
const eq = (label, got, want) => {
  checks++;
  const g = JSON.stringify(got), w = JSON.stringify(want);
  if (g !== w) { fails++; console.log('  FAIL ' + label + ' : obtenu ' + g + ', attendu ' + w); }
};
const ok = (label, cond) => eq(label, !!cond, true);

// ── priorité dans l'écran de fin ──
eq('rien', I.sessionFullscreen({}), null);
eq('session absente', I.sessionFullscreen(null), null);
eq('promotion seule', I.sessionFullscreen({ leagueUp: { from: 'bronze', to: 'silver' } }), 'league');
eq('retournement seul', I.sessionFullscreen({ turn: { cat: 'Articles' } }), 'turn');
eq('les deux : le retournement passe', I.sessionFullscreen({ turn: { cat: 'Articles' }, leagueUp: { to: 'gold' } }), 'turn');
eq('cérémonie → entrée suivante consommée', I.spendsNextEntry({ leagueUp: { to: 'gold' } }), true);
eq('manche ordinaire → entrée libre', I.spendsNextEntry({ levelUp: true }), false);

// ── familles de moments ──
eq('paliers', I.MILESTONE_MOMENTS.slice().sort(), ['dawn_rank', 'dragon', 'first_combat', 'oath_of_fire', 'rising_rank']);
I.MILESTONE_MOMENTS.forEach((id) => ok('palier connu du narrateur : ' + id, NARRATOR_MOMENTS[id]));
['shop_intro', 'mentor_intro', 'verdict', 'first_chest', 'legacy'].forEach((id) => {
  ok('contextuel connu : ' + id, NARRATOR_MOMENTS[id]);
  eq('contextuel jamais reporté : ' + id, I.isMilestone(id), false);
});

// ── choix du moment à afficher ──
eq('file vide', I.pickNarrator([], true), null);
eq('palier, budget libre', I.pickNarrator(['rising_rank', 'oath_of_fire'], true), 'rising_rank');
eq('palier, budget pris → attend', I.pickNarrator(['rising_rank', 'oath_of_fire'], false), null);
eq('contextuel passe même budget pris', I.pickNarrator(['rising_rank', 'shop_intro'], false), 'shop_intro');
eq('contextuel devant un palier plus ancien', I.pickNarrator(['dawn_rank', 'first_chest'], true), 'first_chest');

// ── mots d'Aldric des hubs (Train, Games), 2026-12-17 ──
// Sans ces gardes : le mot s'ouvre par-dessus une manche, ne joue pas quand on arrive sur Train par le bouton
// retour d'un module, dérange les élèves déjà actifs, ou s'ouvre sur Home après avoir attendu derrière le Verdict.
['train_intro', 'games_intro'].forEach((id) => {
  ok('hub connu du narrateur : ' + id, NARRATOR_MOMENTS[id]);
  eq('hub jamais reporté : ' + id, I.isMilestone(id), false);
  const m = NARRATOR_MOMENTS[id] || { subtitles: [{}] };
  ok('hub avec sa voix : ' + id, !m.textOnly && m.audio === '/audio/narrator/' + (id === 'train_intro' ? '11_train_intro' : '12_games_intro') + '.mp3'
    && fs.existsSync(path.join(ROOT, 'public', m.audio || 'x')));
  ok('hub avec son image : ' + id, m.image === (m.audio || '').replace('/audio/', '/images/').replace('.mp3', '.jpg') && fs.existsSync(path.join(ROOT, 'public', m.image || 'x')));
  const subs = m.subtitles;
  ok('sous-titres continus : ' + id, subs[0].from === 0 && subs.every((s, i) => s.to > s.from && (i === 0 || s.from === subs[i - 1].to))
    && subs[subs.length - 1].to === m.durationSec);
});
eq('Train : 6 sous-titres', ((NARRATOR_MOMENTS.train_intro || {}).subtitles || []).length, 6);
eq('Games : 5 sous-titres', ((NARRATOR_MOMENTS.games_intro || {}).subtitles || []).length, 5);
ok('Train nomme les Mock Exams', NARRATOR_MOMENTS.train_intro && /« Mock Exams » : chacun ne s'affronte qu'une fois/.test(NARRATOR_MOMENTS.train_intro.subtitles[5].text));
if (I.hubIntroFor && I.hubIntroBootstrap && I.dropStaleHubIntros) {
  eq('Train, vue des quatre portes', I.hubIntroFor('train', null, true), 'train_intro');
  eq('Train, intérieur d\'un bloc (retour d\'un module) → rien', I.hubIntroFor('train', null, false), null);
  eq('onglet Games', I.hubIntroFor('games', null, false), 'games_intro');
  eq('module ouvert sur Train → rien', I.hubIntroFor('train', 'drill', true), null);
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
  const q0 = ['train_intro', 'rising_rank']; ok('rien à retirer → même tableau', I.dropStaleHubIntros(q0, 'train', null, null, true) === q0);
  eq('Train : entré dans un bloc avant son tour → retiré', I.dropStaleHubIntros(['train_intro'], 'train', null, null, false), []);
  eq('autre hub retiré', I.dropStaleHubIntros(['train_intro'], 'games', null, null), []);
} else ok('règles des hubs exportées (hubIntroFor, hubIntroBootstrap, dropStaleHubIntros)', false);

// ── câblage lu dans le source ──
const sr = fs.readFileSync(path.join(ROOT, 'src', 'components', 'SessionResult.jsx'), 'utf8');
ok('SessionResult choisit par sessionFullscreen', /var full = sessionFullscreen\(s\)/.test(sr));
ok('Ascension seulement si elle est le plein écran retenu', /full !== "league" \|\| stage < ST_LEAGUE/.test(sr));
ok('le retournement n\'attend l\'Ascension que si elle a lieu', /if \(full === "league" && !skip && !ceremonyFired\.current\) return;/.test(sr));
ok('promotion non retenue = ligne du parchemin', /inlineLeague && <div className="sr-honor">/.test(sr));
ok('jingle des trophées tu quand le retournement le joue', /if \(hasTurn\) return;\s*\n?\s*sound\(playJingleAchieve\)/.test(sr));
const app = fs.readFileSync(path.join(ROOT, 'src', 'App.jsx'), 'utf8');
ok('App choisit le moment par pickNarrator et le budget frais', /pickNarrator\(narratorQueue,budgetFreeNow\(\)\)/.test(app));
ok('moment affiché verrouillé jusqu\'à sa fermeture', /if\(narratorActive&&narratorQueue\.indexOf\(narratorActive\)!==-1\)return;/.test(app));
ok('un palier affiché consomme l\'entrée', /if\(id&&isMilestone\(id\)\)markEntryUsed\(entryRef\.current\)/.test(app));
ok('session à cérémonie → entrée suivante consommée', /if\(spendsNextEntry\(lastSession\)\)spentNextRef\.current=true/.test(app));
ok('examens à cérémonies → entrée suivante consommée', /if\(examCeremony\)spentNextRef\.current=true/.test(app));
ok('rediffusion jamais soumise au budget', /function replayNarratorMoment\(id\)\{setNarratorQueue\(\[id\]\);setNarratorActive\(id\);\}/.test(app)
  && (app.match(/replayNarrator=\{replayNarratorMoment\}/g) || []).length >= 2);
ok('mot du hub poussé à l\'affichage de la page, pas au tap', /var hubId=hubIntroFor\(tab,sp,trainTop\);/.test(app) && /\},\[tab,sp,teacherMode,trainTop\]\);/.test(app));
ok('mot du hub : ni visiteur ni formateur', /if\(hubId&&u&&u\.classCode!=="visitor"&&!teacherMode\)pushNarratorMoment\(u,hubId\);/.test(app));
ok('mot du hub périmé retiré de la file', /dropStaleHubIntros\(q,tab,sp,narratorActive,trainTop\)/.test(app));
ok('élèves déjà actifs traités au chargement', /if\(hubIntroBootstrap\(d\)\)\{saveLocal\(d\);save\(d\);\}/.test(app));
const trainSrc = fs.readFileSync(path.join(ROOT, 'src', 'features', 'home', 'Train.jsx'), 'utf8');
ok('Train signale sa vue des quatre portes, et la retire en partant', /p\.onTop\(trainView===null\);return function\(\)\{p\.onTop\(false\);\};/.test(trainSrc) && /onTop=\{setTrainTop\}/.test(app));
ok('élèves déjà actifs traités aussi à la reconnexion (recover, recoverByEmail)', (app.match(/var hubBooted=hubIntroBootstrap\(u\);/g) || []).length === 2 && (app.match(/if\(hubBooted&&!fresher\)save\(u\);/g) || []).length === 2);
ok('compte neuf jamais traité en élève déjà actif', /narrator:\{heard:\[\],muted:false,hubBoot:true\}/.test(fs.readFileSync(path.join(ROOT, 'src', 'lib', 'profileSchema.js'), 'utf8')));
ok('lettre du lundi derrière le budget, verrouillée une fois ouverte', /showLetter=letterBase&&homeEntry>0&&\(letterEntry===homeEntry\|\|usedEntry!==homeEntry\)/.test(app));

console.log((checks - fails) + '/' + checks + ' vérifications du budget d\'interruptions au vert');
process.exit(fails ? 1 : 0);
