/* Changement de classe : _move_student déplace TOUTES les tables rangées par (nom, code de classe).
 *
 * POURQUOI CE TEST EXISTE. Depuis le 2026-11-20, un compte par e-mail peut rejoindre ou quitter une classe
 * (join_class / leave_class → _move_student). La clé (nom, code de classe) est écrite en texte dans une
 * dizaine de tables, sans clé étrangère. Une table oubliée par le déplacement ne casse rien : ses lignes
 * restent dans l'ancienne classe, et l'élève perd en silence ses jetons, ses coffres ou ses instantanés.
 * Rien d'autre ne relie une nouvelle table satellite à cette fonction.
 *
 * Trois vérifications, sur les DERNIÈRES définitions des migrations (ordre des fichiers) :
 *  1. chaque table de STUDENT_TABLES est déplacée (UPDATE … SET class_code) ET contrôlée à l'arrivée ;
 *  2. toute table que l'effacement RGPD purge (check_rgpd_erasure) est dans STUDENT_TABLES ;
 *  3. toute table créée dans une migration avec une colonne class_code est dans STUDENT_TABLES ou dans
 *     NOT_PER_STUDENT (tables par classe, pas par élève).
 *
 * Usage : node tests/check_join_class_tables.cjs
 */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const MIG = path.join(ROOT, 'supabase', 'migrations');

let fails = 0, checks = 0;
const ok = (label, cond) => { checks++; if (!cond) { fails++; console.log('  FAIL ' + label); } };

// Tables rangées par (nom, code de classe). `students` est déplacée à part, en dernier.
const STUDENT_TABLES = ['weekly_snapshots', 'push_subscriptions', 'player_rewards', 'player_tokens',
  'pending_chests', 'chest_log', 'shop_purchases', 'marks_log', 'feedback_reports', 'xp_clamp_log'];
// Tables qui portent un class_code sans appartenir à un élève : rien à déplacer.
const NOT_PER_STUDENT = ['identity_strict_classes', 'onboarding_steps', 'teacher_audit_log'];
// Tables d'un élève rangées par user_id, pas par (nom, code de classe) : purgées à l'effacement, rien à déplacer.
const BY_USER_ID = ['email_verify_tokens'];

const files = fs.readdirSync(MIG).filter((x) => x.endsWith('.sql')).sort();
const read = (f) => fs.readFileSync(path.join(MIG, f), 'utf8');

function lastDef(fn) {
  let body = null;
  const re = new RegExp('CREATE OR REPLACE FUNCTION public\\.' + fn + '\\([\\s\\S]*?\\$function\\$;', 'g');
  for (const f of files) { const sql = read(f); let m; re.lastIndex = 0; while ((m = re.exec(sql))) body = m[0]; }
  return body;
}

const move = lastDef('_move_student');
ok('_move_student : définition trouvée', !!move);
if (move) {
  STUDENT_TABLES.forEach((t) => {
    ok('_move_student déplace ' + t, new RegExp('UPDATE ' + t + '\\s+SET class_code = p_to').test(move));
    ok('_move_student contrôle ' + t + ' à l\'arrivée (name_taken)',
      new RegExp('EXISTS \\(SELECT 1 FROM ' + t + '\\s+WHERE class_code = p_to').test(move));
  });
  const iStudents = move.search(/UPDATE students SET class_code = p_to/);
  ok('_move_student déplace students', iStudents > 0);
  ok('_move_student : students en dernier', iStudents > 0 && !/UPDATE (?!students)\w+\s+SET class_code/.test(move.slice(iStudents)));
  ok('_move_student : interne (non appelable par le client)',
    files.some((f) => /REVOKE ALL ON FUNCTION public\._move_student\(uuid, text, text\) FROM public, anon, authenticated;/.test(read(f))));
}
for (const fn of ['join_class', 'leave_class']) {
  const d = lastDef(fn);
  ok(fn + ' : définition trouvée', !!d);
  if (!d) continue;
  ok(fn + ' : la ligne vient de la session (user_id = v_uid), jamais d\'un nom', /WHERE user_id IS NOT NULL AND user_id = v_uid/.test(d) && !/p_name/.test(d));
  ok(fn + ' : refuse sans session', /IF v_uid IS NULL THEN RETURN/.test(d));
  ok(fn + ' : refuse un compte à e-mail synthétique', /NOT _email_login\(v_uid\)/.test(d));
}
const join = lastDef('join_class') || '';
ok('join_class : e-mail non confirmé = jonction en attente, pas de déplacement',
  /email_verified_at IS NULL[\s\S]*pending_class_code = v_code[\s\S]*RETURN[\s\S]*_move_student/.test(join));

// 2. Ce que l'effacement purge doit aussi être déplacé.
const era = fs.readFileSync(path.join(__dirname, 'check_rgpd_erasure.cjs'), 'utf8');
const m = era.match(/const TABLES = \[([\s\S]*?)\];/);
ok('liste de check_rgpd_erasure lisible', !!m);
if (m) {
  (m[1].match(/'([a-z_]+)'/g) || []).map((s) => s.replace(/'/g, '')).filter((t) => t !== 'students' && BY_USER_ID.indexOf(t) < 0)
    .forEach((t) => ok('table purgée par l\'effacement et déplacée : ' + t, STUDENT_TABLES.indexOf(t) >= 0));
}

// 3. Toute table créée avec un class_code est connue.
for (const f of files) {
  const sql = read(f);
  const re = /CREATE TABLE (?:IF NOT EXISTS )?(?:public\.)?([a-z_0-9]+)\s*\(([\s\S]*?)\);/g;
  let c;
  while ((c = re.exec(sql))) {
    if (!/\bclass_code\b/.test(c[2]) || /backup/.test(c[1])) continue;
    ok(c[1] + ' (' + f + ') porte un class_code : déplacée ou déclarée par classe',
      STUDENT_TABLES.indexOf(c[1]) >= 0 || NOT_PER_STUDENT.indexOf(c[1]) >= 0);
  }
}

console.log((checks - fails) + '/' + checks + ' vérifications du changement de classe au vert');
process.exit(fails ? 1 : 0);
