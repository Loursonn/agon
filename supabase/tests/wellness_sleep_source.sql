-- Tests de 20261222180000_wellness_sleep_source.sql (origine de la nuit).
-- Toujours annulé. Données fictives uniquement (jours inventés, Léa Démo).

BEGIN;

CREATE TEMP TABLE t_res (n serial, name text, ok boolean, detail text) ON COMMIT DROP;
GRANT ALL ON t_res TO anon, authenticated;
GRANT ALL ON SEQUENCE t_res_n_seq TO anon, authenticated;
CREATE TEMP TABLE t_ids ON COMMIT DROP AS
SELECT id AS athlete FROM profiles WHERE full_name = 'Léa Démo' LIMIT 1;
GRANT SELECT ON t_ids TO anon, authenticated;
INSERT INTO t_res (name, ok) SELECT '00 athlète de démo présente', count(*) = 1 FROM t_ids;

SELECT set_config('request.jwt.claims', json_build_object('sub', athlete, 'role', 'authenticated')::text, true) FROM t_ids;
SET LOCAL ROLE authenticated;
SELECT public.wellness_set_day(athlete, '2001-02-01', '{"fatigue":3,"sleepDur":7.5,"sleepSource":"watch"}') FROM t_ids;
SELECT public.wellness_set_day(athlete, '2001-02-02', '{"fatigue":3,"sleepDur":8,"sleepSource":"manual"}') FROM t_ids;
SELECT public.wellness_set_day(athlete, '2001-02-03', '{"fatigue":3,"sleepDur":6}') FROM t_ids;
SELECT public.wellness_set_day(athlete, '2001-02-04', '{"fatigue":3,"sleepDur":6,"sleepSource":"garmin"}') FROM t_ids;

INSERT INTO t_res (name, ok, detail)
SELECT CASE w.day WHEN '2001-02-01' THEN '01 montre' WHEN '2001-02-02' THEN '02 déclarée'
                  WHEN '2001-02-03' THEN '03 ancien client : inconnue' ELSE '04 valeur imprévue : inconnue' END,
       w.sleep_source IS NOT DISTINCT FROM CASE w.day WHEN '2001-02-01' THEN 'watch' WHEN '2001-02-02' THEN 'manual' END
         AND w.sleep_hours IS NOT NULL,
       w.sleep_source
  FROM wellness_entries w JOIN t_ids ON w.athlete_id = t_ids.athlete
 WHERE w.day BETWEEN '2001-02-01' AND '2001-02-04' ORDER BY w.day;

-- Même nuit, seule l'origine change : la ligne doit suivre.
SELECT public.wellness_set_day(athlete, '2001-02-01', '{"fatigue":3,"sleepDur":7.5,"sleepSource":"manual"}') FROM t_ids;
INSERT INTO t_res (name, ok, detail)
SELECT '05 seule l''origine change', w.sleep_source = 'manual', w.sleep_source
  FROM wellness_entries w JOIN t_ids ON w.athlete_id = t_ids.athlete WHERE w.day = '2001-02-01';

RESET ROLE;
SELECT n, name, ok, detail FROM t_res ORDER BY n;
ROLLBACK;
