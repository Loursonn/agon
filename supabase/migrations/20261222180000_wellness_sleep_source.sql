-- Origine de la nuit du wellness : relevée par la montre ou déclarée.
--
-- Les données Garmin et COROS ne partent jamais vers une IA. Le wellness
-- préremplit la nuit avec celle de la montre sans noter d'où elle vient :
-- l'API coach et la synthèse IA ne pouvaient pas l'écarter.
--
-- `sleep_source` : 'watch', 'manual', ou NULL (inconnu : saisies d'avant, et
-- client de prod tant qu'il n'envoie pas `sleepSource`). Aucune ligne existante
-- n'est modifiée. Additif : l'ancien client ignore la colonne.
--
-- Les deux fonctions sont celles en place, plus cette colonne.

ALTER TABLE public.wellness_entries ADD COLUMN IF NOT EXISTS sleep_source text;

ALTER TABLE public.wellness_entries DROP CONSTRAINT IF EXISTS wellness_entries_sleep_source_check;
ALTER TABLE public.wellness_entries ADD CONSTRAINT wellness_entries_sleep_source_check
  CHECK (sleep_source IN ('watch', 'manual'));

COMMENT ON COLUMN public.wellness_entries.sleep_source IS
  'Origine de la nuit : watch (montre), manual (déclarée), NULL (inconnue). Une nuit de montre ne part jamais vers une IA (_shared/watchOrigin.ts).';

CREATE OR REPLACE FUNCTION public.health_parse_wellness(p_athlete uuid, p_key text, p_v jsonb, p_archived boolean) RETURNS public.wellness_entries
    LANGUAGE plpgsql IMMUTABLE
    SET search_path TO 'public'
    AS $_$
DECLARE
  r     public.wellness_entries;
  items jsonb;
  w     numeric;
BEGIN
  IF p_v IS NULL OR jsonb_typeof(p_v) <> 'object' THEN RETURN NULL; END IF;
  r.day := coalesce(public.health_day(p_key),
                    CASE WHEN jsonb_typeof(p_v->'date') = 'string' THEN public.health_day(p_v->>'date') END);
  IF r.day IS NULL THEN RETURN NULL; END IF;

  r.athlete_id := p_athlete;
  items := CASE WHEN jsonb_typeof(p_v->'items') = 'object' THEN p_v->'items' ELSE p_v END;
  r.fatigue := public.health_item(items->'fatigue');
  r.sommeil := public.health_item(items->'sommeil');
  r.stress  := public.health_item(items->'stress');
  r.energie := public.health_item(items->'energie');
  r.doms    := public.health_item(items->'doms');
  r.envie   := public.health_item(items->'envie');

  r.bedtime := public.health_hm(p_v->'coucher');
  r.wake    := public.health_hm(p_v->'reveil');
  r.sleep_hours := CASE WHEN public.health_num(p_v->'sleepDur') BETWEEN 0 AND 24 THEN public.health_num(p_v->'sleepDur') END;
  -- Nuit relevée par la montre ou déclarée ; autre valeur ou absent : inconnu.
  r.sleep_source := CASE WHEN p_v->>'sleepSource' IN ('watch', 'manual') THEN p_v->>'sleepSource' END;
  r.sleep_interrupted := CASE WHEN jsonb_typeof(p_v->'sleepInterrupt') = 'boolean' THEN (p_v->>'sleepInterrupt')::boolean END;
  r.sleep_interrupt_note := public.health_text(p_v->'sleepInterruptNote');

  r.doms_zones := coalesce((
    SELECT array_agg(z #>> '{}' ORDER BY o)
      FROM jsonb_array_elements(CASE WHEN jsonb_typeof(p_v->'domsZones') = 'array' THEN p_v->'domsZones' ELSE '[]'::jsonb END)
           WITH ORDINALITY AS t(z, o)
     WHERE jsonb_typeof(z) = 'string'), '{}');

  -- Points : x, y numériques, side front/back ; id gardé (toujours présent en
  -- prod), sinon "side-x-y" ; intensité seulement si numérique.
  r.doms_points := coalesce((
    SELECT jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
             'id', CASE WHEN jsonb_typeof(pt->'id') IN ('string', 'number', 'boolean') THEN pt->>'id'
                        ELSE (pt->>'side') || '-' || public.health_num(pt->'x')::text || '-' || public.health_num(pt->'y')::text END,
             'x', to_jsonb(public.health_num(pt->'x')),
             'y', to_jsonb(public.health_num(pt->'y')),
             'side', pt->>'side',
             'intensity', to_jsonb(public.health_num(pt->'intensity')))) ORDER BY o)
      FROM jsonb_array_elements(CASE WHEN jsonb_typeof(p_v->'domsPoints') = 'array' THEN p_v->'domsPoints' ELSE '[]'::jsonb END)
           WITH ORDINALITY AS t(pt, o)
     WHERE jsonb_typeof(pt) = 'object'
       AND public.health_num(pt->'x') IS NOT NULL AND public.health_num(pt->'y') IS NOT NULL
       AND pt->>'side' IN ('front', 'back')), '[]'::jsonb);

  -- Carte du corps par zones (planche wellness 12/11) : { zone: 1 légère | 2 marquée | 3 intense }.
  r.doms_levels := coalesce((
    SELECT jsonb_object_agg(z.k, (z.v #>> '{}')::smallint)
      FROM jsonb_each(CASE WHEN jsonb_typeof(p_v->'domsLevels') = 'object' THEN p_v->'domsLevels' ELSE '{}'::jsonb END) AS z(k, v)
     WHERE jsonb_typeof(z.v) = 'number' AND (z.v #>> '{}')::numeric IN (1, 2, 3)), '{}'::jsonb);
  -- Carte douleur (2ᵉ corps, 14/11) : { zone: 0..10 entier }, le reste écarté.
  r.pain_levels := coalesce((
    SELECT jsonb_object_agg(z.k, (z.v #>> '{}')::smallint)
      FROM jsonb_each(CASE WHEN jsonb_typeof(p_v->'painLevels') = 'object' THEN p_v->'painLevels' ELSE '{}'::jsonb END) AS z(k, v)
     WHERE btrim(z.k) <> '' AND length(z.k) <= 40
       AND jsonb_typeof(z.v) = 'number'
       AND (z.v #>> '{}')::numeric BETWEEN 0 AND 10
       AND (z.v #>> '{}')::numeric = trunc((z.v #>> '{}')::numeric)), '{}'::jsonb);
  -- Note du jour : la plus forte des zones s'il y en a (`painOf` du domaine), sinon la note seule.
  r.pain := CASE
    WHEN r.pain_levels <> '{}'::jsonb THEN (SELECT max((v #>> '{}')::smallint) FROM jsonb_each(r.pain_levels) AS t(k, v))
    WHEN public.health_num(p_v->'pain') BETWEEN 0 AND 10
     AND public.health_num(p_v->'pain') = trunc(public.health_num(p_v->'pain'))
    THEN public.health_num(p_v->'pain')::smallint END;
  r.sick := CASE WHEN jsonb_typeof(p_v->'sick') = 'boolean' THEN (p_v->>'sick')::boolean END;
  -- Séance de la veille à laquelle les courbatures sont rattachées (planche wellness).
  IF jsonb_typeof(p_v->'domsWorkout') = 'object'
     AND (p_v->'domsWorkout'->>'id') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
    r.doms_workout_id := (p_v->'domsWorkout'->>'id')::uuid;
    r.doms_workout_name := left(public.health_text(p_v->'domsWorkout'->'name'), 200);
  END IF;
  r.injury_note := coalesce(public.health_text(p_v->'injComment'), public.health_text(p_v->'injuryNote'));
  -- `raw.poids ?? raw.weightKg` : poids absent ou null → weightKg.
  w := public.health_num(CASE WHEN jsonb_typeof(p_v->'poids') IS NOT NULL AND jsonb_typeof(p_v->'poids') <> 'null'
                              THEN p_v->'poids' ELSE p_v->'weightKg' END);
  r.weight_kg := CASE WHEN w > 0 THEN w END;
  r.archived := coalesce(p_archived, false);
  RETURN r;
END;
$_$;

CREATE OR REPLACE FUNCTION public.health_sync_wellness(p_athlete uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'public'
    AS $_$
BEGIN
  IF p_athlete IS NULL THEN RETURN; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('health:' || p_athlete::text, 0));
  -- Compte en cours de suppression (cascade) : on ne recrée rien.
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = p_athlete) THEN
    DELETE FROM public.wellness_entries WHERE athlete_id = p_athlete;
    RETURN;
  END IF;

  WITH cand AS (
    -- asp:wh d'abord (rang 0), puis les blocs archivés du plus récent au plus
    -- ancien ; dans un même dictionnaire, la clé compacte gagne sur l'ISO.
    SELECT w.*, 0::bigint AS src_rank,
           CASE WHEN x.k ~ '^\s*[0-9]{8}\s*$' THEN 0 WHEN public.health_day(x.k) IS NOT NULL THEN 1 ELSE 2 END AS key_rank,
           x.k
      FROM public.app_data d
      CROSS JOIN LATERAL jsonb_each(CASE WHEN jsonb_typeof(d.value) = 'object' THEN d.value ELSE '{}'::jsonb END) AS x(k, v)
      CROSS JOIN LATERAL public.health_parse_wellness(p_athlete, x.k, x.v, false) AS w
     WHERE d.athlete_id = p_athlete AND d.key = 'asp:wh' AND w.day IS NOT NULL
    UNION ALL
    SELECT w.*, 1000000 - b.o AS src_rank,
           CASE WHEN x.k ~ '^\s*[0-9]{8}\s*$' THEN 0 WHEN public.health_day(x.k) IS NOT NULL THEN 1 ELSE 2 END,
           x.k
      FROM public.app_data d
      CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(d.value) = 'array' THEN d.value ELSE '[]'::jsonb END)
                 WITH ORDINALITY AS b(blk, o)
      CROSS JOIN LATERAL jsonb_each(CASE WHEN jsonb_typeof(b.blk->'wellnessHistory') = 'object' THEN b.blk->'wellnessHistory' ELSE '{}'::jsonb END) AS x(k, v)
      CROSS JOIN LATERAL public.health_parse_wellness(p_athlete, x.k, x.v, true) AS w
     WHERE d.athlete_id = p_athlete AND d.key = 'asp:blockHistory' AND w.day IS NOT NULL
  ),
  src AS (
    SELECT DISTINCT ON (day) * FROM cand ORDER BY day, src_rank, key_rank, k DESC
  ),
  del AS (
    DELETE FROM public.wellness_entries t
     WHERE t.athlete_id = p_athlete
       AND NOT EXISTS (SELECT 1 FROM src WHERE src.day = t.day)
  )
  INSERT INTO public.wellness_entries AS t (
    athlete_id, day, fatigue, sommeil, stress, energie, doms, bedtime, wake, sleep_hours,
    sleep_interrupted, sleep_interrupt_note, doms_zones, doms_points, injury_note, weight_kg, archived, envie, pain, sick, doms_levels, doms_workout_id, doms_workout_name, pain_levels, sleep_source)
  SELECT p_athlete, day, fatigue, sommeil, stress, energie, doms, bedtime, wake, sleep_hours,
         sleep_interrupted, sleep_interrupt_note, doms_zones, doms_points, injury_note, weight_kg, archived,
         envie, pain, sick, doms_levels, doms_workout_id, doms_workout_name, pain_levels, sleep_source
    FROM src
  ON CONFLICT (athlete_id, day) DO UPDATE SET
    fatigue = EXCLUDED.fatigue, sommeil = EXCLUDED.sommeil, stress = EXCLUDED.stress,
    energie = EXCLUDED.energie, doms = EXCLUDED.doms, bedtime = EXCLUDED.bedtime, wake = EXCLUDED.wake,
    sleep_hours = EXCLUDED.sleep_hours, sleep_interrupted = EXCLUDED.sleep_interrupted,
    sleep_interrupt_note = EXCLUDED.sleep_interrupt_note, doms_zones = EXCLUDED.doms_zones,
    doms_points = EXCLUDED.doms_points, injury_note = EXCLUDED.injury_note,
    weight_kg = EXCLUDED.weight_kg, archived = EXCLUDED.archived, envie = EXCLUDED.envie,
    pain = EXCLUDED.pain, sick = EXCLUDED.sick, doms_levels = EXCLUDED.doms_levels,
    doms_workout_id = EXCLUDED.doms_workout_id, doms_workout_name = EXCLUDED.doms_workout_name,
    pain_levels = EXCLUDED.pain_levels, sleep_source = EXCLUDED.sleep_source, updated_at = now()
  WHERE (t.fatigue, t.sommeil, t.stress, t.energie, t.doms, t.bedtime, t.wake, t.sleep_hours,
         t.sleep_interrupted, t.sleep_interrupt_note, t.doms_zones, t.doms_points, t.injury_note,
         t.weight_kg, t.archived, t.envie, t.pain, t.sick, t.doms_levels, t.doms_workout_id, t.doms_workout_name, t.pain_levels, t.sleep_source)
        IS DISTINCT FROM
        (EXCLUDED.fatigue, EXCLUDED.sommeil, EXCLUDED.stress, EXCLUDED.energie, EXCLUDED.doms,
         EXCLUDED.bedtime, EXCLUDED.wake, EXCLUDED.sleep_hours, EXCLUDED.sleep_interrupted,
         EXCLUDED.sleep_interrupt_note, EXCLUDED.doms_zones, EXCLUDED.doms_points, EXCLUDED.injury_note,
         EXCLUDED.weight_kg, EXCLUDED.archived, EXCLUDED.envie, EXCLUDED.pain, EXCLUDED.sick,
         EXCLUDED.doms_levels, EXCLUDED.doms_workout_id, EXCLUDED.doms_workout_name, EXCLUDED.pain_levels, EXCLUDED.sleep_source);
END;
$_$;
