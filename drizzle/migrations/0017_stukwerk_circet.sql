
CREATE TABLE public.stukwerk_medewerkers (
  medewerker_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  opdrachtgever_id uuid NOT NULL REFERENCES public.opdrachtgevers(id) ON DELETE CASCADE,
  actief boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (medewerker_id, opdrachtgever_id)
);
CREATE INDEX stukwerk_medewerkers_opdrachtgever_idx ON public.stukwerk_medewerkers (opdrachtgever_id);
GRANT SELECT ON public.stukwerk_medewerkers TO authenticated;
GRANT ALL ON public.stukwerk_medewerkers TO service_role;
ALTER TABLE public.stukwerk_medewerkers ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Eigen stukwerkinstelling of manager" ON public.stukwerk_medewerkers FOR SELECT TO authenticated
USING (
  medewerker_id IN (SELECT p.id FROM public.profiles p WHERE p.user_id = (select auth.uid()))
  OR (select public.has_role((select auth.uid()), 'manager'::public.app_role))
);

CREATE TABLE public.stukwerk_meldingen (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  planning_id uuid UNIQUE REFERENCES public.planning(id) ON DELETE SET NULL,
  medewerker_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE RESTRICT,
  datum date NOT NULL,
  activiteit text,
  notitie_bij_doorgeven text NOT NULL DEFAULT '',
  reden_minder text,
  extra_gemeld boolean,
  gemeld_bij text,
  gemeld_op timestamptz,
  doorgegeven_op timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX stukwerk_meldingen_medewerker_idx ON public.stukwerk_meldingen (medewerker_id, datum DESC);
CREATE INDEX stukwerk_meldingen_project_idx ON public.stukwerk_meldingen (project_id);
CREATE INDEX stukwerk_meldingen_datum_idx ON public.stukwerk_meldingen (datum);
GRANT SELECT ON public.stukwerk_meldingen TO authenticated;
GRANT ALL ON public.stukwerk_meldingen TO service_role;
ALTER TABLE public.stukwerk_meldingen ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Eigen stukwerkmeldingen of manager" ON public.stukwerk_meldingen FOR SELECT TO authenticated
USING (
  medewerker_id IN (SELECT p.id FROM public.profiles p WHERE p.user_id = (select auth.uid()))
  OR (select public.has_role((select auth.uid()), 'manager'::public.app_role))
);

CREATE TABLE public.stukwerk_melding_regels (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  melding_id uuid NOT NULL REFERENCES public.stukwerk_meldingen(id) ON DELETE CASCADE,
  type text NOT NULL CHECK (type IN ('TEM','EM','VM','AM','TAM','ESL','ESM','VMM')),
  gepland_bij_doorgeven integer NOT NULL CHECK (gepland_bij_doorgeven BETWEEN 0 AND 999),
  gepland integer NOT NULL CHECK (gepland BETWEEN 0 AND 999),
  uitgevoerd integer NOT NULL CHECK (uitgevoerd BETWEEN 0 AND 999),
  akkoord boolean NOT NULL DEFAULT false,
  akkoord_aantal integer,
  akkoord_door uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  akkoord_op timestamptz,
  meerwerk_status text NOT NULL DEFAULT 'nvt' CHECK (meerwerk_status IN ('nvt','open','goedgekeurd','afgewezen')),
  meerwerk_door uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  meerwerk_op timestamptz,
  UNIQUE (melding_id, type)
);
CREATE INDEX stukwerk_melding_regels_akkoord_door_idx ON public.stukwerk_melding_regels (akkoord_door);
CREATE INDEX stukwerk_melding_regels_meerwerk_door_idx ON public.stukwerk_melding_regels (meerwerk_door);
GRANT SELECT ON public.stukwerk_melding_regels TO authenticated;
GRANT ALL ON public.stukwerk_melding_regels TO service_role;
ALTER TABLE public.stukwerk_melding_regels ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Regels van eigen melding of manager" ON public.stukwerk_melding_regels FOR SELECT TO authenticated
USING (
  melding_id IN (
    SELECT m.id FROM public.stukwerk_meldingen m
    WHERE m.medewerker_id IN (SELECT p.id FROM public.profiles p WHERE p.user_id = (select auth.uid()))
  )
  OR (select public.has_role((select auth.uid()), 'manager'::public.app_role))
);

CREATE TABLE public.stukwerk_gepland_correcties (
  planning_id uuid NOT NULL REFERENCES public.planning(id) ON DELETE CASCADE,
  type text NOT NULL CHECK (type IN ('TEM','EM','VM','AM','TAM','ESL','ESM','VMM')),
  aantal integer NOT NULL CHECK (aantal BETWEEN 0 AND 999),
  ingevuld_door uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  ingevuld_op timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (planning_id, type)
);
CREATE INDEX stukwerk_gepland_correcties_door_idx ON public.stukwerk_gepland_correcties (ingevuld_door);
GRANT SELECT ON public.stukwerk_gepland_correcties TO authenticated;
GRANT ALL ON public.stukwerk_gepland_correcties TO service_role;
ALTER TABLE public.stukwerk_gepland_correcties ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Correcties van eigen planning of manager" ON public.stukwerk_gepland_correcties FOR SELECT TO authenticated
USING (
  planning_id IN (
    SELECT pl.id FROM public.planning pl
    WHERE pl.medewerker_id IN (SELECT p.id FROM public.profiles p WHERE p.user_id = (select auth.uid()))
  )
  OR (select public.has_role((select auth.uid()), 'manager'::public.app_role))
);

-- Is deze planningsregel (medewerker + project) stukwerk?
CREATE OR REPLACE FUNCTION public.is_stukwerk(_medewerker_id uuid, _project_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.stukwerk_medewerkers sm
    JOIN public.projects pr ON pr.opdrachtgever_id = sm.opdrachtgever_id
    WHERE sm.medewerker_id = _medewerker_id AND sm.actief AND pr.id = _project_id
  )
$$;
REVOKE EXECUTE ON FUNCTION public.is_stukwerk(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_stukwerk(uuid, uuid) TO service_role;

-- Eigen stukwerkregels met notitie en eventuele correctie van kantoor.
CREATE OR REPLACE FUNCTION public.get_mijn_stukwerk_v1(_van date, _tot date)
RETURNS TABLE(planning_id uuid, datum date, project_id uuid, activiteit text, notitie text, correcties jsonb)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT p.id, p.datum, p.project_id, p.activiteit, p.notitie,
         COALESCE((SELECT jsonb_agg(jsonb_build_object('type', c.type, 'aantal', c.aantal))
                     FROM public.stukwerk_gepland_correcties c WHERE c.planning_id = p.id), '[]'::jsonb)
  FROM public.planning p
  WHERE p.medewerker_id IN (SELECT pf.id FROM public.profiles pf WHERE pf.user_id = auth.uid())
    AND p.datum BETWEEN _van AND _tot
    AND p.external_deleted_at IS NULL
    AND public.is_stukwerk(p.medewerker_id, p.project_id)
  ORDER BY p.datum, p.id;
$$;
REVOKE EXECUTE ON FUNCTION public.get_mijn_stukwerk_v1(date, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_mijn_stukwerk_v1(date, date) TO authenticated, service_role;

-- Monteur geeft zijn eigen klus door (of wijzigt hem zolang kantoor niets heeft afgehandeld).
CREATE OR REPLACE FUNCTION public.stukwerk_doorgeven_v1(_planning_id uuid, _regels jsonb, _reden text, _extra_gemeld boolean, _gemeld_bij text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  _pl record;
  _melding_id uuid;
  _r jsonb;
  _type text; _gepland int; _uitgevoerd int;
  _minder boolean := false; _meer boolean := false; _som int := 0;
  _typen text[] := '{}';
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
  IF _regels IS NULL OR jsonb_typeof(_regels) <> 'array' OR jsonb_array_length(_regels) = 0 OR jsonb_array_length(_regels) > 8 THEN
    RAISE EXCEPTION 'Geen aantallen doorgegeven.' USING ERRCODE = '22023';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('stukwerk_melding:' || _planning_id::text));
  SELECT id INTO _melding_id FROM public.stukwerk_meldingen WHERE planning_id = _planning_id;
  IF _melding_id IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.stukwerk_melding_regels
     WHERE melding_id = _melding_id AND (akkoord OR meerwerk_status IN ('goedgekeurd','afgewezen'))
  ) THEN
    RAISE EXCEPTION 'Kantoor heeft deze klus al afgehandeld. Wijzigen kan niet meer.' USING ERRCODE = '23514';
  END IF;

  FOR _r IN SELECT * FROM jsonb_array_elements(_regels) LOOP
    _type := _r->>'type';
    IF _type IS NULL OR _type NOT IN ('TEM','EM','VM','AM','TAM','ESL','ESM','VMM') OR _type = ANY(_typen) THEN
      RAISE EXCEPTION 'Ongeldig type.' USING ERRCODE = '22023';
    END IF;
    IF (_r->>'gepland') !~ '^\d{1,3}$' OR (_r->>'uitgevoerd') !~ '^\d{1,3}$' THEN
      RAISE EXCEPTION 'Ongeldig aantal.' USING ERRCODE = '22023';
    END IF;
    _gepland := (_r->>'gepland')::int; _uitgevoerd := (_r->>'uitgevoerd')::int;
    _typen := array_append(_typen, _type);
    _som := _som + _gepland + _uitgevoerd;
    IF _uitgevoerd < _gepland THEN _minder := true; END IF;
    IF _uitgevoerd > _gepland THEN _meer := true; END IF;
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
  SELECT _melding_id, x->>'type', (x->>'gepland')::int, (x->>'gepland')::int, (x->>'uitgevoerd')::int,
         CASE WHEN (x->>'uitgevoerd')::int > (x->>'gepland')::int THEN 'open' ELSE 'nvt' END
    FROM jsonb_array_elements(_regels) x
   WHERE (x->>'gepland')::int > 0 OR (x->>'uitgevoerd')::int > 0;

  RETURN _melding_id;
END $$;
REVOKE EXECUTE ON FUNCTION public.stukwerk_doorgeven_v1(uuid, jsonb, text, boolean, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.stukwerk_doorgeven_v1(uuid, jsonb, text, boolean, text) TO authenticated, service_role;

-- Monteur vult later in bij wie hij het extra werk heeft gemeld.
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
     AND m.extra_gemeld IS NOT DISTINCT FROM false
     AND EXISTS (SELECT 1 FROM public.stukwerk_melding_regels r WHERE r.melding_id = m.id AND r.meerwerk_status = 'open');
  IF NOT FOUND THEN RAISE EXCEPTION 'Deze melding staat niet meer open.' USING ERRCODE = '23514'; END IF;
END $$;
REVOKE EXECUTE ON FUNCTION public.stukwerk_alsnog_gemeld_v1(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.stukwerk_alsnog_gemeld_v1(uuid, text) TO authenticated, service_role;

-- Kantoor: meerwerk beoordelen (alleen als de melding bij de uitvoerder is ingevuld).
CREATE OR REPLACE FUNCTION public.stukwerk_meerwerk_v1(_regel_id uuid, _status text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE _r record; _profiel uuid;
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'manager'::public.app_role) THEN
    RAISE EXCEPTION 'Alleen managers' USING ERRCODE = '42501';
  END IF;
  IF _status NOT IN ('open','goedgekeurd','afgewezen') THEN RAISE EXCEPTION 'Ongeldige status' USING ERRCODE = '22023'; END IF;
  SELECT r.id, r.meerwerk_status, r.uitgevoerd, r.gepland, m.extra_gemeld INTO _r
    FROM public.stukwerk_melding_regels r JOIN public.stukwerk_meldingen m ON m.id = r.melding_id
   WHERE r.id = _regel_id FOR UPDATE OF r;
  IF NOT FOUND THEN RAISE EXCEPTION 'Regel niet gevonden' USING ERRCODE = 'P0002'; END IF;
  IF _r.uitgevoerd <= _r.gepland OR _r.meerwerk_status = 'nvt' THEN
    RAISE EXCEPTION 'Deze regel heeft geen extra stuks.' USING ERRCODE = '23514';
  END IF;
  IF _status <> 'open' AND _r.extra_gemeld IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'De melding bij de uitvoerder staat nog open.' USING ERRCODE = '23514';
  END IF;
  SELECT id INTO _profiel FROM public.profiles WHERE user_id = auth.uid() LIMIT 1;
  UPDATE public.stukwerk_melding_regels SET
    meerwerk_status = _status,
    meerwerk_door = CASE WHEN _status = 'open' THEN NULL ELSE _profiel END,
    meerwerk_op = CASE WHEN _status = 'open' THEN NULL ELSE now() END,
    akkoord = false, akkoord_aantal = NULL, akkoord_door = NULL, akkoord_op = NULL
  WHERE id = _regel_id;
END $$;
REVOKE EXECUTE ON FUNCTION public.stukwerk_meerwerk_v1(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.stukwerk_meerwerk_v1(uuid, text) TO authenticated, service_role;

-- Kantoor: akkoord voor afrekening per regel.
CREATE OR REPLACE FUNCTION public.stukwerk_akkoord_v1(_regel_id uuid, _akkoord boolean)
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
REVOKE EXECUTE ON FUNCTION public.stukwerk_akkoord_v1(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.stukwerk_akkoord_v1(uuid, boolean) TO authenticated, service_role;

-- Kantoor: gepland aantal aanvullen voor een klus waarvan de notitie niet zeker te lezen is.
CREATE OR REPLACE FUNCTION public.stukwerk_gepland_corrigeren_v1(_planning_id uuid, _regels jsonb)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE _pl record; _profiel uuid;
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'manager'::public.app_role) THEN
    RAISE EXCEPTION 'Alleen managers' USING ERRCODE = '42501';
  END IF;
  SELECT id, medewerker_id, project_id INTO _pl FROM public.planning WHERE id = _planning_id;
  IF NOT FOUND OR NOT public.is_stukwerk(_pl.medewerker_id, _pl.project_id) THEN
    RAISE EXCEPTION 'Deze klus is geen stukwerk.' USING ERRCODE = '23514';
  END IF;
  IF _regels IS NULL OR jsonb_typeof(_regels) <> 'array' OR jsonb_array_length(_regels) > 8 THEN
    RAISE EXCEPTION 'Ongeldige aantallen' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (SELECT 1 FROM jsonb_array_elements(_regels) x
              WHERE COALESCE(x->>'type','') NOT IN ('TEM','EM','VM','AM','TAM','ESL','ESM','VMM') OR COALESCE(x->>'aantal','') !~ '^\d{1,3}$') THEN
    RAISE EXCEPTION 'Ongeldige aantallen' USING ERRCODE = '22023';
  END IF;
  SELECT id INTO _profiel FROM public.profiles WHERE user_id = auth.uid() LIMIT 1;
  DELETE FROM public.stukwerk_gepland_correcties WHERE planning_id = _planning_id;
  INSERT INTO public.stukwerk_gepland_correcties (planning_id, type, aantal, ingevuld_door)
  SELECT _planning_id, x->>'type', max((x->>'aantal')::int), _profiel
    FROM jsonb_array_elements(_regels) x WHERE (x->>'aantal')::int > 0 GROUP BY x->>'type';
END $$;
REVOKE EXECUTE ON FUNCTION public.stukwerk_gepland_corrigeren_v1(uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.stukwerk_gepland_corrigeren_v1(uuid, jsonb) TO authenticated, service_role;

-- Kantoor: het actuele geplande aantal overnemen in een al doorgegeven melding (planning gewijzigd na doorgeven).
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
  -- Typen die niet meer gepland staan gaan naar 0.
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
  -- Besluiten vervallen waar het verschil is veranderd; meerwerk volgt het nieuwe verschil.
  UPDATE public.stukwerk_melding_regels r SET
    meerwerk_status = CASE WHEN r.uitgevoerd > r.gepland THEN CASE WHEN r.meerwerk_status = 'nvt' THEN 'open' ELSE r.meerwerk_status END ELSE 'nvt' END,
    meerwerk_door = CASE WHEN r.uitgevoerd > r.gepland THEN r.meerwerk_door ELSE NULL END,
    meerwerk_op = CASE WHEN r.uitgevoerd > r.gepland THEN r.meerwerk_op ELSE NULL END,
    akkoord = false, akkoord_aantal = NULL, akkoord_door = NULL, akkoord_op = NULL
  WHERE r.melding_id = _melding_id;
END $$;
REVOKE EXECUTE ON FUNCTION public.stukwerk_gepland_overnemen_v1(uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.stukwerk_gepland_overnemen_v1(uuid, jsonb) TO authenticated, service_role;

-- Dagmaximum: stukwerkregels tellen niet als uren, en op stukwerk worden geen uren geboekt.
CREATE OR REPLACE FUNCTION public.prevent_booking_above_planning()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE _max numeric; _other numeric; _old numeric := 0;
BEGIN
  IF NEW.status = 'afgekeurd' OR NEW.uren <= 0 THEN RETURN NEW; END IF;
  PERFORM 1 FROM public.profiles WHERE id = NEW.medewerker_id FOR UPDATE;
  IF TG_OP='UPDATE' AND OLD.medewerker_id=NEW.medewerker_id AND OLD.datum=NEW.datum AND OLD.status<>'afgekeurd' THEN _old := greatest(0,OLD.uren); END IF;
  IF NEW.uren > _old AND public.is_stukwerk(NEW.medewerker_id, NEW.project_id) THEN
    RAISE EXCEPTION USING ERRCODE='23514', MESSAGE='Op stukwerk boek je geen uren. Geef je stuks door.';
  END IF;
  SELECT sum(round(greatest(0,extract(epoch from (eindtijd-starttijd))/3600-1)*2)/2) INTO _max FROM public.planning
   WHERE medewerker_id=NEW.medewerker_id AND datum=NEW.datum AND NOT public.is_stukwerk(medewerker_id, project_id);
  IF _max IS NULL THEN RETURN NEW; END IF;
  SELECT coalesce(sum(uren),0) INTO _other FROM public.uren_boekingen WHERE medewerker_id=NEW.medewerker_id AND datum=NEW.datum AND status<>'afgekeurd' AND uren>0 AND id IS DISTINCT FROM NEW.id;
  IF _other+NEW.uren > _max AND NEW.uren > _old THEN
    RAISE EXCEPTION USING ERRCODE='23514', MESSAGE=format('Maximaal %s uur boekbaar op %s; %s uur is al geboekt. Laat de gepubliceerde planning aanpassen voor extra uren.',_max,NEW.datum,_other);
  END IF;
  RETURN NEW;
END $function$;
