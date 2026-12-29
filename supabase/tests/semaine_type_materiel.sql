-- Tests de 20261229120000_semaine_type_materiel.sql : athlète, coach, coach
-- tiers, autre athlète, anonyme. Toujours annulé (ROLLBACK), données fictives.
-- Sur agon-test : supabase db query --linked -f supabase/tests/semaine_type_materiel.sql
BEGIN;

CREATE TEMP TABLE t_res (n serial, name text, ok boolean, detail text) ON COMMIT DROP;
GRANT ALL ON t_res TO anon, authenticated;
GRANT ALL ON SEQUENCE t_res_n_seq TO anon, authenticated;

CREATE TEMP TABLE t_ids ON COMMIT DROP AS
SELECT a.id AS athlete, a.coach_id AS coach,
  (SELECT c.id FROM profiles c
    WHERE c.role IN ('coach', 'coach_athlete') AND c.id <> a.coach_id AND NOT coalesce(c.is_admin, false)
      AND NOT EXISTS (SELECT 1 FROM athlete_co_coaches cc WHERE cc.athlete_id = a.id AND cc.co_coach_id = c.id)
    ORDER BY c.created_at LIMIT 1) AS other_coach,
  (SELECT o.id FROM profiles o WHERE o.role = 'athlete' AND o.id <> a.id ORDER BY o.created_at LIMIT 1) AS other_athlete
FROM profiles a WHERE a.full_name = 'Léa Démo' AND a.coach_id IS NOT NULL LIMIT 1;
GRANT SELECT ON t_ids TO anon, authenticated;
DELETE FROM athlete_week_days WHERE athlete_id = (SELECT athlete FROM t_ids);
DELETE FROM athlete_equipment WHERE athlete_id = (SELECT athlete FROM t_ids);

INSERT INTO t_res (name, ok) SELECT '00 jeu de test',
  athlete IS NOT NULL AND coach IS NOT NULL AND other_coach IS NOT NULL AND other_athlete IS NOT NULL FROM t_ids;

-- ── Athlète ──
SELECT set_config('request.jwt.claims', json_build_object('sub', athlete, 'role', 'authenticated')::text, true) FROM t_ids;
SET LOCAL ROLE authenticated;

INSERT INTO athlete_week_days (athlete_id, dow, available) SELECT athlete, 6, false FROM t_ids;
INSERT INTO athlete_week_days (athlete_id, dow, available, moment, max_minutes, note) SELECT athlete, 1, true, 'matin', 90, 'test' FROM t_ids;
INSERT INTO athlete_equipment (athlete_id, item, has_access) SELECT athlete, 'skierg', false FROM t_ids;
INSERT INTO t_res (name, ok, detail) SELECT '01 athlète : deux jours enregistrés', count(*) = 2, count(*)::text FROM athlete_week_days WHERE athlete_id = (SELECT athlete FROM t_ids);

DO $$ BEGIN
  INSERT INTO athlete_week_days (athlete_id, dow, available) SELECT athlete, 7, true FROM t_ids;
  INSERT INTO t_res (name, ok) VALUES ('02 jour 7 refusé', false);
EXCEPTION WHEN check_violation THEN INSERT INTO t_res (name, ok) VALUES ('02 jour 7 refusé', true); END $$;
DO $$ BEGIN
  INSERT INTO athlete_week_days (athlete_id, dow, available, moment) SELECT athlete, 2, false, 'soir' FROM t_ids;
  INSERT INTO t_res (name, ok) VALUES ('03 indisponible avec un moment refusé', false);
EXCEPTION WHEN check_violation THEN INSERT INTO t_res (name, ok) VALUES ('03 indisponible avec un moment refusé', true); END $$;
DO $$ BEGIN
  INSERT INTO athlete_week_days (athlete_id, dow, available, moment) SELECT athlete, 2, true, 'nuit' FROM t_ids;
  INSERT INTO t_res (name, ok) VALUES ('04 moment inconnu refusé', false);
EXCEPTION WHEN check_violation THEN INSERT INTO t_res (name, ok) VALUES ('04 moment inconnu refusé', true); END $$;
DO $$ BEGIN
  INSERT INTO athlete_week_days (athlete_id, dow, available) SELECT other_athlete, 0, false FROM t_ids;
  INSERT INTO t_res (name, ok) VALUES ('05 écrire chez un autre athlète refusé', false);
EXCEPTION WHEN insufficient_privilege THEN INSERT INTO t_res (name, ok) VALUES ('05 écrire chez un autre athlète refusé', true); END $$;

-- ── Coach de l'athlète : lit et modifie ──
SELECT set_config('request.jwt.claims', json_build_object('sub', coach, 'role', 'authenticated')::text, true) FROM t_ids;
INSERT INTO t_res (name, ok, detail) SELECT '06 coach lit la semaine', count(*) = 2, count(*)::text FROM athlete_week_days WHERE athlete_id = (SELECT athlete FROM t_ids);
INSERT INTO athlete_week_days (athlete_id, dow, available, max_minutes) SELECT athlete, 6, true, 60 FROM t_ids
  ON CONFLICT (athlete_id, dow) DO UPDATE SET available = excluded.available, max_minutes = excluded.max_minutes;
INSERT INTO t_res (name, ok) SELECT '07 coach modifie un jour', available AND max_minutes = 60 FROM athlete_week_days WHERE dow = 6 AND athlete_id = (SELECT athlete FROM t_ids);
INSERT INTO athlete_equipment (athlete_id, item, has_access) SELECT athlete, 'rameur', true FROM t_ids;
INSERT INTO t_res (name, ok, detail) SELECT '08 coach complète le matériel', count(*) = 2, count(*)::text FROM athlete_equipment WHERE athlete_id = (SELECT athlete FROM t_ids);

-- ── Coach tiers et autre athlète : rien ──
SELECT set_config('request.jwt.claims', json_build_object('sub', other_coach, 'role', 'authenticated')::text, true) FROM t_ids;
INSERT INTO t_res (name, ok) SELECT '09 coach tiers ne lit rien',
  NOT EXISTS (SELECT 1 FROM athlete_week_days WHERE athlete_id = (SELECT athlete FROM t_ids))
  AND NOT EXISTS (SELECT 1 FROM athlete_equipment WHERE athlete_id = (SELECT athlete FROM t_ids));
DO $$ BEGIN
  INSERT INTO athlete_equipment (athlete_id, item, has_access) SELECT athlete, 'sled', true FROM t_ids;
  INSERT INTO t_res (name, ok) VALUES ('10 coach tiers n''écrit pas', false);
EXCEPTION WHEN insufficient_privilege THEN INSERT INTO t_res (name, ok) VALUES ('10 coach tiers n''écrit pas', true); END $$;
SELECT set_config('request.jwt.claims', json_build_object('sub', other_athlete, 'role', 'authenticated')::text, true) FROM t_ids;
INSERT INTO t_res (name, ok) SELECT '11 autre athlète ne lit rien',
  NOT EXISTS (SELECT 1 FROM athlete_week_days WHERE athlete_id = (SELECT athlete FROM t_ids));

-- ── Anonyme ──
RESET ROLE;
SET LOCAL ROLE anon;
DO $$ BEGIN
  PERFORM 1 FROM public.athlete_week_days LIMIT 1;
  INSERT INTO t_res (name, ok) VALUES ('12 anonyme refusé', false);
EXCEPTION WHEN insufficient_privilege THEN INSERT INTO t_res (name, ok) VALUES ('12 anonyme refusé', true); END $$;

RESET ROLE;
SELECT name, ok, detail FROM t_res ORDER BY n;
ROLLBACK;
