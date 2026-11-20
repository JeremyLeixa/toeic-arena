/* Vérification d'e-mail maison : le client ne peut ni fabriquer un jeton ni se déclarer vérifié.
 *
 * POURQUOI CE TEST EXISTE. Depuis le 2026-11-20, students.email_verified_at conditionne l'entrée dans une
 * classe et l'achat de Premium. « Confirm email » de Supabase est désactivé (les comptes à e-mail synthétique
 * en dépendent), donc toute la preuve tient dans trois endroits que rien ne relie au build :
 *  · la liste blanche de save_student : y ajouter email_verified_at ou pending_class_code laisserait le
 *    client se déclarer vérifié, ou choisir sa classe, par une simple sauvegarde ;
 *  · les droits des fonctions SQL : _issue_email_verify_token et confirm_email_verify appelables par anon,
 *    et n'importe qui confirme n'importe quelle adresse sans recevoir le mail ;
 *  · les Edge Functions : un jeton stocké en clair, ou une adresse lue dans la requête plutôt que dans le
 *    compte, et la preuve ne prouve plus rien.
 * Définitions lues : les DERNIÈRES des migrations (ordre des fichiers), comme check_rpc_contracts.
 *
 * Usage : node tests/check_email_verify.cjs
 */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const MIG = path.join(ROOT, 'supabase', 'migrations');

let fails = 0, checks = 0;
const ok = (label, cond) => { checks++; if (!cond) { fails++; console.log('  FAIL ' + label); } };

const files = fs.readdirSync(MIG).filter((x) => x.endsWith('.sql')).sort();
const all = files.map((f) => fs.readFileSync(path.join(MIG, f), 'utf8'));
function lastDef(fn) {
  let body = null;
  const re = new RegExp('CREATE OR REPLACE FUNCTION public\\.' + fn + '\\([\\s\\S]*?\\$function\\$;', 'g');
  for (const sql of all) { let m; re.lastIndex = 0; while ((m = re.exec(sql))) body = m[0]; }
  return body;
}
// Dernière instruction de droits posée sur une fonction : REVOKE … FROM public, anon, authenticated sans GRANT après.
function internal(sig) {
  let state = null;
  const esc = sig.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp('(REVOKE ALL|GRANT EXECUTE) ON FUNCTION public\\.' + esc + ' (FROM|TO) ([a-z_, ]+);', 'g');
  for (const sql of all) { let m; re.lastIndex = 0; while ((m = re.exec(sql))) state = m[1] + ' ' + m[3]; }
  return state === 'REVOKE ALL public, anon, authenticated';
}

// 1. save_student : les deux colonnes hors liste blanche, et jamais écrites.
const save = lastDef('save_student');
ok('save_student : définition trouvée', !!save);
if (save) {
  ['email_verified_at', 'pending_class_code'].forEach((c) =>
    ok('save_student ne touche pas à ' + c + ' (ni liste blanche, ni UPDATE, ni INSERT)', save.indexOf(c) < 0));
}

// 2. Fonctions SQL réservées à service_role.
['_issue_email_verify_token(uuid, text)', 'confirm_email_verify(text)', '_class_joinable(text)',
  '_move_student(uuid, text, text)', '_email_login(uuid)'].forEach((sig) =>
  ok(sig + ' : non appelable par le client', internal(sig)));

// 3. Table des jetons : aucun privilège client, RLS active.
const tok = all.join('\n');
ok('email_verify_tokens : REVOKE des 7 privilèges',
  /REVOKE SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER\s+ON public\.email_verify_tokens FROM anon, authenticated, public;/.test(tok));
ok('email_verify_tokens : RLS active', /ALTER TABLE public\.email_verify_tokens ENABLE ROW LEVEL SECURITY;/.test(tok));
ok('email_verify_tokens : ne stocke que le hachage (colonne token_hash, pas de colonne token)',
  /CREATE TABLE IF NOT EXISTS public\.email_verify_tokens \(\s*token_hash text PRIMARY KEY/.test(tok)
  && !/email_verify_tokens \([^;]*\btoken text\b/.test(tok));

// 4. Émission : adresse lue dans le compte, limites, jamais pour un compte déjà vérifié.
const issue = lastDef('_issue_email_verify_token') || '';
ok('émission : adresse lue dans auth.users (aucun paramètre e-mail)', /FROM auth\.users WHERE id = p_uid/.test(issue) && !/p_email/.test(issue));
ok('émission : un mail par minute', /interval '60 seconds'[\s\S]*'too_soon'/.test(issue));
ok('émission : cinq par 24 heures', /interval '24 hours'\) >= 5[\s\S]*'too_many'/.test(issue));
ok('émission : refuse un compte à e-mail synthétique', /NOT _email_login\(p_uid\)/.test(issue));
ok('émission : hachage SHA-256 exigé', /p_token_hash !~ '\^\[0-9a-f\]\{64\}\$'/.test(issue));

// 5. Confirmation : jeton à usage unique, non expiré, adresse inchangée.
const conf = lastDef('confirm_email_verify') || '';
ok('confirmation : jeton expiré refusé', /t\.expires_at < now\(\)[\s\S]*'expired'/.test(conf));
ok('confirmation : adresse du compte = adresse du jeton', /FROM auth\.users WHERE id = t\.user_id\) IS DISTINCT FROM lower\(t\.email\)/.test(conf));
ok('confirmation : jeton marqué utilisé', /UPDATE email_verify_tokens SET used_at = now\(\)/.test(conf));
ok('confirmation : jonction en attente par la règle commune', /_class_joinable\(v_row\.pending_class_code\)[\s\S]*_move_student\(v_row\.id, v_row\.pending_class_code/.test(conf));
ok('join_class : passe par la même règle de classe', /_class_joinable\(v_code\)/.test(lastDef('join_class') || ''));

// 6. Edge Functions : jeton haché avant la base, identité tirée du JWT.
const fnDir = path.join(ROOT, 'supabase', 'functions');
const reqFn = fs.readFileSync(path.join(fnDir, 'email-verify-request', 'index.ts'), 'utf8');
const confFn = fs.readFileSync(path.join(fnDir, 'email-verify-confirm', 'index.ts'), 'utf8');
ok('request : identité = auth.getUser(jwt), rien lu dans le corps', /admin\.auth\.getUser\(jwt\)/.test(reqFn) && !/req\.json\(\)/.test(reqFn));
ok('request : la base reçoit le hachage', /p_token_hash: await sha256Hex\(token\)/.test(reqFn) && !/p_token_hash: token\b/.test(reqFn));
ok('request : le lien porte le jeton en clair', /\?verify=\$\{encodeURIComponent\(token\)\}/.test(reqFn));
ok('confirm : la base reçoit le hachage', /p_token_hash: await sha256Hex\(token\)/.test(confFn));
ok('confirm : format du jeton contrôlé', /\^\[0-9a-f\]\{64\}\$/.test(confFn));

// 7. Client : le lien ?verify= est lu au format du jeton et court-circuite le flow.
const app = fs.readFileSync(path.join(ROOT, 'src', 'App.jsx'), 'utf8');
ok('App : ?verify= lu au montage, au format du jeton', /get\("verify"\);\s*return t&&\/\^\[0-9a-f\]\{64\}\$\/\.test\(t\)\?t:null;/.test(app));
ok('App : la page de confirmation court-circuite le flow', /if\(verifyToken\)return\(<div className=\{lc\+" onboard-shell"\}><VerifyEmailView token=\{verifyToken\}\/><\/div>\);/.test(app));

console.log((checks - fails) + '/' + checks + ' vérifications de la confirmation d\'e-mail au vert');
process.exit(fails ? 1 : 0);
