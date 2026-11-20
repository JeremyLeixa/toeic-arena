-- ════════════════════════════════════════════════════════════════════════
-- Compte d'abord, classe ensuite, lot 1 : socle SQL (2026-11-20)
-- ════════════════════════════════════════════════════════════════════════
-- ADDITIF : rien dans le client n'appelle encore join_class, leave_class ni my_account_state, et la colonne
-- ajoutée à find_students_by_name est ignorée par le client actuel. Revenir en arrière = DROP des trois
-- fonctions et de _move_student / _email_login, les colonnes et le groupe « solo » peuvent rester.
--
-- Modèle hybride (plan du 2026-11-20). La clé (nom, code de classe) reste celle de toutes les tables et de
-- toutes les RPC. Ce lot ajoute la seule opération qui la change : déplacer une ligne d'une classe à une
-- autre, réservée au PROPRIÉTAIRE de la ligne (auth.uid() = user_id) et aux comptes à vrai e-mail.
--   · « solo » : la classe des comptes sans classe. Type « visitor » → règles freemium existantes.
--   · Un compte à e-mail synthétique (prenom.code@students.verse-arena.fr) ne change pas de classe : son
--     e-mail de connexion CONTIENT le code, le déplacer le rendrait inconnectable.
--   · L'e-mail doit être confirmé pour rejoindre une classe (décision de Jérémy). Sinon le code est gardé
--     dans pending_class_code et la jonction se fera à la confirmation (lot 2).

-- ── Classe « solo » ──
INSERT INTO public.groups (code, name, type)
VALUES ('solo', 'Solo', 'visitor')
ON CONFLICT (code) DO NOTHING;

-- ── Colonnes : jamais dans la liste blanche de save_student (le client ne se déclare pas vérifié) ──
ALTER TABLE public.students ADD COLUMN IF NOT EXISTS email_verified_at timestamptz;
ALTER TABLE public.students ADD COLUMN IF NOT EXISTS pending_class_code text;

-- ── Le compte se connecte-t-il par un vrai e-mail ? ──
-- Miroir de SYNTH_EMAIL_DOMAIN (src/auth.js). Anonyme, sans e-mail ou synthétique → false.
CREATE OR REPLACE FUNCTION public._email_login(p_uid uuid)
RETURNS boolean
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $function$
  SELECT COALESCE((
    SELECT NOT COALESCE(u.is_anonymous, false)
           AND u.email IS NOT NULL
           AND u.email NOT LIKE '%@students.verse-arena.fr'
      FROM auth.users u WHERE u.id = p_uid), false)
$function$;
REVOKE ALL ON FUNCTION public._email_login(uuid) FROM public, anon, authenticated;

-- ── Déplacement d'une ligne et de ses satellites ──
-- Interne : aucune garde ici, les appelants (join_class, leave_class, puis la confirmation d'e-mail au lot 2)
-- ont déjà établi que la session est propriétaire. Une seule transaction (celle de l'appel).
-- TOUTE table rangée par (nom, code de classe) doit être déplacée ici : tests/check_join_class_tables.cjs
-- le vérifie. En oublier une laisse ses lignes dans l'ancienne classe, invisibles sans erreur.
-- name_taken : le nom est pris dans la classe visée, par une ligne students OU par des lignes satellites
-- restées d'un compte supprimé (les index uniques de player_tokens, weekly_snapshots, push_subscriptions et
-- xp_clamp_log refuseraient le déplacement, et on hériterait des données d'un autre).
CREATE OR REPLACE FUNCTION public._move_student(p_id uuid, p_to text, p_new_name text DEFAULT NULL)
RETURNS jsonb
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $function$
DECLARE v_row students; v_from text; v_old text; v_name text; v_nn text; v_out students;
BEGIN
  SELECT * INTO v_row FROM students WHERE id = p_id FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'error', 'no_row'); END IF;
  v_from := v_row.class_code; v_old := v_row.name;
  v_name := COALESCE(NULLIF(btrim(p_new_name), ''), v_old);
  v_nn := norm_name(v_name);
  IF v_from = p_to THEN RETURN jsonb_build_object('ok', false, 'error', 'already_member'); END IF;
  IF v_nn = '' OR char_length(v_name) > 40 THEN RETURN jsonb_build_object('ok', false, 'error', 'bad_name'); END IF;

  IF EXISTS (SELECT 1 FROM students WHERE class_code = p_to AND norm_name(name) = v_nn AND id <> p_id)
     OR EXISTS (SELECT 1 FROM weekly_snapshots   WHERE class_code = p_to AND norm_name(student_name) = v_nn)
     OR EXISTS (SELECT 1 FROM push_subscriptions WHERE class_code = p_to AND norm_name(student_name) = v_nn)
     OR EXISTS (SELECT 1 FROM player_rewards     WHERE class_code = p_to AND norm_name(user_name) = v_nn)
     OR EXISTS (SELECT 1 FROM player_tokens      WHERE class_code = p_to AND norm_name(user_name) = v_nn)
     OR EXISTS (SELECT 1 FROM pending_chests     WHERE class_code = p_to AND norm_name(user_name) = v_nn)
     OR EXISTS (SELECT 1 FROM chest_log          WHERE class_code = p_to AND norm_name(user_name) = v_nn)
     OR EXISTS (SELECT 1 FROM shop_purchases     WHERE class_code = p_to AND norm_name(user_name) = v_nn)
     OR EXISTS (SELECT 1 FROM marks_log          WHERE class_code = p_to AND norm_name(user_name) = v_nn)
     OR EXISTS (SELECT 1 FROM feedback_reports   WHERE class_code = p_to AND norm_name(user_name) = v_nn)
     OR EXISTS (SELECT 1 FROM xp_clamp_log       WHERE class_code = p_to AND norm_name(user_name) = v_nn)
  THEN
    RETURN jsonb_build_object('ok', false, 'error', 'name_taken');
  END IF;

  UPDATE weekly_snapshots   SET class_code = p_to, student_name = v_name WHERE class_code = v_from AND norm_name(student_name) = norm_name(v_old);
  UPDATE push_subscriptions SET class_code = p_to, student_name = v_name WHERE class_code = v_from AND norm_name(student_name) = norm_name(v_old);
  UPDATE player_rewards     SET class_code = p_to, user_name = v_name WHERE class_code = v_from AND norm_name(user_name) = norm_name(v_old);
  UPDATE player_tokens      SET class_code = p_to, user_name = v_name WHERE class_code = v_from AND norm_name(user_name) = norm_name(v_old);
  UPDATE pending_chests     SET class_code = p_to, user_name = v_name WHERE class_code = v_from AND norm_name(user_name) = norm_name(v_old);
  UPDATE chest_log          SET class_code = p_to, user_name = v_name WHERE class_code = v_from AND norm_name(user_name) = norm_name(v_old);
  UPDATE shop_purchases     SET class_code = p_to, user_name = v_name WHERE class_code = v_from AND norm_name(user_name) = norm_name(v_old);
  UPDATE marks_log          SET class_code = p_to, user_name = v_name WHERE class_code = v_from AND norm_name(user_name) = norm_name(v_old);
  UPDATE feedback_reports   SET class_code = p_to, user_name = v_name WHERE class_code = v_from AND norm_name(user_name) = norm_name(v_old);
  UPDATE xp_clamp_log       SET class_code = p_to, user_name = v_name WHERE class_code = v_from AND norm_name(user_name) = norm_name(v_old);
  UPDATE students SET class_code = p_to, name = v_name, pending_class_code = NULL WHERE id = p_id
    RETURNING * INTO v_out;

  RAISE LOG '_move_student: % moved from % to %', p_id, v_from, p_to;
  RETURN jsonb_build_object('ok', true, 'from', v_from, 'student', to_jsonb(v_out));
END;
$function$;
REVOKE ALL ON FUNCTION public._move_student(uuid, text, text) FROM public, anon, authenticated;

-- ── Rejoindre une classe ──
-- La ligne est celle de la session (user_id = auth.uid()), jamais un nom fourni par le client.
-- Refus : no_session, no_row, legacy_account, unknown_code, not_started, expired, already_member,
-- email_unverified (le code est alors gardé dans pending_class_code), name_taken, bad_name.
CREATE OR REPLACE FUNCTION public.join_class(p_code text, p_new_name text DEFAULT NULL)
RETURNS jsonb
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $function$
DECLARE v_uid uuid := auth.uid(); v_code text := lower(btrim(COALESCE(p_code, ''))); v_row students; g groups;
        v_today date := (now() AT TIME ZONE 'Europe/Paris')::date; r jsonb;
BEGIN
  IF v_uid IS NULL THEN RETURN jsonb_build_object('ok', false, 'error', 'no_session'); END IF;
  SELECT * INTO v_row FROM students WHERE user_id IS NOT NULL AND user_id = v_uid
   ORDER BY xp DESC NULLS LAST LIMIT 1;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'error', 'no_row'); END IF;
  IF NOT _email_login(v_uid) THEN RETURN jsonb_build_object('ok', false, 'error', 'legacy_account'); END IF;

  SELECT * INTO g FROM groups WHERE code = v_code;
  -- Les classes de type « visitor » (solo, visitor) ne se rejoignent pas par code : leave_class y ramène.
  IF NOT FOUND OR g.type = 'visitor' OR v_code = 'teacher-internal' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'unknown_code');
  END IF;
  IF g.start_date IS NOT NULL AND g.start_date > v_today THEN
    RETURN jsonb_build_object('ok', false, 'error', 'not_started', 'group', g.name);
  END IF;
  IF g.end_date IS NOT NULL AND g.end_date < v_today THEN
    RETURN jsonb_build_object('ok', false, 'error', 'expired', 'group', g.name);
  END IF;
  IF v_row.class_code = v_code THEN
    RETURN jsonb_build_object('ok', false, 'error', 'already_member', 'group', g.name);
  END IF;
  IF v_row.email_verified_at IS NULL THEN
    UPDATE students SET pending_class_code = v_code WHERE id = v_row.id;
    RETURN jsonb_build_object('ok', false, 'error', 'email_unverified', 'pending', v_code, 'group', g.name);
  END IF;

  r := _move_student(v_row.id, v_code, p_new_name);
  RETURN r || jsonb_build_object('group', g.name);
END;
$function$;
REVOKE ALL ON FUNCTION public.join_class(text, text) FROM public;
GRANT EXECUTE ON FUNCTION public.join_class(text, text) TO anon, authenticated;

-- ── Quitter sa classe (retour en solo) ──
CREATE OR REPLACE FUNCTION public.leave_class(p_new_name text DEFAULT NULL)
RETURNS jsonb
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $function$
DECLARE v_uid uuid := auth.uid(); v_row students;
BEGIN
  IF v_uid IS NULL THEN RETURN jsonb_build_object('ok', false, 'error', 'no_session'); END IF;
  SELECT * INTO v_row FROM students WHERE user_id IS NOT NULL AND user_id = v_uid
   ORDER BY xp DESC NULLS LAST LIMIT 1;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'error', 'no_row'); END IF;
  IF NOT _email_login(v_uid) THEN RETURN jsonb_build_object('ok', false, 'error', 'legacy_account'); END IF;
  RETURN _move_student(v_row.id, 'solo', p_new_name);
END;
$function$;
REVOKE ALL ON FUNCTION public.leave_class(text) FROM public;
GRANT EXECUTE ON FUNCTION public.leave_class(text) TO anon, authenticated;

-- ── État du compte de la session (écran d'attente de confirmation, bandeau) ──
-- NULL si la session n'a pas de ligne. Ne rend que ce qui appartient à la session.
CREATE OR REPLACE FUNCTION public.my_account_state()
RETURNS jsonb
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $function$
  SELECT jsonb_build_object(
           'name',               s.name,
           'class_code',         s.class_code,
           'pending_class_code', s.pending_class_code,
           'email_login',        _email_login(s.user_id),
           'email_verified',     s.email_verified_at IS NOT NULL)
    FROM students s
   WHERE s.user_id IS NOT NULL AND s.user_id = auth.uid()
   ORDER BY s.xp DESC NULLS LAST LIMIT 1;
$function$;
REVOKE ALL ON FUNCTION public.my_account_state() FROM public;
GRANT EXECUTE ON FUNCTION public.my_account_state() TO anon, authenticated;

-- ── Routage du retour : ce compte se connecte-t-il par e-mail ? ──
-- email_login = true → l'écran « entre ton mot de passe » (connexion par e-mail synthétique) ne peut pas
-- marcher pour cette ligne : le client doit envoyer vers la connexion par e-mail (lot 3). Les autres colonnes
-- et le filtrage par code de classe sont inchangés (ne jamais retirer ce filtre : fuite cross-promo, 2026-09-11).
CREATE OR REPLACE FUNCTION public.find_students_by_name(p_name text, p_class_code text)
RETURNS jsonb
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $function$
  SELECT COALESCE(jsonb_agg(to_jsonb(t)), '[]'::jsonb)
    FROM (
      SELECT name, class_code, xp, last_active, joined_at, password_set_at,
             _email_login(user_id) AS email_login
        FROM students
       WHERE class_code = p_class_code
         AND norm_name(name) = norm_name(p_name)
       ORDER BY xp DESC NULLS LAST
    ) t;
$function$;
REVOKE ALL ON FUNCTION public.find_students_by_name(text, text) FROM public;
GRANT EXECUTE ON FUNCTION public.find_students_by_name(text, text) TO anon, authenticated;
