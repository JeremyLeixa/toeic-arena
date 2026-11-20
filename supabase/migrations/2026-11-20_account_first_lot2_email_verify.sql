-- ════════════════════════════════════════════════════════════════════════
-- Compte d'abord, classe ensuite, lot 2 : vérification d'e-mail maison (2026-11-20)
-- ════════════════════════════════════════════════════════════════════════
-- ADDITIF : rien dans le client n'appelle encore les Edge Functions email-verify-*. Seule réécriture d'une
-- fonction déjà en service : join_class (lot 1, pas encore appelée par le client) et les deux effacements RGPD.
--
-- Pourquoi maison : « Confirm email » de Supabase Auth doit rester DÉSACTIVÉ. Il vaut pour tous les comptes,
-- et les comptes à e-mail synthétique (prenom.code@students.verse-arena.fr) ne reçoivent aucun mail
-- (src/auth.js). Conséquence : auth.users.email_confirmed_at est posé d'office à l'inscription et ne prouve
-- rien. La seule preuve est students.email_verified_at, posée ici.
--
-- Circuit : email-verify-request (Edge Function, JWT de l'élève) tire un jeton, n'en stocke que le SHA-256
-- (_issue_email_verify_token) et envoie le lien /?verify=<jeton>. email-verify-confirm reçoit le jeton, le
-- hache et appelle confirm_email_verify : e-mail confirmé, et jonction de classe en attente exécutée.
-- Les deux fonctions SQL ne sont appelables que par service_role : le client ne peut ni fabriquer un jeton
-- ni se déclarer vérifié.

CREATE TABLE IF NOT EXISTS public.email_verify_tokens (
  token_hash text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  used_at timestamptz
);
CREATE INDEX IF NOT EXISTS email_verify_tokens_user_idx ON public.email_verify_tokens (user_id, created_at DESC);
ALTER TABLE public.email_verify_tokens ENABLE ROW LEVEL SECURITY;
REVOKE SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER
  ON public.email_verify_tokens FROM anon, authenticated, public;

-- ── Une classe peut-elle être rejointe par code ? ──
-- Partagé par join_class et confirm_email_verify (jonction en attente) : une seule règle.
CREATE OR REPLACE FUNCTION public._class_joinable(p_code text)
RETURNS jsonb
  LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $function$
DECLARE g groups; v_today date := (now() AT TIME ZONE 'Europe/Paris')::date;
BEGIN
  SELECT * INTO g FROM groups WHERE code = p_code;
  -- Les classes de type « visitor » (solo, visitor) ne se rejoignent pas par code : leave_class y ramène.
  IF NOT FOUND OR g.type = 'visitor' OR p_code = 'teacher-internal' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'unknown_code');
  END IF;
  IF g.start_date IS NOT NULL AND g.start_date > v_today THEN
    RETURN jsonb_build_object('ok', false, 'error', 'not_started', 'group', g.name);
  END IF;
  IF g.end_date IS NOT NULL AND g.end_date < v_today THEN
    RETURN jsonb_build_object('ok', false, 'error', 'expired', 'group', g.name);
  END IF;
  RETURN jsonb_build_object('ok', true, 'group', g.name);
END;
$function$;
REVOKE ALL ON FUNCTION public._class_joinable(text) FROM public, anon, authenticated;

-- ── join_class : même comportement qu'au lot 1, la règle de classe passe par _class_joinable ──
CREATE OR REPLACE FUNCTION public.join_class(p_code text, p_new_name text DEFAULT NULL)
RETURNS jsonb
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $function$
DECLARE v_uid uuid := auth.uid(); v_code text := lower(btrim(COALESCE(p_code, ''))); v_row students; c jsonb; r jsonb;
BEGIN
  IF v_uid IS NULL THEN RETURN jsonb_build_object('ok', false, 'error', 'no_session'); END IF;
  SELECT * INTO v_row FROM students WHERE user_id IS NOT NULL AND user_id = v_uid
   ORDER BY xp DESC NULLS LAST LIMIT 1;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'error', 'no_row'); END IF;
  IF NOT _email_login(v_uid) THEN RETURN jsonb_build_object('ok', false, 'error', 'legacy_account'); END IF;

  c := _class_joinable(v_code);
  IF NOT (c->>'ok')::boolean THEN RETURN c; END IF;
  IF v_row.class_code = v_code THEN
    RETURN jsonb_build_object('ok', false, 'error', 'already_member', 'group', c->>'group');
  END IF;
  IF v_row.email_verified_at IS NULL THEN
    UPDATE students SET pending_class_code = v_code WHERE id = v_row.id;
    RETURN jsonb_build_object('ok', false, 'error', 'email_unverified', 'pending', v_code, 'group', c->>'group');
  END IF;

  r := _move_student(v_row.id, v_code, p_new_name);
  RETURN r || jsonb_build_object('group', c->>'group');
END;
$function$;
REVOKE ALL ON FUNCTION public.join_class(text, text) FROM public;
GRANT EXECUTE ON FUNCTION public.join_class(text, text) TO anon, authenticated;

-- ── Émission d'un jeton (service_role seulement) ──
-- p_token_hash = SHA-256 hexadécimal du jeton tiré par l'Edge Function : le jeton en clair n'existe que dans
-- le mail. Limites : un mail par minute, cinq par 24 h. L'adresse est lue dans auth.users, jamais fournie.
CREATE OR REPLACE FUNCTION public._issue_email_verify_token(p_uid uuid, p_token_hash text)
RETURNS jsonb
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $function$
DECLARE v_email text; v_row students;
BEGIN
  IF p_uid IS NULL THEN RETURN jsonb_build_object('ok', false, 'error', 'no_session'); END IF;
  IF p_token_hash IS NULL OR p_token_hash !~ '^[0-9a-f]{64}$' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'bad_token');
  END IF;
  IF NOT _email_login(p_uid) THEN RETURN jsonb_build_object('ok', false, 'error', 'legacy_account'); END IF;
  SELECT * INTO v_row FROM students WHERE user_id IS NOT NULL AND user_id = p_uid
   ORDER BY xp DESC NULLS LAST LIMIT 1;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'error', 'no_row'); END IF;
  IF v_row.email_verified_at IS NOT NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'already_verified');
  END IF;
  IF EXISTS (SELECT 1 FROM email_verify_tokens WHERE user_id = p_uid AND created_at > now() - interval '60 seconds') THEN
    RETURN jsonb_build_object('ok', false, 'error', 'too_soon');
  END IF;
  IF (SELECT count(*) FROM email_verify_tokens WHERE user_id = p_uid AND created_at > now() - interval '24 hours') >= 5 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'too_many');
  END IF;
  SELECT lower(email) INTO v_email FROM auth.users WHERE id = p_uid;
  INSERT INTO email_verify_tokens(token_hash, user_id, email, expires_at)
    VALUES (p_token_hash, p_uid, v_email, now() + interval '24 hours');
  RETURN jsonb_build_object('ok', true, 'email', v_email, 'name', v_row.name);
END;
$function$;
REVOKE ALL ON FUNCTION public._issue_email_verify_token(uuid, text) FROM public, anon, authenticated;

-- ── Confirmation (service_role seulement) ──
-- Un jeton déjà utilisé rend ok (second clic sur le lien : pas d'écran d'erreur). L'adresse du compte doit
-- encore être celle du jeton : un lien envoyé à une ancienne adresse ne confirme pas la nouvelle.
-- Jonction en attente : exécutée ici. name_taken laisse pending_class_code (le client redemandera un nom) ;
-- classe devenue inconnue, pas commencée ou expirée → l'attente est effacée.
CREATE OR REPLACE FUNCTION public.confirm_email_verify(p_token_hash text)
RETURNS jsonb
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $function$
DECLARE t email_verify_tokens; v_row students; c jsonb; r jsonb; v_joined text; v_join_error text;
BEGIN
  SELECT * INTO t FROM email_verify_tokens WHERE token_hash = p_token_hash FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'error', 'invalid'); END IF;
  SELECT * INTO v_row FROM students WHERE user_id IS NOT NULL AND user_id = t.user_id
   ORDER BY xp DESC NULLS LAST LIMIT 1 FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'error', 'no_row'); END IF;
  IF t.used_at IS NOT NULL THEN
    RETURN jsonb_build_object('ok', true, 'already', true, 'name', v_row.name);
  END IF;
  IF t.expires_at < now() THEN RETURN jsonb_build_object('ok', false, 'error', 'expired'); END IF;
  IF (SELECT lower(email) FROM auth.users WHERE id = t.user_id) IS DISTINCT FROM lower(t.email) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'invalid');
  END IF;

  UPDATE students SET email_verified_at = COALESCE(email_verified_at, now()) WHERE id = v_row.id;
  UPDATE email_verify_tokens SET used_at = now() WHERE token_hash = p_token_hash;

  IF v_row.pending_class_code IS NOT NULL THEN
    c := _class_joinable(v_row.pending_class_code);
    IF (c->>'ok')::boolean THEN
      r := _move_student(v_row.id, v_row.pending_class_code, NULL);
      IF (r->>'ok')::boolean THEN v_joined := c->>'group'; ELSE v_join_error := r->>'error'; END IF;
    ELSE
      v_join_error := c->>'error';
    END IF;
    IF v_join_error IS NOT NULL AND v_join_error <> 'name_taken' THEN
      UPDATE students SET pending_class_code = NULL WHERE id = v_row.id;
    END IF;
  END IF;

  RETURN jsonb_build_object('ok', true, 'name', v_row.name, 'joined', v_joined, 'join_error', v_join_error);
END;
$function$;
REVOKE ALL ON FUNCTION public.confirm_email_verify(text) FROM public, anon, authenticated;

-- ── Effacement RGPD : jetons de vérification et journal du garde-fou XP ──
-- Logique reproduite À L'IDENTIQUE de 2026-09-24_rgpd_purge_feedback.sql, deux purges en plus :
--  · email_verify_tokens (porte l'adresse e-mail ; rangée par user_id) ;
--  · xp_clamp_log (porte le nom de l'élève ; oubliée depuis sa création, vide à ce jour).
CREATE OR REPLACE FUNCTION public.delete_my_account(p_name text, p_class_code text)
RETURNS jsonb
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $function$
DECLARE v_owner uuid; v_uid uuid; v_found boolean;
BEGIN
  v_uid := auth.uid();
  SELECT user_id, true INTO v_owner, v_found
    FROM students WHERE name = p_name AND class_code = p_class_code;
  IF NOT COALESCE(v_found, false) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'no_student');
  END IF;
  IF v_owner IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'not_secured');
  END IF;
  IF v_owner IS DISTINCT FROM v_uid THEN
    RETURN jsonb_build_object('ok', false, 'error', 'not_owner');
  END IF;

  DELETE FROM weekly_snapshots   WHERE user_id = v_uid
                                    OR (student_name = p_name AND class_code = p_class_code);
  DELETE FROM push_subscriptions WHERE student_name = p_name AND class_code = p_class_code;
  DELETE FROM player_rewards     WHERE user_name = p_name AND class_code = p_class_code;
  DELETE FROM player_tokens      WHERE user_name = p_name AND class_code = p_class_code;
  DELETE FROM pending_chests     WHERE user_name = p_name AND class_code = p_class_code;
  DELETE FROM chest_log          WHERE user_name = p_name AND class_code = p_class_code;
  DELETE FROM shop_purchases     WHERE user_name = p_name AND class_code = p_class_code;
  DELETE FROM marks_log          WHERE user_name = p_name AND class_code = p_class_code;
  DELETE FROM feedback_reports   WHERE user_name = p_name AND class_code = p_class_code;
  DELETE FROM xp_clamp_log       WHERE user_name = p_name AND class_code = p_class_code;
  DELETE FROM email_verify_tokens WHERE user_id = v_uid;
  DELETE FROM students           WHERE name = p_name AND class_code = p_class_code;

  RETURN jsonb_build_object('ok', true);
END;
$function$;

CREATE OR REPLACE FUNCTION public.teacher_delete_student(
  p_code text, p_name text, p_class_code text
) RETURNS jsonb
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $function$
DECLARE v_role text; v_owner text; v_found boolean;
BEGIN
  v_role := teacher_role_of(p_code);
  IF v_role IS NULL THEN RETURN jsonb_build_object('ok', false, 'error', 'invalid_code'); END IF;

  SELECT true INTO v_found FROM students WHERE name = p_name AND class_code = p_class_code;
  IF NOT COALESCE(v_found, false) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'no_student');
  END IF;

  -- Portée : la cohorte de l'élève doit appartenir au formateur (admin = toutes).
  IF v_role <> 'admin' THEN
    SELECT teacher_code INTO v_owner FROM groups WHERE code = p_class_code;
    IF v_owner IS DISTINCT FROM p_code THEN
      RETURN jsonb_build_object('ok', false, 'error', 'not_owner');
    END IF;
  END IF;

  DELETE FROM weekly_snapshots   WHERE student_name = p_name AND class_code = p_class_code;
  DELETE FROM push_subscriptions WHERE student_name = p_name AND class_code = p_class_code;
  DELETE FROM player_rewards     WHERE user_name = p_name AND class_code = p_class_code;
  DELETE FROM player_tokens      WHERE user_name = p_name AND class_code = p_class_code;
  DELETE FROM pending_chests     WHERE user_name = p_name AND class_code = p_class_code;
  DELETE FROM chest_log          WHERE user_name = p_name AND class_code = p_class_code;
  DELETE FROM shop_purchases     WHERE user_name = p_name AND class_code = p_class_code;
  DELETE FROM marks_log          WHERE user_name = p_name AND class_code = p_class_code;
  DELETE FROM feedback_reports   WHERE user_name = p_name AND class_code = p_class_code;
  DELETE FROM xp_clamp_log       WHERE user_name = p_name AND class_code = p_class_code;
  DELETE FROM email_verify_tokens WHERE user_id IN (SELECT user_id FROM students WHERE name = p_name AND class_code = p_class_code);
  DELETE FROM students           WHERE name = p_name AND class_code = p_class_code;

  INSERT INTO teacher_audit_log(actor, role, action, target, details)
    VALUES(left(md5(p_code),8), v_role, 'delete_student', p_class_code,
           jsonb_build_object('name', p_name));

  RETURN jsonb_build_object('ok', true);
END;
$function$;
