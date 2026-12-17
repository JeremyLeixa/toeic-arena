// Budget d'interruptions plein écran (2026-09-24, proto prototypes/ceremony-budget/, variante B « une par
// retour » choisie par Jérémy). Pur : tests/check_interruptions.cjs.
//
// Avant : fin de manche + retour pouvaient enchaîner Ascension, cérémonie du retournement, trois moments
// d'Aldric et la lettre du lundi (6 plein écran, 7 taps). Règle : AU PLUS UN plein écran « non demandé »
// par entrée sur Home, priorité retournement > promotion > moment d'Aldric > lettre. Rien n'est perdu : ce qui
// ne passe pas attend l'entrée suivante sur Home, un par entrée.
//
// Deux familles de moments d'Aldric :
//  · PALIERS (déclenchés par l'état : ligue, série, niveau, examens) → soumis au budget, sur Home seulement ;
//  · CONTEXTUELS (verdict du Battle Scan, premier coffre, Shop, onglet Mentor…) → présentent l'écran où
//    l'élève arrive : jamais reportés, jamais comptés.
//    Les mots des HUBS (Train, Games, 2026-12-17) en font partie, avec une règle de plus : ils sont liés à
//    leur page. Ils se déclenchent quand elle s'affiche (onglet ou bouton retour d'un module), jamais sur un
//    module ouvert, et quittent la file si l'élève part avant leur tour (ils attendaient derrière le Verdict).
export var HUB_INTROS = { train: "train_intro", games: "games_intro" };
// `trainTop` : Train affiche ses quatre portes (pas l'intérieur d'un bloc). Le retour d'un module ouvre Train
// DANS un bloc (routes.jsx : sSPA(0|1|3|"mocks")) : « Quatre portes s'ouvrent devant toi » y tomberait à faux,
// et le mot serait consommé. Games n'a pas de sous-vue.
export function hubIntroFor(tab, sp, trainTop) {
  if (sp) return null;
  if (tab === "train" && !trainTop) return null;
  return HUB_INTROS[tab] || null;
}
function isHubIntro(id) { return id === HUB_INTROS.train || id === HUB_INTROS.games; }
export function dropStaleHubIntros(queue, tab, sp, active, trainTop) {
  var q = queue || [], here = hubIntroFor(tab, sp, trainTop);
  var kept = q.filter(function (id) { return !isHubIntro(id) || id === active || id === here; });
  return kept.length === q.length ? queue : kept; // même tableau si rien ne part : pas de rendu en boucle
}
// Élèves déjà actifs à la mise en ligne : pas de présentation d'une page qu'ils connaissent. Regardé UNE fois
// par compte (`narrator.hubBoot`, sous-clé du jsonb `narrator`, déjà sauvegardé en entier) : un nouveau qui
// atteint 5 manches depuis Home avant d'ouvrir Train garde son mot. Retourne true si `d` a changé.
export var HUB_VETERAN_SESSIONS = 5;
export function hubIntroBootstrap(d) {
  if (!d.narrator) d.narrator = { heard: [], muted: false };
  if (!d.narrator.heard) d.narrator.heard = [];
  if (d.narrator.hubBoot) return false;
  d.narrator.hubBoot = true;
  if (((d.stats && d.stats.sessions) || 0) >= HUB_VETERAN_SESSIONS) {
    [HUB_INTROS.train, HUB_INTROS.games].forEach(function (id) {
      if (d.narrator.heard.indexOf(id) === -1) d.narrator.heard.push(id);
    });
  }
  return true;
}

export var MILESTONE_MOMENTS = ["rising_rank", "oath_of_fire", "dawn_rank", "first_combat", "dragon"];
export function isMilestone(id) { return MILESTONE_MOMENTS.indexOf(id) >= 0; }

// Le plein écran retenu dans l'écran de fin : le retournement (unique par catégorie) passe avant la
// promotion de ligue, qui devient alors une ligne du parchemin.
export function sessionFullscreen(s) {
  if (!s) return null;
  if (s.turn) return "turn";
  if (s.leagueUp) return "league";
  return null;
}
// Une session qui a montré (ou montrera) une cérémonie consomme l'entrée suivante sur Home.
export function spendsNextEntry(s) { return !!sessionFullscreen(s); }

// Le moment d'Aldric à afficher : le premier contextuel de la file, sinon le premier palier si le budget de
// l'entrée est libre. null = rien pour l'instant (les paliers attendent).
export function pickNarrator(queue, budgetFree) {
  var q = queue || [];
  for (var i = 0; i < q.length; i++) if (!isMilestone(q[i])) return q[i];
  if (!budgetFree) return null;
  for (var j = 0; j < q.length; j++) if (isMilestone(q[j])) return q[j];
  return null;
}
