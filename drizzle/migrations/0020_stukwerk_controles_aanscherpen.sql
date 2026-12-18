
-- Akkoord met controle op het actuele geplande aantal (vervangt v1 voor de app).
CREATE OR REPLACE FUNCTION public.stukwerk_akkoord_v2(_regel_id uuid, _akkoord boolean, _gepland_nu integer)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE _r record; _profiel uuid;
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'manager'::public.app_role) THEN
    RAISE EXCEPTION 'Alleen managers' USING ERRCODE = '42501';
  END IF;
  SELECT r.id, r.meerwerk_status, r.uitgevoerd, r.gepland, m.extra_gemeld INTO _r
    FROM public.stukwerk_melding_regels r JOIN public.stukwerk_meldingen m ON m.id = r.melding_id
   WHERE r.id = _regel_id FOR UPDATE OF r;
  IF NOT FOUND THEN RAISE EXCEPTION 'Regel niet gevonden' USING ERRCODE = 'P0002'; END IF;
  IF NOT COALESCE(_akkoord, false) THEN
    UPDATE public.stukwerk_melding_regels SET akkoord = false, akkoord_aantal = NULL, akkoord_door = NULL, akkoord_op = NULL WHERE id = _regel_id;
    RETURN;
  END IF;
  IF _gepland_nu IS NULL OR _gepland_nu <> _r.gepland THEN
    RAISE EXCEPTION 'Het geplande aantal is gewijzigd. Neem eerst het nieuwe aantal over.' USING ERRCODE = '23514';
  END IF;
  IF _r.uitgevoerd > _r.gepland THEN
    IF _r.extra_gemeld IS DISTINCT FROM true THEN
      RAISE EXCEPTION 'De melding bij de uitvoerder staat nog open.' USING ERRCODE = '23514';
    END IF;
    IF _r.meerwerk_status NOT IN ('goedgekeurd','afgewezen') THEN
      RAISE EXCEPTION 'Beoordeel eerst het meerwerk.' USING ERRCODE = '23514';
    END IF;
  END IF;
  SELECT id INTO _profiel FROM public.profiles WHERE user_id = auth.uid() LIMIT 1;
  UPDATE public.stukwerk_melding_regels SET
    akkoord = true,
    akkoord_aantal = CASE WHEN _r.uitgevoerd > _r.gepland AND _r.meerwerk_status = 'afgewezen' THEN _r.gepland ELSE _r.uitgevoerd END,
    akkoord_door = _profiel, akkoord_op = now()
  WHERE id = _regel_id;
END $$;
REVOKE EXECUTE ON FUNCTION public.stukwerk_akkoord_v2(uuid, boolean, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.stukwerk_akkoord_v2(uuid, boolean, integer) TO authenticated, service_role;
REVOKE EXECUTE ON FUNCTION public.stukwerk_akkoord_v1(uuid, boolean) FROM PUBLIC, anon, authenticated;

-- Alsnog gemeld: ook als de extra stuks pas achteraf zijn ontstaan (extra_gemeld was nog leeg).
CREATE OR REPLACE FUNCTION public.stukwerk_alsnog_gemeld_v1(_melding_id uuid, _gemeld_bij text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE _bij text := NULLIF(btrim(COALESCE(_gemeld_bij, '')), '');
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Niet geautoriseerd' USING ERRCODE = '28000'; END IF;
  IF _bij IS NULL THEN RAISE EXCEPTION 'Vul in bij wie je het hebt gemeld.' USING ERRCODE = '23514'; END IF;
  UPDATE public.stukwerk_meldingen m
     SET extra_gemeld = true, gemeld_bij = left(_bij, 120), gemeld_op = now(), updated_at = now()
   WHERE m.id = _melding_id
     AND m.medewerker_id IN (SELECT pf.id FROM public.profiles pf WHERE pf.user_id = auth.uid())
     AND m.extra_gemeld IS DISTINCT FROM true
     AND EXISTS (SELECT 1 FROM public.stukwerk_melding_regels r WHERE r.melding_id = m.id AND r.meerwerk_status = 'open');
  IF NOT FOUND THEN RAISE EXCEPTION 'Deze melding staat niet meer open.' USING ERRCODE = '23514'; END IF;
END $$;

-- Overnemen: nieuw ontstane extra stuks zetten de melding bij de uitvoerder op "open".
CREATE OR REPLACE FUNCTION public.stukwerk_gepland_overnemen_v1(_melding_id uuid, _regels jsonb)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE _x jsonb; _type text; _gepland int;
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'manager'::public.app_role) THEN
    RAISE EXCEPTION 'Alleen managers' USING ERRCODE = '42501';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.stukwerk_meldingen WHERE id = _melding_id) THEN
    RAISE EXCEPTION 'Melding niet gevonden' USING ERRCODE = 'P0002';
  END IF;
  IF _regels IS NULL OR jsonb_typeof(_regels) <> 'array' OR jsonb_array_length(_regels) > 8 THEN
    RAISE EXCEPTION 'Ongeldige aantallen' USING ERRCODE = '22023';
  END IF;
  UPDATE public.stukwerk_melding_regels r SET gepland = 0
   WHERE r.melding_id = _melding_id AND r.gepland <> 0
     AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(_regels) x WHERE x->>'type' = r.type);
  FOR _x IN SELECT * FROM jsonb_array_elements(_regels) LOOP
    _type := _x->>'type';
    IF _type IS NULL OR _type NOT IN ('TEM','EM','VM','AM','TAM','ESL','ESM','VMM') OR COALESCE(_x->>'gepland','') !~ '^\d{1,3}$' THEN
      RAISE EXCEPTION 'Ongeldige aantallen' USING ERRCODE = '22023';
    END IF;
    _gepland := (_x->>'gepland')::int;
    INSERT INTO public.stukwerk_melding_regels (melding_id, type, gepland_bij_doorgeven, gepland, uitgevoerd)
    VALUES (_melding_id, _type, 0, _gepland, 0)
    ON CONFLICT (melding_id, type) DO UPDATE SET gepland = EXCLUDED.gepland;
  END LOOP;
  UPDATE public.stukwerk_melding_regels r SET
    meerwerk_status = CASE WHEN r.uitgevoerd > r.gepland THEN CASE WHEN r.meerwerk_status = 'nvt' THEN 'open' ELSE r.meerwerk_status END ELSE 'nvt' END,
    meerwerk_door = CASE WHEN r.uitgevoerd > r.gepland THEN r.meerwerk_door ELSE NULL END,
    meerwerk_op = CASE WHEN r.uitgevoerd > r.gepland THEN r.meerwerk_op ELSE NULL END,
    akkoord = false, akkoord_aantal = NULL, akkoord_door = NULL, akkoord_op = NULL
  WHERE r.melding_id = _melding_id;
  UPDATE public.stukwerk_meldingen m SET extra_gemeld = false, updated_at = now()
   WHERE m.id = _melding_id AND m.extra_gemeld IS NULL
     AND EXISTS (SELECT 1 FROM public.stukwerk_melding_regels r WHERE r.melding_id = m.id AND r.uitgevoerd > r.gepland);
END $$;

-- Doorgeven: aanvulling van kantoor is leidend, en een bloktotaal alleen op de laatste geplande dag.
CREATE OR REPLACE FUNCTION public.stukwerk_doorgeven_v1(_planning_id uuid, _regels jsonb, _reden text, _extra_gemeld boolean, _gemeld_bij text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  _pl record;
  _melding_id uuid;
  _r record;
  _minder boolean := false; _meer boolean := false; _som int := 0;
  _heeft_correcties boolean;
  _reden_ok text := NULLIF(btrim(COALESCE(_reden, '')), '');
  _bij text := NULLIF(btrim(COALESCE(_gemeld_bij, '')), '');
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Niet geautoriseerd' USING ERRCODE = '28000'; END IF;
  SELECT p.id, p.medewerker_id, p.project_id, p.datum, p.activiteit, p.notitie INTO _pl
    FROM public.planning p
   WHERE p.id = _planning_id AND p.external_deleted_at IS NULL
     AND p.medewerker_id IN (SELECT pf.id FROM public.profiles pf WHERE pf.user_id = auth.uid());
  IF NOT FOUND THEN RAISE EXCEPTION 'Deze klus staat niet in jouw planning.' USING ERRCODE = '42501'; END IF;
  IF NOT public.is_stukwerk(_pl.medewerker_id, _pl.project_id) THEN
    RAISE EXCEPTION 'Deze klus is geen stukwerk.' USING ERRCODE = '42501';
  END IF;
  IF _pl.datum > (CURRENT_TIMESTAMP AT TIME ZONE 'Europe/Amsterdam')::date THEN
    RAISE EXCEPTION 'Doorgeven kan pas op de geplande dag of daarna.' USING ERRCODE = '23514';
  END IF;
  -- Bloktotaal: dezelfde notitie staat op elke dag van het blok; alleen de laatste dag telt.
  IF COALESCE(_pl.notitie, '') ~* 'bloktotaal' AND EXISTS (
    SELECT 1 FROM public.planning p2
     WHERE p2.medewerker_id = _pl.medewerker_id AND p2.project_id = _pl.project_id
       AND p2.datum > _pl.datum AND p2.external_deleted_at IS NULL
       AND btrim(COALESCE(p2.notitie, '')) = btrim(COALESCE(_pl.notitie, ''))
  ) THEN
    RAISE EXCEPTION 'Je geeft dit blok één keer door, op de laatste geplande dag.' USING ERRCODE = '23514';
  END IF;
  IF _regels IS NULL OR jsonb_typeof(_regels) <> 'array' OR jsonb_array_length(_regels) = 0 OR jsonb_array_length(_regels) > 8 THEN
    RAISE EXCEPTION 'Geen aantallen doorgegeven.' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (SELECT 1 FROM jsonb_array_elements(_regels) x
              WHERE COALESCE(x->>'type','') NOT IN ('TEM','EM','VM','AM','TAM','ESL','ESM','VMM')
                 OR COALESCE(x->>'gepland','') !~ '^\d{1,3}$' OR COALESCE(x->>'uitgevoerd','') !~ '^\d{1,3}$')
     OR (SELECT count(DISTINCT x->>'type') FROM jsonb_array_elements(_regels) x) <> jsonb_array_length(_regels) THEN
    RAISE EXCEPTION 'Ongeldige aantallen.' USING ERRCODE = '22023';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('stukwerk_melding:' || _planning_id::text));
  SELECT id INTO _melding_id FROM public.stukwerk_meldingen WHERE planning_id = _planning_id;
  IF _melding_id IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.stukwerk_melding_regels
     WHERE melding_id = _melding_id AND (akkoord OR meerwerk_status IN ('goedgekeurd','afgewezen'))
  ) THEN
    RAISE EXCEPTION 'Kantoor heeft deze klus al afgehandeld. Wijzigen kan niet meer.' USING ERRCODE = '23514';
  END IF;

  SELECT EXISTS (SELECT 1 FROM public.stukwerk_gepland_correcties c WHERE c.planning_id = _planning_id) INTO _heeft_correcties;

  CREATE TEMP TABLE _stukwerk_invoer ON COMMIT DROP AS
  SELECT COALESCE(x.type, c.type) AS type,
         CASE WHEN _heeft_correcties THEN COALESCE(c.aantal, 0) ELSE x.gepland END AS gepland,
         COALESCE(x.uitgevoerd, 0) AS uitgevoerd
    FROM (SELECT e->>'type' AS type, (e->>'gepland')::int AS gepland, (e->>'uitgevoerd')::int AS uitgevoerd FROM jsonb_array_elements(_regels) e) x
    FULL JOIN (SELECT type, aantal FROM public.stukwerk_gepland_correcties WHERE planning_id = _planning_id) c ON c.type = x.type;

  FOR _r IN SELECT * FROM _stukwerk_invoer LOOP
    _som := _som + _r.gepland + _r.uitgevoerd;
    IF _r.uitgevoerd < _r.gepland THEN _minder := true; END IF;
    IF _r.uitgevoerd > _r.gepland THEN _meer := true; END IF;
  END LOOP;
  IF _som = 0 THEN RAISE EXCEPTION 'Geen aantallen doorgegeven.' USING ERRCODE = '22023'; END IF;
  IF _minder AND _reden_ok IS NULL THEN
    RAISE EXCEPTION 'Vul kort in waarom er werk is blijven liggen.' USING ERRCODE = '23514';
  END IF;
  IF _meer AND _extra_gemeld IS NULL THEN
    RAISE EXCEPTION 'Geef aan of je het extra werk hebt gemeld.' USING ERRCODE = '23514';
  END IF;
  IF _meer AND _extra_gemeld AND _bij IS NULL THEN
    RAISE EXCEPTION 'Vul in bij wie je het hebt gemeld.' USING ERRCODE = '23514';
  END IF;

  IF _melding_id IS NULL THEN
    INSERT INTO public.stukwerk_meldingen
      (planning_id, medewerker_id, project_id, datum, activiteit, notitie_bij_doorgeven, reden_minder, extra_gemeld, gemeld_bij, gemeld_op)
    VALUES (_pl.id, _pl.medewerker_id, _pl.project_id, _pl.datum, _pl.activiteit, COALESCE(_pl.notitie, ''),
            CASE WHEN _minder THEN left(_reden_ok, 500) END,
            CASE WHEN _meer THEN _extra_gemeld END,
            CASE WHEN _meer AND _extra_gemeld THEN left(_bij, 120) END,
            CASE WHEN _meer AND _extra_gemeld THEN now() END)
    RETURNING id INTO _melding_id;
  ELSE
    UPDATE public.stukwerk_meldingen SET
      medewerker_id = _pl.medewerker_id, project_id = _pl.project_id, datum = _pl.datum,
      activiteit = _pl.activiteit, notitie_bij_doorgeven = COALESCE(_pl.notitie, ''),
      reden_minder = CASE WHEN _minder THEN left(_reden_ok, 500) END,
      extra_gemeld = CASE WHEN _meer THEN _extra_gemeld END,
      gemeld_bij = CASE WHEN _meer AND _extra_gemeld THEN left(_bij, 120) END,
      gemeld_op = CASE WHEN _meer AND _extra_gemeld THEN now() END,
      updated_at = now()
    WHERE id = _melding_id;
    DELETE FROM public.stukwerk_melding_regels WHERE melding_id = _melding_id;
  END IF;

  INSERT INTO public.stukwerk_melding_regels (melding_id, type, gepland_bij_doorgeven, gepland, uitgevoerd, meerwerk_status)
  SELECT _melding_id, i.type, i.gepland, i.gepland, i.uitgevoerd, CASE WHEN i.uitgevoerd > i.gepland THEN 'open' ELSE 'nvt' END
    FROM _stukwerk_invoer i WHERE i.gepland > 0 OR i.uitgevoerd > 0;
  DROP TABLE _stukwerk_invoer;

  RETURN _melding_id;
END $$;
