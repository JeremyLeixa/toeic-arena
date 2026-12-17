/* Lanceur de la suite de tests. `npm test`
 *
 * Liste EXPLICITE plutôt que découverte automatique d'un motif de nom : le dossier
 * tests/ contient aussi des scripts d'ANALYSE (analyze_ranking_*, phase2_widen_*) qui
 * explorent des données et ne sortent pas en code d'erreur. Les ramasser
 * automatiquement donnerait une suite qui « passe » sans rien vérifier.
 *
 * Pour ajouter un test : l'écrire de façon à sortir en process.exit(1) s'il échoue,
 * puis l'ajouter ci-dessous avec une phrase disant ce qu'il protège.
 *
 * Ce qui N'EST PAS ici, et pourquoi :
 *  · validate_toeic_estimation.cjs — embarque sa PROPRE copie de l'algorithme. C'est un
 *    artefact de calibration historique : il ne teste pas le code de production, et ne
 *    sort pas en code d'erreur.
 *  · analyze_ranking_*.cjs, phase2_widen_experiment.cjs — scripts d'analyse.
 *  · scripts/check-security.mjs — a besoin du réseau et de .env, donc `npm run
 *    check:security` séparément. Une suite qui échoue parce qu'on est hors ligne est
 *    une suite qu'on finit par ignorer.
 */
'use strict';
const { execFileSync } = require('child_process');
const path = require('path');

const SUITE = [
  ['check_rpc_contracts.cjs',      'les appels RPC du client correspondent aux signatures SQL'],
  ['check_profile_roundtrip.cjs',  'aucun champ du profil ne se perd entre client, payload et base'],
  ['check_chest_drops.cjs',        'tout butin tiré est persistable et connu'],
  ['check_chest_reveal.cjs',       'la révélation des coffres montre tout le butin, du moins rare au plus rare, et le tell ne ment pas'],
  ['check_economy_parity.cjs',      'les catalogues du serveur (prix, raretes, jetons) = ceux du jeu, et le client n envoie que l identifiant'],
  ['check_fresher_local.cjs',      'la copie locale plus fraîche gagne sur Supabase, avec les champs serveur, et jamais pour un autre élève'],
  ['check_identity.cjs',          'le normaliseur de noms et l\'adresse synthétique n\'ont pas bougé'],
  ['check_xp_gates.cjs',           'les portes XP (accuracy, anti-farming, Focus, boosts, bonus) sont celles du produit'],
  ['check_learner_model.cjs',      'la maîtrise reste récente, les points en jeu priment sur la précision la plus basse, un retournement se prouve'],
  ['check_review.cjs',             'le bestiaire garde ses intervalles, ne punit pas l\'assiduité, et la chasse ne gonfle pas le score TOEIC'],
  ['check_review_lookup.cjs',      'chaque erreur des 16 autres modules entre au bestiaire, sous sa catégorie, et la chasse sait la reposer (options permutées)'],
  ['check_planner.cjs',            'le plan du jour : seuil de la chasse, démarrage à froid, quête d\'enjeu, composition du Drill, journée figée'],
  ['check_mentor_voice.cjs',       'Aldric dit le plan figé : quêtes restantes, +15 XP sur la mission, +25 % sur l\'enjeu payé, icônes existantes'],
  ['check_hub_status.cjs',         'les tuiles des hubs annoncent le vrai coffre de maîtrise et le vrai tarif de la prochaine partie'],
  ['check_mimic_items.cjs',        'les items de Mimic Hunt gardent leurs fragments surlignables, un Mimic par item et une bonne réponse répartie'],
  ['check_office_day.cjs',         'Nine to Five : chaque journée tirée tient dans 9:00-17:00, sans doublon, au format du grade, horloge clémente en bas, réputation bornée'],
  ['check_session_hud.cjs',       'le combo de session tombe sur ses paliers et le fil d\'encre colore la bonne case'],
  ['check_usage_stats.cjs',        'l\'onglet Usage du formateur : fenêtres, abandons jamais comptés comme parties, hubs, capture neuve, câblage'],
  ['check_owner_rule.cjs',         'Phase C : une seule règle de propriété (_owner_ok), aucune copie de la tolérance legacy, jamais « = auth.uid() »'],
  ['check_push_offer.cjs',         'la demande de notifications : après la 1re session, jamais après un refus, iPhone hors appli à part, dernière du budget'],
  ['check_weekly_snapshot.cjs',  'l\'instantané hebdomadaire part avec la semaine finie et son XP, pas la suivante à 0 (podium, rapport formateur)'],
  ['check_honors.cjs',            'le parchemin de fin : Darics regroupés par source, trophées repliés au-delà de 4, sans rien perdre'],
  ['check_interruptions.cjs',     'au plus un plein écran par entrée sur Home : retournement > promotion > Aldric (paliers) > lettre, contextuels jamais reportés ; mots d\'Aldric de Train et Games liés à leur page, épargnés aux élèves déjà actifs'],
  ['check_onb_funnel.cjs',         'l\'entonnoir anonyme de l\'onboarding : fenêtre et mise en service, vue promo/globale, plus forte perte, après le compte, liste blanche SQL = étapes du client, câblage'],
  ['check_scan_replay.cjs',        'le Battle Scan se rejoue à l\'identique depuis sa graine et ses réponses : la reprise après interruption sert la bonne question'],
  ['check_home_agenda.cjs',        'le bouton unique de Home : coffre > Mock > mission (même re-tirée) > chemin, Daily à part, journée finie dite'],
  ['check_part7_items.cjs',        'la banque Part 7 : mots et répliques cités présents, insertions [1]-[4] jamais permutées (keep)'],
  ['check_listening_items.cjs',    'Listening P3/P4 : répliques citées par les questions d\'intention bien dites, locuteurs et voix connus, graphiques'],
  ['validate_endless_resume.cjs',  'la reprise d\'Endless rejoue le même test'],
  ['validate_listening_shuffle.cjs', 'la position des bonnes réponses est randomisée'],
  ['check_option_shuffle.cjs',     'les QCM des modules permutent leurs options sous les bonnes clés, et aucun texte ne désigne une option par sa lettre'],
  ['check_listening_voices.cjs',   'la règle de voix des clips P1/P2 (deux locuteurs, lettres dans la voix de l\'item) n\'a pas bougé'],
  ['check_festivals.cjs',          'les fenêtres des thèmes saisonniers (bornes, Pâques, déc → jan, opt-out > forçage) n\'ont pas bougé'],
  ['check_skins_light.cjs',        'les skins à cartes sombres restent lisibles en mode clair (cartes-nuit)'],
  ['check_tones.cjs',              'titres et pastilles de ligue gardent une variante lisible en mode clair (tone)'],
  ['check_csp.cjs',                'la CSP n\'exécute que les scripts du site (ni inline ni eval), et aucun HTML brut hors icônes'],
  ['check_rgpd_erasure.cjs',        'l\'effacement RGPD purge toutes les tables de l\'élève (élève et formateur) et un refus ne se fait pas passer pour un succes'],
  ['check_join_class_tables.cjs',   'changer de classe déplace toutes les tables rangées par (nom, code de classe), pour le seul propriétaire d\'un compte par e-mail'],
  ['check_email_verify.cjs',        'la confirmation d\'e-mail ne peut être ni fabriquée ni déclarée par le client (liste blanche, droits SQL, jeton haché)'],
  ['check_mock_coverage.cjs',       'le Mock 3 et le Boss comptent partout où les Mocks 1 et 2 comptent (estimateur, trophée, coffre)'],
  ['validate_toeic_shrinkage.cjs','l\'estimateur TOEIC ne réintroduit pas les 3 pathologies'],
  ['check_symbol_census.cjs',      'aucun symbole d\'App.jsx perdu ni dédoublé par le découpage'],
  ['check_import_graph.cjs',       'aucun cycle d\'import dans src/, sens des couches respecté'],
];

const results = [];
const t0 = Date.now();

for (const [file, what] of SUITE) {
  const started = Date.now();
  let ok = true, output = '';
  try {
    output = execFileSync(process.execPath, [path.join(__dirname, file)],
      { cwd: path.join(__dirname, '..'), encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (e) {
    ok = false;
    output = (e.stdout || '') + (e.stderr || '');
  }
  const ms = Date.now() - started;
  results.push({ file, what, ok, ms, output });
  console.log((ok ? '  ok   ' : '  FAIL ') + file.padEnd(34) + (ms + ' ms').padStart(8) + '   ' + what);
  if (!ok) console.log(output.split('\n').map(l => '         ' + l).join('\n'));
  // En CI, l'échec devient une annotation : lisible sur la page du run sans se connecter
  // (les logs, eux, l'exigent). Les 40 dernières lignes suffisent à dire ce qui casse.
  if (!ok && process.env.GITHUB_ACTIONS) {
    const tail = output.trim().split('\n').slice(-40).join('\n');
    const esc = s => s.replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
    console.log('::error title=' + file + '::' + esc(tail));
  }
}

const failed = results.filter(r => !r.ok);
console.log('\n' + (SUITE.length - failed.length) + '/' + SUITE.length
  + ' tests au vert en ' + (Date.now() - t0) + ' ms');
if (failed.length) {
  console.log('Échecs : ' + failed.map(r => r.file).join(', '));
  console.log('\nUn test qui échoue décrit un vrai problème : le corriger, pas l\'ajuster.');
}
process.exit(failed.length === 0 ? 0 : 1);
