-- Tests de 20261207153000_test_library_admin_only.sql : la banque de tests
-- commune (created_by IS NULL) n'est modifiable que par l'admin.
-- Toujours annulé (BEGIN … ROLLBACK) : rien n'est conservé.
-- Avant application :
--   { echo 'BEGIN;'; cat supabase/migrations/20261207153000_test_library_admin_only.sql; sed '/^BEGIN;$/d' supabase/tests/test_library_admin_only.sql; } > "$TMPDIR/x.sql"
-- Chaque ligne de résultat doit avoir ok = true. Aucune donnée réelle affichée.

BEGIN;

CREATE TEMP TABLE t_ids AS
SELECT
  (SELECT id FROM profiles WHERE is_admin LIMIT 1) AS admin,
  (SELECT id FROM profiles WHERE role IN ('coach', 'coach_athlete') AND NOT coalesce(is_admin, false) LIMIT 1) AS coach,
  (SELECT id FROM test_definitions WHERE created_by IS NULL
     AND EXISTS (SELECT 1 FROM test_variables v WHERE v.test_definition_id = test_definitions.id) LIMIT 1) AS lib_def,
  gen_random_uuid() AS own_def;
CREATE TEMP TABLE t_res (name text, ok boolean, detail text);
GRANT ALL ON t_ids, t_res TO anon, authenticated;

INSERT INTO t_res SELECT 'prépa: admin, coach non admin, test livré avec variables',
  admin IS NOT NULL AND coach IS NOT NULL AND lib_def IS NOT NULL, '' FROM t_ids;

-- ---------- COACH NON ADMIN ----------
SELECT set_config('request.jwt.claims', json_build_object('sub', (SELECT coach FROM t_ids), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;
DO $$ DECLARE ids record; n int; BEGIN
  SELECT * INTO ids FROM t_ids;
  SELECT count(*) INTO n FROM test_definitions WHERE id = ids.lib_def;
  INSERT INTO t_res VALUES ('coach: lit un test livré', n = 1, n::text);
  UPDATE test_definitions SET description = description WHERE id = ids.lib_def;
  GET DIAGNOSTICS n = ROW_COUNT;
  INSERT INTO t_res VALUES ('coach: ne modifie pas un test livré', n = 0, n::text);
  DELETE FROM test_definitions WHERE id = ids.lib_def;
  GET DIAGNOSTICS n = ROW_COUNT;
  INSERT INTO t_res VALUES ('coach: ne supprime pas un test livré', n = 0, n::text);
  UPDATE test_variables SET label = label WHERE test_definition_id = ids.lib_def;
  GET DIAGNOSTICS n = ROW_COUNT;
  INSERT INTO t_res VALUES ('coach: ne modifie pas les variables d''un test livré', n = 0, n::text);
  DELETE FROM test_variables WHERE test_definition_id = ids.lib_def;
  GET DIAGNOSTICS n = ROW_COUNT;
  INSERT INTO t_res VALUES ('coach: ne supprime pas les variables d''un test livré', n = 0, n::text);
  BEGIN
    INSERT INTO test_variables (test_definition_id, key, label, unit, value_type, better_when)
    VALUES (ids.lib_def, 'x_test', 'X', '', 'number', 'higher');
    INSERT INTO t_res VALUES ('coach: n''ajoute pas de variable à un test livré', false, 'insert accepté');
  EXCEPTION WHEN insufficient_privilege THEN
    INSERT INTO t_res VALUES ('coach: n''ajoute pas de variable à un test livré', true, 'refusé');
  END;

  -- Ses propres tests : inchangé
  INSERT INTO test_definitions (id, name, kind, created_by) VALUES (ids.own_def, 'Test perso RLS', 'custom', ids.coach);
  INSERT INTO test_variables (test_definition_id, key, label, unit, value_type, better_when)
  VALUES (ids.own_def, 'v1', 'V1', '', 'number', 'higher');
  UPDATE test_definitions SET description = 'ok' WHERE id = ids.own_def;
  GET DIAGNOSTICS n = ROW_COUNT;
  INSERT INTO t_res VALUES ('coach: modifie son propre test', n = 1, n::text);
  DELETE FROM test_variables WHERE test_definition_id = ids.own_def;
  GET DIAGNOSTICS n = ROW_COUNT;
  INSERT INTO t_res VALUES ('coach: supprime les variables de son test', n = 1, n::text);
  DELETE FROM test_definitions WHERE id = ids.own_def;
  GET DIAGNOSTICS n = ROW_COUNT;
  INSERT INTO t_res VALUES ('coach: supprime son propre test', n = 1, n::text);
END $$;
RESET ROLE;

-- ---------- ADMIN ----------
SELECT set_config('request.jwt.claims', json_build_object('sub', (SELECT admin FROM t_ids), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;
DO $$ DECLARE ids record; n int; BEGIN
  SELECT * INTO ids FROM t_ids;
  UPDATE test_definitions SET description = description WHERE id = ids.lib_def;
  GET DIAGNOSTICS n = ROW_COUNT;
  INSERT INTO t_res VALUES ('admin: modifie un test livré', n = 1, n::text);
  UPDATE test_variables SET label = label WHERE test_definition_id = ids.lib_def;
  GET DIAGNOSTICS n = ROW_COUNT;
  INSERT INTO t_res VALUES ('admin: modifie les variables d''un test livré',
    n > 0 AND n = (SELECT count(*) FROM test_variables WHERE test_definition_id = ids.lib_def), n::text);
  INSERT INTO test_variables (test_definition_id, key, label, unit, value_type, better_when)
  VALUES (ids.lib_def, 'x_admin', 'X', '', 'number', 'higher');
  DELETE FROM test_variables WHERE test_definition_id = ids.lib_def AND key = 'x_admin';
  GET DIAGNOSTICS n = ROW_COUNT;
  INSERT INTO t_res VALUES ('admin: ajoute et supprime une variable d''un test livré', n = 1, n::text);
END $$;
RESET ROLE;

SELECT name, ok, left(detail, 60) AS detail FROM t_res;
ROLLBACK;
